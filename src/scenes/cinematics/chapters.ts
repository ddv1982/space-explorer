import { story } from '@/config/story/catalog';
import { chapterLines, filmBeat } from '@/systems/narrative/dialogue';
import { storyFlight } from '@/systems/expedition/modes';
import type Phaser from 'phaser';
import { radioSetting, type Line } from '@/config/story/chapters';
import type { PlayerStateData } from '@/systems/PlayerState';
import type { Film, FilmOptions } from '@/films/cast';
import { audioManager } from '@/systems/AudioManager';
import { h } from '@/ui/dom';
import { approachWidth, PASSAGE_FRAME, PILOT_START } from '../passage/pilot';
import { filmHost } from '../shared/filmHost';
import { filmOptions } from '../shared/filmOptions';
import { moduleRequest } from '../shared/moduleRequest';
import { dialogue, signature } from './radio';

const loadTransmission = moduleRequest(async () => (await import('@/films/transmission')).createTransmission, 3);
const loadBlockade = moduleRequest(async () => (await import('@/films/blockade')).createBlockade, 3);
const loadLastFlash = moduleRequest(async () => (await import('@/films/lastFlash')).createLastFlash, 3);
const loadFarSide = moduleRequest(async () => (await import('@/films/farSide')).createFarSide, 3);
const loadOtherMe = moduleRequest(async () => (await import('@/films/otherMe')).createOtherMe, 3);
const loadKeeper = moduleRequest(async () => (await import('@/films/keeper')).createKeeper, 3);

export interface ChapterFilm {
  title: string;
  /** Offers Retry when a download fails. */
  ask: HTMLElement;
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
      // Skipped halfway, the crossing starts without the film's sounds. A finished film rings out.
      if (script.progress < 1) audioManager.stopFilm();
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
    drifter: [loadTransmission, 'transmission'],
    contact: [loadBlockade, 'blockade'],
    city: [loadLastFlash, 'last-flash'],
    veil: [loadFarSide, 'far-side'],
    rescue: [loadOtherMe, 'other-me'],
    cradle: [loadKeeper, 'keeper'],
  } as const;
  const [load, poster] = staged[feature];
  return stagedFilm(scene, state, title, lines.length, lead, script, load, poster);
}
