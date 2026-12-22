import Phaser from 'phaser';
import { story } from '@/config/story/catalog';
import { getBackgroundMotion } from '@/config/motionSettings';
import { hullTint } from '@/config/mastery';
import { getShipHull } from '@/config/shipHulls';
import { getPlayerState } from '@/systems/PlayerState';
import { audioManager } from '@/systems/AudioManager';
import { h } from '@/ui/dom';
import { hullScale } from '@/utils/flightFrame';
import { getPlayerSpawnPoint } from '@/utils/layout';
import { deckShipyard, finishShipyardLoading, queueShipyardAssets } from '@/utils/shipyardAssets';
import { ensureSceneRegistered, advanceScene } from './sceneRegistry';
import { crossingView } from './passage/view';
import { dialogue } from './cinematics/radio';
import { filmHost } from './shared/filmHost';
import { moduleRequest } from './shared/moduleRequest';

const loadOpening = moduleRequest(async () => (await import('@/films/opening')).createOpening, 3);
/** Skip still turns the ship and rises into the flight view. */
const SHORTCUT = 6.28;
const SHORTCUT_SECONDS = 1.15;

export class PrologueScene extends Phaser.Scene {
  private roster!: ReturnType<typeof deckShipyard>;

  constructor() {
    super('Prologue');
  }
  preload() {
    const { hull } = getPlayerState(this.registry);
    this.roster = queueShipyardAssets(this, deckShipyard(hull, 'helper-ship', 'orbital'));
  }
  create() {
    if (!finishShipyardLoading(this, this.roster)) return;
    void ensureSceneRegistered(this, 'Game').catch(() => {});
    const { hull: id, voyage } = getPlayerState(this.registry);
    const hull = getShipHull(id);
    let stopped = false,
      done = false,
      hurry = 0,
      clock = 0;
    const leave = () => {
      if (done) return;
      done = true;
      film.handoff();
      void advanceScene(this, 'Game');
    };
    const skip = () => {
      if (done || stopped) return;
      if (hurry || film.state !== 'playing' || getBackgroundMotion() !== 'glide') return leave();
      hurry = 1e-6;
      view.root.dataset.leaving = '';
      audioManager.speech.clear();
    };
    const view = crossingView('The last transmission', 'Skip intro', skip, (paused) => {
      stopped = paused;
      audioManager.setPaused('gameplay', paused);
    });
    const ask = h('div', { className: 'film__ask' });
    view.root.append(ask);
    const film = filmHost(
      this,
      async () => {
        const make = await loadOpening();
        return (canvas) =>
          make(canvas, {
            hull: hull.id,
            tint: hullTint(hull.id, voyage?.mode === 'plus'),
            engine: hull.id === 'vanguard' ? 0x22c4ff : hull.engineTint,
            still: getBackgroundMotion() !== 'glide',
            landing: () => {
              // The combat field is centred on every display. Sheets fit each model to its frame.
              return {
                x: 0.5,
                y: getPlayerSpawnPoint(this).y / this.scale.height,
                scale: 0.965 * hullScale(this.scale),
              };
            },
          });
      },
      '/assets/films/opening.webp',
      ask
    );
    audioManager.startMusic('ambient');
    const script = dialogue(story.opening, 35, view.speak);
    const lines = story.opening.length;
    const draw = (_time: number, delta: number) => {
      if (stopped || done || film.state === 'loading' || film.state === 'failed') return;
      const elapsed = delta / 1000;
      const dt = Math.min(elapsed, 0.1);
      clock += dt;
      let t: number;
      if (hurry) {
        // Skip takes the same time on a slow machine.
        hurry += elapsed / SHORTCUT_SECONDS;
        t = SHORTCUT + (lines - SHORTCUT) * Math.min(1, hurry);
      } else {
        t = script.update(dt);
        if (script.progress >= 1) t = lines;
        view.progress(script.progress);
      }
      film.frame(t, clock, elapsed);
      if (t >= lines) leave();
    };
    this.events.on(Phaser.Scenes.Events.UPDATE, draw);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.events.off(Phaser.Scenes.Events.UPDATE, draw);
      view.destroy();
      if (!done) film.destroy();
      if (stopped) audioManager.setPaused('gameplay', false);
    });
  }
}
