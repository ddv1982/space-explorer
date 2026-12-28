import Phaser from 'phaser';
import type { Film } from '@/films/cast';
import { audioManager } from '@/systems/AudioManager';
import { h } from '@/ui/dom';
import { exhausted } from './moduleRequest';

export type FilmMaker = (canvas: HTMLCanvasElement) => Promise<Film>;

/** `loading` holds the script. `still` carries the voices over one painted frame. */
type FilmState = 'loading' | 'failed' | 'playing' | 'still';

const FADE_MS = 620;
/** A film that is ready sooner needs no waiting line, on screen or in a screen reader. */
const PATIENCE_MS = 500;
/** Frames the next scene draws before the film lets go of the picture. */
const SETTLED_FRAMES = 4;
/** A frame this long is a slide show. After a few in a row, the painting tells the story better. */
const STALLED_SECONDS = 0.24;
const STALLED_FRAMES = 5;
/** Spoken lines a second. A skip races through the script far faster than any voice, and in silence. */
const RACING = 0.7;

/** False when the browser would draw WebGL on the processor. The 3D film needs a graphics chip. */
function hasGraphicsChip() {
  const gl = h('canvas', {}).getContext('webgl2', { failIfMajorPerformanceCaveat: true });
  if (!gl) return false;
  // Some browsers pass their own software renderer off as fast, but still name it.
  const names = gl.getExtension('WEBGL_debug_renderer_info');
  const renderer = names ? String(gl.getParameter(names.UNMASKED_RENDERER_WEBGL)) : '';
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return !/swiftshader|llvmpipe|softpipe|basic render/i.test(renderer);
}

