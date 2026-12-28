import { queueWeather } from '@/systems/weather/weather';
import { shipyardFor } from '@/config/shipyardSprites';
import { getLevelConfig } from '@/config/LevelsConfig';
import Phaser from 'phaser';
import { queueFilm } from './passage/vista';
import { getPlayerState } from '@/systems/PlayerState';
import { createRunVariation } from '@/systems/runVariation';
import { SECTOR_PATHS } from '@/config/flightPaths';
import { getVisualQualityProfile } from '@/config/visualQuality';
import { horizonKey, needsHorizon } from '@/systems/flight/passage';
import { rebindSceneLifecycleHandlers } from '@/utils/sceneLifecycle';
import { finishShipyardLoading, queueShipyardAssets } from '@/utils/shipyardAssets';
import { queueFlightPortraits } from './planetIntermission/planetPortraits';
import { queueFlightLayers } from './shared/orbitLayers';
import { preparingFlight } from './transfer';
import { finishLowPassLoading, queueLowPass } from './gameScene/spectacle/lowPass';
import { createGameplaySession, type GameplaySession } from './gameScene/gameplaySession';

export class GameScene extends Phaser.Scene {
  session: GameplaySession | null = null;
  private roster!: ReturnType<typeof shipyardFor>;
  private scenery: string[] = [];

  constructor() {
    super({ key: 'Game' });
  }

  preload(): void {
    // Load detail for just this route. Keep shared layers across retries and sector changes.
    const { level, runSeed, hull } = getPlayerState(this.registry);
    const config = getLevelConfig(level);
    this.roster = queueShipyardAssets(this, shipyardFor(config.boss, hull, level));
    if (config.migration || config.support) queueFilm(this);
    const { sky } = createRunVariation(runSeed, level);
    const path = SECTOR_PATHS[level - 1].paths[sky.pathIndex];
    queueFlightLayers(this, path, config.terrain);
    const arriving = 'from' in this.sys.settings.data;
    if (arriving) this.events.once(Phaser.Scenes.Events.CREATE, preparingFlight(this));
    queueFlightPortraits(this, level, path, arriving);
    queueWeather(this, level);
    queueLowPass(this, level);
    const { width, height } = this.game.canvas;
    const key =
      getVisualQualityProfile().tier !== 'low' &&
      this.renderer instanceof Phaser.Renderer.WebGL.WebGLRenderer &&
      needsHorizon(path, width, height, this.renderer.getMaxTextureSize())
        ? horizonKey(level)
        : null;
    const layers: string[] = path.encounters.filter((e) => e === 'eruption');
    if (config.terrain === 'storm') layers.push('storm');
    if (level > 1) layers.push(`nebula-${level}`);
    if (path.landmark === 'lens') layers.push('singularity');
    if (config.terrain === 'vent' && !layers.includes('eruption')) layers.push('eruption');
    // The opening already has a full sphere resident. Stream its close-up once the film lets go.
    const data = this.sys.settings.data;
    if ('opening' in data) Object.assign(data, { horizon: !!key });
    else if (key) layers.push(key);
    for (const old of this.scenery) if (!layers.includes(old) && this.textures.exists(old)) this.textures.remove(old);
    this.scenery = layers;
    for (const layer of layers)
      if (!this.textures.exists(layer)) this.load.image(layer, `/assets/planets/${layer}.webp`);
  }

  create(): void {
    const { level } = getPlayerState(this.registry);
    if (!finishShipyardLoading(this, this.roster) || !finishLowPassLoading(this, level)) {
      // Phaser marks the scene running after create() returns. Only the DOM retry control is ready.
      this.events.once(Phaser.Scenes.Events.CREATE, () => this.sys.pause());
      return;
    }
    this.endSession();
    // Register before checkpoint loads so the outgoing wing is saved before the new run is restored.
    rebindSceneLifecycleHandlers(this, { onShutdown: this.endSession, context: this });
    this.session = createGameplaySession(this);
    // Phaser reuses start data on restart. Only a successful first entry consumes the handoff.
    if ('from' in this.sys.settings.data) {
      this.sys.settings.data = {};
      this.cameras.main.fadeIn(180, 1, 5, 20);
    } else if ('opening' in this.sys.settings.data) this.sys.settings.data = {};
  }

  update(_time: number, delta: number): void {
    this.session?.update(delta);
  }

  private endSession(): void {
    this.session?.destroy();
    this.session = null;
  }
}
