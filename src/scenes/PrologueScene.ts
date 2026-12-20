import Phaser from 'phaser';
import { story } from '@/config/story/catalog';
import { CROSSINGS } from '@/config/crossings';
import { getPlayerState } from '@/systems/PlayerState';
import { audioManager } from '@/systems/AudioManager';
import { ease } from '@/systems/flight/passage';
import { ensureSceneRegistered, advanceScene } from './sceneRegistry';
import { crossingView } from './passage/view';
import { filmImage } from '@/systems/flight/filmSprites';
import { createVista, approachShip, queueFilm } from './passage/vista';
import { dialogue } from './cinematics/radio';
import { deckShipyard, finishShipyardLoading, queueShipyardAssets } from '@/utils/shipyardAssets';
import { queueOrbitLayer } from './shared/orbitLayers';

export class PrologueScene extends Phaser.Scene {
  private roster!: ReturnType<typeof deckShipyard>;

  constructor() {
    super('Prologue');
  }
  preload() {
    const { hull } = getPlayerState(this.registry);
    this.roster = queueShipyardAssets(this, deckShipyard(hull, 'helper-ship', 'orbital'));
    queueOrbitLayer(this, 'aurora');
    queueFilm(this, hull);
  }
  create() {
    if (!finishShipyardLoading(this, this.roster)) return;
    void ensureSceneRegistered(this, 'Game').catch(() => {});
    const vista = createVista(this, 1, CROSSINGS[0], 0);
    const ship = approachShip(this, getPlayerState(this.registry).hull);
    const fold = filmImage(this, 4, 0);
    let stopped = false,
      done = false;
    const skip = () => {
      if (done || stopped) return;
      done = true;
      advanceScene(this, 'Game');
    };
    const view = crossingView('The last transmission', 'Skip intro', skip, (paused) => {
      stopped = paused;
      audioManager.setPaused('gameplay', paused);
    });
    audioManager.startMusic('ambient');
    const script = dialogue(story.opening, 35, view.speak);
    const draw = (_time: number, delta: number) => {
      if (stopped || done) return;
      script.update(Math.min(delta, 100) / 1000);
      const t = script.progress;
      if (t >= 1) {
        skip();
        return;
      }
      const { width: w, height: h } = this.scale,
        span = Math.min(w, h);
      vista.draw(delta, t, false, true);
      const close = ease((t - 0.48) / 0.12),
        launch = ease((t - 0.73) / 0.27);
      const radius = span * (vista.motion ? 0.24 + 0.55 * ease(t * 2) : 0.55);
      fold
        .setVisible(t < 0.73)
        .setPosition(w * 0.4, h * 0.39)
        .setDisplaySize(radius, radius * 0.8)
        .setAlpha(ease(t * 4) * (1 - ease((t - 0.55) / 0.12)))
        .setRotation(vista.motion ? t * 0.45 : 0);
      if (t < 0.73) {
        ship.place(
          w * 0.4,
          h * (vista.motion ? 0.62 - 0.23 * close : 0.53),
          span * (vista.motion ? 0.32 * (1 - close) : 0.27),
          0,
          0.38,
          1 - close
        );
      } else
        ship.place(w * 0.5, h * 0.56, span * (vista.motion ? 0.49 - 0.3 * launch : 0.34), 0, 0.6, ease(launch * 5));
      view.progress(t);
    };
    this.events.on(Phaser.Scenes.Events.UPDATE, draw);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.events.off(Phaser.Scenes.Events.UPDATE, draw);
      view.destroy();
      if (stopped) audioManager.setPaused('gameplay', false);
    });
  }
}
