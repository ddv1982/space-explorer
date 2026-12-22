import Phaser from 'phaser';
import { PICKUP_DEPTH } from '../utils/drawOrder';
import { despawnEntity, isArcadeSimulationPaused, spawnEntity } from '../utils/entityUtils';
import { ensurePowerUpTextures, POWER_UP_BODY_SIZE } from '../utils/SpriteFactory';
import { PICKUP_FALL_SPEED } from '../config/constants';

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
  /** Relief the sector promised. A Magpie leaves it alone. */
  scripted = false;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    ensurePowerUpTextures(scene);

    super(scene, x, y, 'powerup-health');
    scene.add.existing(this);
    scene.physics.add.existing(this);

    // Keep the light spill outside the pickup body.
    (this.body as Phaser.Physics.Arcade.Body | null)?.setSize(POWER_UP_BODY_SIZE, POWER_UP_BODY_SIZE);
    despawnEntity(this);
    this.setDepth(PICKUP_DEPTH);
  }

  spawn(x: number, y: number, type: PowerUpType, scripted = false): void {
    this.scripted = scripted;
    this.powerUpType = type;
    this.setTexture(`powerup-${type}`);
    // A ship can break up just beyond the playable area while leaving the formation.
    const edge = POWER_UP_BODY_SIZE / 2 + 5;
    spawnEntity(this, Phaser.Math.Clamp(x, edge, this.scene.physics.world.bounds.width - edge), y);
    this.setVelocity(0, PICKUP_FALL_SPEED);
  }

  preUpdate(time: number, delta: number): void {
    super.preUpdate(time, delta);
    if (!this.active || isArcadeSimulationPaused(this.scene)) return;
    if (this.y > this.scene.scale.gameSize.height + 30) {
      this.kill();
    }
  }

  kill(): void {
    despawnEntity(this);
  }
}
