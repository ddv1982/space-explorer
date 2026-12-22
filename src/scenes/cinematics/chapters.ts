import { story } from '@/config/story/catalog';
import { chapterLines, filmBeat } from '@/systems/narrative/dialogue';
import { storyFlight } from '@/systems/expedition/modes';
import type Phaser from 'phaser';
import { radioSetting, type Line } from '@/config/story/chapters';
import type { PlayerStateData } from '@/systems/PlayerState';
import { ease } from '@/systems/flight/passage';
import type { approachShip, createVista } from '../passage/vista';
import type { Film, FilmOptions } from '@/films/cast';
import { h } from '@/ui/dom';
import { approachWidth, PASSAGE_FRAME, PILOT_START } from '../passage/pilot';
import { filmHost } from '../shared/filmHost';
import { filmOptions } from '../shared/filmOptions';
import { moduleRequest } from '../shared/moduleRequest';
import { dialogue, signature } from './radio';

const loadBlockade = moduleRequest(async () => (await import('@/films/blockade')).createBlockade, 3);
const loadLastFlash = moduleRequest(async () => (await import('@/films/lastFlash')).createLastFlash, 3);
const loadFarSide = moduleRequest(async () => (await import('@/films/farSide')).createFarSide, 3);
const loadOtherMe = moduleRequest(async () => (await import('@/films/otherMe')).createOtherMe, 3);
const loadKeeper = moduleRequest(async () => (await import('@/films/keeper')).createKeeper, 3);

export interface ChapterFilm {
  title: string;
  /** Offers Retry when a download fails. */
  ask?: HTMLElement;
  /** Advance by this many milliseconds and return progress, 0–1. */
  draw(dt: number): number;
  finish(): void;
  destroy(): void;
}

/** A 3D film over the crossing. Its last frame shows the ship exactly where free flight picks it up. */
function stagedFilm(
  scene: Phaser.Scene,
  state: PlayerStateData,
  title: string,
  /** Lines spoken in this voyage, and how many of them come before the film's own. */
  count: number,
  lead: number,
  script: ReturnType<typeof dialogue>,
  load: () => Promise<(canvas: HTMLCanvasElement, options: FilmOptions) => Promise<Film>>,
  poster: string
): ChapterFilm {
  const ask = h('div', { className: 'film__ask' });
  const options = filmOptions(state, () => ({
    x: PILOT_START.x,
    y: PILOT_START.y,
    scale: approachWidth(scene.scale.width, scene.scale.height, PILOT_START.y) / PASSAGE_FRAME,
  }));
  const host = filmHost(
    scene,
    async () => {
      const make = await load();
      return (canvas) => make(canvas, options);
    },
    `/assets/films/${poster}.webp`,
    ask
  );
  const camera = scene.cameras.main.setVisible(false);
  let clock = 0,
    over = false;
  return {
    title,
    ask,
    draw(ms) {
      if (host.state === 'loading' || host.state === 'failed') return 0;
      const dt = ms / 1000;
      clock += dt;
      const beat = script.update(dt);
      const { progress } = script;
      host.frame(filmBeat(progress === 1 ? count : beat, lead), clock, dt);
      return progress;
    },
    finish() {
      over = true;
      seen.add(state.level);
      camera.setVisible(true);
      host.handoff(true);
    },
    destroy() {
      if (!over) host.destroy();
    },
  };
}

/** A replay of the same voyage goes straight to the crossing. */
let lastSeed: number | undefined;
const seen = new Set<number>();

export function chapterFilm(
  scene: Phaser.Scene,
  state: PlayerStateData,
  vista: ReturnType<typeof createVista>,
  ship: ReturnType<typeof approachShip>,
  say: (line: Line) => void
): ChapterFilm | undefined {
  const { level, runSeed, voyage } = state;
  const { film } = story.chapters[level - 1];
  if (!film || radioSetting.get() === 'off' || !storyFlight(voyage)) return;
  if (lastSeed !== runSeed) {
    seen.clear();
    lastSeed = runSeed;
  }
  if (seen.has(level)) return;
  const { title, feature, seconds } = film;
  const lines = chapterLines(film.lines, state);
  const script = dialogue(lines, seconds, (line) => {
    say(line);
    if (line === 'mineToo' && radioSetting.get() === 'full') signature('echo', 0.19);
  });
  const lead = lines.length - film.lines.length;
  const staged = {
    contact: [loadBlockade, 'blockade'],
    city: [loadLastFlash, 'last-flash'],
    veil: [loadFarSide, 'far-side'],
    rescue: [loadOtherMe, 'other-me'],
    cradle: [loadKeeper, 'keeper'],
  } as const;
  if (feature !== 'drifter') {
    const [load, poster] = staged[feature];
    return stagedFilm(scene, state, title, lines.length, lead, script, load, poster);
  }
  const drifter = scene.add.image(0, 0, 'orbital', '2').setDepth(-2).setVisible(false);
  function draw(dt: number) {
    const beat = script.update(dt / 1000);
    const t = script.progress;
    const p = vista.motion ? ease(t) : 0.48;
    const { width: w, height: h } = scene.scale,
      u = Math.min(w, h);
    // Cut on complete phrases. A wide shot establishes the horizon, then
    // we move alongside the contact before returning to the pilot.
    const enter = Math.round(lines.length * 0.32),
      leave = lines.length - 1;
    const close = vista.motion && beat >= enter && beat < leave;
    const fade = ease(t * 12) * ease((1 - t) * 12);
    const cut = vista.motion ? ease(Math.min(Math.abs(beat - enter), Math.abs(beat - leave)) * 5) : 1;
    scene.cameras.main.setAlpha(0.12 + 0.88 * cut);
    vista.draw(dt, p, false, !close);

    const span = 0.64 - 0.26 * p;
    const width = Math.min(u * (close ? Math.min(0.83, span * 1.6) : span), drifter.frame.cutWidth * 1.12);
    drifter
      .setVisible(true)
      .setPosition(w * 0.5 + (close ? -0.08 : -0.22 + 0.16 * p) * u, h * 0.45 - (close ? 0.04 : 0.06) * u)
      .setDisplaySize(width, (width * drifter.height) / drifter.width)
      .setRotation(-0.34 + 0.63 * p)
      .setAlpha(fade);
    ship.place(w * 0.5 + u * 0.12, h * 0.6, u * (0.31 - 0.16 * p), -0.32 * (1 - p), 0.37, close ? 0 : fade);
    return t;
  }
  return {
    title,
    draw,
    destroy() {},
    finish() {
      scene.cameras.main.setAlpha(1);
      seen.add(level);
      drifter.destroy();
    },
  };
}
