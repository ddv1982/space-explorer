import Phaser from 'phaser';
import { getPlayerState } from '@/systems/PlayerState';
import { createRunVariation } from '@/systems/runVariation';
import { SECTOR_PATHS } from '@/config/flightPaths';
import { getVisualQualityTier } from '@/config/visualQuality';
import { horizonKey, needsHorizon } from '@/systems/flight/passage';
import { rebindSceneLifecycleHandlers } from '@/utils/sceneLifecycle';
import { finishShipyardLoading, queueShipyardAssets } from '@/utils/shipyardAssets';
import { createGameplaySession, type GameplaySession } from './gameScene/gameplaySession';

export class GameScene extends Phaser.Scene {
  session: GameplaySession | null = null;
  private horizon: string | null = null;

  constructor() {
    super({ key: 'Game' });
  }

  preload(): void {
    queueShipyardAssets(this);
    // Keep at most one close-up in the global texture cache. A retry can reuse it.
    const { level, runSeed } = getPlayerState(this.registry);
    const { sky } = createRunVariation(runSeed, level);
    const path = SECTOR_PATHS[level - 1].paths[sky.pathIndex];
    const { width, height } = this.scale;
    const key =
      getVisualQualityTier() === 'auto' &&
      this.renderer instanceof Phaser.Renderer.WebGL.WebGLRenderer &&
      needsHorizon(path, width, height, this.renderer.getMaxTextureSize())
        ? horizonKey(level)
        : null;
    if (this.horizon && this.horizon !== key && this.textures.exists(this.horizon)) this.textures.remove(this.horizon);
    this.horizon = key;
    if (key && !this.textures.exists(key)) this.load.image(key, `/assets/planets/${key}.webp`);
  }

  create(): void {
    if (!finishShipyardLoading(this)) return;
    this.endSession();
    // Register before checkpoint loads so the outgoing wing is saved before the new run is restored.
    rebindSceneLifecycleHandlers(this, { onShutdown: this.endSession, context: this });
    this.session = createGameplaySession(this);
  }

  update(_time: number, delta: number): void {
    this.session?.update(delta);
  }

  private endSession(): void {
    this.session?.destroy();
    this.session = null;
  }
}