/** Runs one 3D film above the game canvas and below its captions, and hands over without a cut. */
export function filmHost(
  scene: Phaser.Scene,
  load: () => Promise<FilmMaker>,
  poster: string,
  ask: HTMLElement,
  /** Shown while the film loads: its own first frame where every pilot sees the same one. */
  first = poster
) {
  const { game } = scene;
  const root = document.getElementById('game-root') ?? document.body;
  const frame = h('div', { className: 'film', 'aria-hidden': 'true' });
  // A picture shows at once. The film dissolves in over it, or never comes.
  frame.style.backgroundImage = `url(${first})`;
  root.append(frame);
  let film: Film | undefined;
  let canvas: HTMLCanvasElement | undefined;
  let state: FilmState = 'loading';
  let ended = false;
  let last: [t: number, clock: number] = [0, 0];
  let stalled = 0;
  let cued = 0;

  function size() {
    const { clientWidth, clientHeight } = frame;
    if (!film || !clientWidth || !clientHeight) return;
    film.resize(clientWidth, clientHeight, window.devicePixelRatio);
    // Resizing clears the picture, and a paused film draws no frame of its own.
    film.frame(...last, 0);
  }
  const watch = new ResizeObserver(size);
  watch.observe(frame);

  function release() {
    const old = film;
    film = undefined;
    old?.dispose();
    canvas?.remove();
    canvas = undefined;
  }
  function still() {
    release();
    audioManager.stopFilm();
    ask.replaceChildren();
    state = 'still';
    frame.style.backgroundImage = `url(${poster})`;
  }
  const lost = (event: Event) => {
    // Disposing also ends the context. Only an unexpected loss needs the painting.
    if (film && event.target === canvas) still();
  };

  function offer(canRetry: boolean) {
    state = 'failed';
    const choose = (action: () => void) => () => {
      ask.replaceChildren();
      action();
    };
    const retry = h('button', { type: 'button', className: 'ui-btn ui-btn--primary' }, 'Retry');
    const go = h('button', { type: 'button', className: 'ui-btn' }, 'Continue without film');
    retry.onclick = choose(() => void start());
    go.onclick = choose(still);
    ask.replaceChildren(h('p', { role: 'status' }, 'The film could not be loaded.'), ...(canRetry ? [retry] : []), go);
    (canRetry ? retry : go).focus();
  }

  /** The film was skipped, or the pilot chose the painting, while it was still on its way. */
  const unwanted = () => ended || state !== 'loading';

  async function start() {
    if (!hasGraphicsChip()) return still();
    state = 'loading';
    // Screen readers announce what arrives in a status line that is already on the page.
    const waiting = h('p', { className: 'film__wait', role: 'status' });
    ask.replaceChildren(waiting);
    const signal = setTimeout(() => {
      if (unwanted()) return;
      const bars = [0, 1, 2].map(() => h('i', { 'aria-hidden': 'true' }));
      waiting.replaceChildren(h('span', {}, 'Receiving transmission'), ...bars);
    }, PATIENCE_MS);
    const next = h('canvas', {});
    next.addEventListener('webglcontextlost', lost);
    let making = false;
    try {
      const make = await load();
      if (unwanted()) return;
      frame.append(next);
      canvas = next;
      making = true;
      const made = await make(next);
      if (unwanted()) {
        made.dispose();
        return;
      }
      film = made;
      // A context lost during the build raises no error, only a black picture.
      if (next.getContext('webgl2')?.isContextLost()) return still();
      size();
      ask.replaceChildren();
      state = 'playing';
      frame.dataset.playing = '';
    } catch (error) {
      // A film that failed halfway may already hold a context.
      if (making) next.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext();
      next.remove();
      if (unwanted()) return;
      canvas = undefined;
      console.warn('[film]', error);
      offer(error !== exhausted);
    } finally {
      clearTimeout(signal);
    }
  }
  void start();

  let step: (() => void) | undefined;
  let handedOver: (() => void) | undefined;
  function unbind() {
    if (step) game.events.off(Phaser.Core.Events.POST_RENDER, step);
    game.events.off(Phaser.Core.Events.DESTROY, destroy);
  }
  function destroy() {
    ended = true;
    unbind();
    watch.disconnect();
    release();
    audioManager.stopFilm();
    frame.remove();
    ask.replaceChildren();
    handedOver?.();
  }

  return {
    /** Hide the film while the scene below shows a picture of its own. */
    hide(hidden: boolean) {
      frame.style.opacity = hidden ? '0' : '';
    },
    /** Give up on a film that is late or failed, and tell the rest over the painting. */
    settle() {
      if (ended) return;
      still();
    },
    get state() {
      return state;
    },
    frame(t: number, clock: number, dt: number) {
      const told = t - last[0];
      last = [t, clock];
      // Phaser smooths its delta and caps it at 200 ms, which hides a slide show.
      stalled = game.loop.rawDelta / 1000 > STALLED_SECONDS ? stalled + 1 : 0;
      if (film && stalled >= STALLED_FRAMES) still();
      if (!film) return;
      film.frame(t, clock, dt);
      if (!dt) return; // A repaint while paused.
      for (let cue; (cue = film.cues?.[cued]) && cue.at <= t; cued++)
        if (told < RACING * dt) audioManager.playFilmCue(cue);
    },
    /**
     * Keep the last shot alive until the next picture has drawn, free the renderer, then dissolve.
     * `within` marks a film that hands over to its own scene.
     */
    handoff(within = false) {
      const finished = new Promise<void>((resolve) => (handedOver = resolve));
      const from = scene.scene.key;
      let drawn = 0;
      // A film still on its way is no longer wanted.
      ended = true;
      ask.replaceChildren();
      step = () => {
        const [t, clock] = last;
        if ((!within && game.scene.isActive(from)) || ++drawn < SETTLED_FRAMES) {
          const dt = game.loop.delta / 1000;
          last = [t, clock + dt];
          film?.frame(t, last[1], dt);
          return;
        }
        unbind();
        if (film && canvas) {
          // A flat copy fades out while combat already has the GPU to itself.
          film.frame(t, clock, 0);
          const copy = h('canvas', { className: 'film__last', width: canvas.width, height: canvas.height });
          copy.getContext('2d')?.drawImage(canvas, 0, 0);
          frame.append(copy);
        }
        watch.disconnect();
        release();
        const fade = frame.animate([{}, { opacity: 0 }], { duration: FADE_MS, easing: 'ease-in-out' });
        fade.onfinish = fade.oncancel = () => {
          frame.remove();
          handedOver?.();
        };
      };
      game.events.on(Phaser.Core.Events.POST_RENDER, step);
      game.events.once(Phaser.Core.Events.DESTROY, destroy);
      return finished;
    },
    destroy,
  };
}
