import Phaser from 'phaser';
import { MINE_DEPTH } from '../utils/drawOrder';
import { despawnEntity, isArcadeSimulationPaused, spawnEntity } from '../utils/entityUtils';
import { ensurePowerUpTextures, POWER_UP_BODY_SIZE } from '../utils/SpriteFactory';
import { prefersReducedMotion } from '../utils/device';

export type PowerUpType = 'health' | 'shield' | 'rapidfire';

function getPowerUpFromRuntimeValue(value: unknown): PowerUp | null {
  if (value instanceof PowerUp) {
    return value;
  }

  if (!value || typeof value !== 'object' || !('gameObject' in value)) {
    return null;
  }

  const { gameObject } = value as { gameObject?: unknown };
  return gameObject instanceof PowerUp ? gameObject : null;
}

export function resolvePowerUpOverlap(...values: unknown[]): PowerUp | null {
  for (const value of values) {
    const powerUp = getPowerUpFromRuntimeValue(value);
    if (powerUp) {
      return powerUp;
    }
  }

  return null;
}

export class PowerUp extends Phaser.Physics.Arcade.Sprite {
  powerUpType: PowerUpType = 'health';
  private bobTime: number = 0;
  private pulses = true;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    ensurePowerUpTextures(scene);

    super(scene, x, y, 'powerup-health');
    scene.add.existing(this);
    scene.physics.add.existing(this);

    // Keep the light spill outside the pickup body.
    (this.body as Phaser.Physics.Arcade.Body | null)?.setSize(POWER_UP_BODY_SIZE, POWER_UP_BODY_SIZE);
    despawnEntity(this);
    this.setDepth(MINE_DEPTH - 0.005);
    this.pulses = !prefersReducedMotion();
  }

  spawn(x: number, y: number, type: PowerUpType): void {
    this.powerUpType = type;
    this.setTexture(`powerup-${type}`);
    // A ship can break up just beyond the playable area while leaving the formation.
    const edge = POWER_UP_BODY_SIZE / 2 + 5;
    spawnEntity(this, Phaser.Math.Clamp(x, edge, this.scene.physics.world.bounds.width - edge), y);
    this.setVelocityY(60);
    this.bobTime = 0;
    this.setAlpha(1);
  }

  preUpdate(time: number, delta: number): void {
    super.preUpdate(time, delta);
    if (isArcadeSimulationPaused(this.scene)) {
      return;
    }

    if (!this.active) return;

    // Gentle bobbing motion
    this.bobTime += delta;
    this.x += Math.sin(this.bobTime * 0.005) * 0.3 * (delta / (1000 / 60));
    if (this.pulses) this.setAlpha(0.86 + Math.sin(this.bobTime * 0.008) * 0.14);

    // Go off screen
    if (this.y > this.scene.scale.gameSize.height + 30) {
      this.kill();
    }
  }

  kill(): void {
    despawnEntity(this);
  }
}
