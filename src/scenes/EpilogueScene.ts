import { story } from '@/config/story/catalog';
import Phaser from 'phaser';
import { getLevelConfig } from '@/config/LevelsConfig';
import { getBackgroundMotion } from '@/config/motionSettings';
import type { RunScoreResult } from '@/config/personalBest';
import { radioSetting } from '@/config/story/chapters';
import { audioManager } from '@/systems/AudioManager';
import { getPlayerState } from '@/systems/PlayerState';
import { ease } from '@/systems/flight/passage';
import { resolution } from '@/systems/narrative/consequences';
import { closingShots } from '@/systems/narrative/epilogue';
import { filmButtons, relabel } from '@/ui/cinematic';
import { h, mountUiLayer } from '@/ui/dom';
import { signature } from './cinematics/radio';
import { homecoming, homeward } from './epilogue';
import { advanceScene } from './sceneRegistry';
import { filmHost } from './shared/filmHost';
import { filmOptions } from './shared/filmOptions';
import { moduleRequest } from './shared/moduleRequest';

const loadEnding = moduleRequest(async () => (await import('@/films/endings')).createEnding, 3);

// Three bars per shot at 80 BPM.
const seconds = 9;
export class EpilogueScene extends Phaser.Scene {
  constructor() {
    super('Epilogue');
  }
  create(result: RunScoreResult) {
    if (radioSetting.get() === 'off') {
      void advanceScene(this, 'Victory', result);
      return;
    }
    const state = getPlayerState(this.registry);
    const shots = closingShots(state);
    const shore = homeward(this, shots);
    const { credits } = story;
    const cast = homecoming(state, shots);
    const { title } = resolution(state);
    const glide = getBackgroundMotion() === 'glide';
    const theme = getLevelConfig(1).music.stage;
    audioManager.startMusic({
      ...theme,
      tempo: 80,
      drums: undefined,
      noise: undefined,
      space: { reverb: 0.72, delay: 0.31 },
    });
    audioManager.setMusicIntensity(0.82);

    const layer = mountUiLayer();
    const credit = h('small'),
      line = h('h1'),
      card = h('div', { className: 'end-title', 'aria-live': 'polite' }, credit, line);
    let elapsed = 0,
      previous = -1,
      paused = false,
      lastWidth = 0,
      lastHeight = 0,
      done = false;
    const ask = h('div', { className: 'film__ask' });
    const film = filmHost(
      this,
      async () => {
        const make = await loadEnding();
        const options = filmOptions(state, () => ({ x: 0.5, y: 0.5, scale: 1 }));
        return (canvas) => make(canvas, { ...options, homecoming: cast });
      },
      `/assets/films/ending-${cast.ending}.webp`,
      ask
    );
    const advance = () => {
      if (paused || done) return;
      audioManager.speech.stop();
      if (elapsed < (shots.length + credits.length) * seconds) audioManager.stopFilm();
      if (elapsed < shots.length * seconds) {
        // The credits run over the painting when the film is late or failed.
        if (film.state === 'loading' || film.state === 'failed') film.settle();
        elapsed = shots.length * seconds;
        return;
      }
      done = true;
      film.handoff();
      void advanceScene(this, 'Victory', result);
    };
    const buttons = filmButtons(layer, 'Credits', advance, (active) => {
      paused = active;
      audioManager.setPaused('gameplay', active);
    });
    layer.append(
      h(
        'section',
        { className: 'epilogue', 'aria-label': title },
        card,
        ask,
        h('footer', {}, buttons.freeze, buttons.skip)
      )
    );
    const draw = (_time: number, delta: number) => {
      if (done || film.state === 'loading' || film.state === 'failed') return;
      const { width, height } = this.scale;
      // A pause holds the picture. Only a new window size draws it again.
      if (paused && (previous < 0 || (width === lastWidth && height === lastHeight))) return;
      lastWidth = width;
      lastHeight = height;
      const dt = paused ? 0 : Math.min(100, delta) * 0.001;
      elapsed += dt;
      const cut = Math.floor(elapsed / seconds);
      const shot = shots[cut];
      const creditIndex = cut - shots.length;
      const silent = shot?.view === 'silent';
      if (creditIndex >= credits.length) {
        advance();
        return;
      }
      if (previous !== cut) {
        previous = cut;
        audioManager.speech.stop();
        if (shot) {
          credit.textContent = shot.label;
          line.textContent = shot.text;
          if (silent) audioManager.stopMusic();
          if (shot.view === 'future') audioManager.startMusic(theme);
          if (shot.voice) {
            audioManager.speech.play(shot.voice);
            if (!silent && radioSetting.get() === 'full') signature(story.script[shot.voice][0], 0.31);
          }
          const next = shots[cut + 1]?.voice;
          if (next) void audioManager.speech.preload(next);
          if (shot.level) {
            story.harbour.shores[shot.level - 1].chord.forEach((note, i) =>
              audioManager.playDiscoveryNote(note, 0.38, i * 0.375)
            );
          } else if (!silent) audioManager.playDiscoveryNote([-5, 2, 4, 0][cut % 4], 0.62);
        } else {
          if (creditIndex === 0) audioManager.startMusic('ambient');
          [credit.textContent, line.textContent] = credits[creditIndex];
          if (creditIndex === 3 && state.voyage?.mode === 'plus') line.textContent = 'The gate remembers your name.';
          relabel(buttons.skip, 'Skip credits');
          const root = [-1, 0, 7, 12][creditIndex];
          audioManager.playDiscoveryNote(root, 0.62);
          audioManager.playDiscoveryNote(root - 24, 0.42, 0.25);
          audioManager.playDiscoveryNote(root - 5, 0.31, 1.58);
          audioManager.playDiscoveryNote(root, 0.2, 2.25, 'triangle');
        }
      }
      const t = elapsed / seconds - cut;
      const p = glide ? ease(t) : 0.5;
      const landed = shore(shot?.level, p, glide ? t * seconds : 0);
      const fade = ease(t * 7) * ease((1 - t) * 7);
      card.style.opacity = String(fade);
      this.cameras.main.setAlpha(fade);
      const hidden = landed || silent;
      film.hide(hidden);
      if (!hidden) film.frame(elapsed / seconds, elapsed, dt);
    };
    this.events.on(Phaser.Scenes.Events.UPDATE, draw);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.events.off(Phaser.Scenes.Events.UPDATE, draw);
      buttons.destroy();
      if (paused) audioManager.setPaused('gameplay', false);
      audioManager.speech.clear();
      if (!done) film.destroy();
      layer.remove();
    });
  }
}
