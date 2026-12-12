import Phaser from 'phaser';
import { rebindSceneLifecycleHandlers } from '@/utils/sceneLifecycle';
import { finishShipyardLoading, queueShipyardAssets } from '@/utils/shipyardAssets';
import { createGameplaySession, type GameplaySession } from './gameScene/gameplaySession';

export class GameScene extends Phaser.Scene {
  session: GameplaySession | null = null;

  constructor() {
    super({ key: 'Game' });
  }

  preload(): void {
    queueShipyardAssets(this);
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
