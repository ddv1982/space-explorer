import Phaser from 'phaser';
import { ASTEROID_VARIANTS } from '../config/shipyardSprites';
import { ASTEROID_HP } from '../config/constants';
import { GAME_SCENE_EVENTS } from '../systems/GameSceneEvents';
import { despawnEntity, isArcadeSimulationPaused, spawnEntity } from '../utils/entityUtils';

export interface AsteroidSpawnConfig {
  velocityX?: number;
  collisionDamage?: number;
  destroyOnPlayerImpact?: boolean;
  indestructible?: boolean;
  blocksEnemyProjectiles?: boolean;
  scoreValue?: number;
  tint?: number;
  hp?: number;
  depth?: number;
  scaleRange?: { min: number; max: number };
  angularVelocityRange?: { min: number; max: number };
}

export class Asteroid extends Phaser.Physics.Arcade.Sprite {
  hp = ASTEROID_HP;
  maxHp = ASTEROID_HP;
  private rotSpeed = 0;
  private collisionDamage = 1;
  private destroyOnPlayerImpact = true;
  private indestructible = false;
  private blocksProjectiles = false;
  private scoreValue = 50;
  private baseTint: number | null = null;
  private visualFlashToken = 0;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    super(scene, x, y, 'asteroid-texture');
    scene.add.existing(this);
    scene.physics.add.existing(this);

    despawnEntity(this);
    this.setDepth(2);
    // Round hitbox inside the rock outline, so the square frame's empty corners never hit.
    (this.body as Phaser.Physics.Arcade.Body | null)?.setCircle(20, 2, 2);
  }

  spawn(x: number, y: number, speed: number = 80, config: AsteroidSpawnConfig = {}): void {
    this.visualFlashToken += 1;
    spawnEntity(this, x, y);

    this.maxHp = config.hp ?? ASTEROID_HP;
    this.hp = this.maxHp;
    this.collisionDamage = config.collisionDamage ?? 1;
    this.destroyOnPlayerImpact = config.destroyOnPlayerImpact ?? true;
    this.indestructible = config.indestructible ?? false;
    this.blocksProjectiles = config.blocksEnemyProjectiles ?? false;
    this.scoreValue = config.scoreValue ?? 50;
    this.baseTint = config.tint ?? null;

    this.setDepth(config.depth ?? 2);
    // Each spawn picks one of the shipyard's distinct rock shapes.
    this.setFrame(Phaser.Math.Between(0, ASTEROID_VARIANTS - 1));
    this.setVelocity(config.velocityX ?? 0, speed);
    this.rotSpeed = Phaser.Math.FloatBetween(
      config.angularVelocityRange?.min ?? -2,
      config.angularVelocityRange?.max ?? 2
    );
    this.setScale(Phaser.Math.FloatBetween(config.scaleRange?.min ?? 0.8, config.scaleRange?.max ?? 1.4));

    if (this.baseTint !== null) {
      this.setTint(this.baseTint);
      this.setTintMode(Phaser.TintModes.MULTIPLY);
    } else {
      this.clearTint();
    }
  }

  getCollisionDamage(): number {
    return this.collisionDamage;
  }

  blocksEnemyProjectiles(): boolean {
    return this.blocksProjectiles;
  }

  onPlayerCollision(): void {
    if (this.destroyOnPlayerImpact) {
      this.deactivate();
      return;
    }

    const flashToken = ++this.visualFlashToken;
    this.setTint(0xffaa66);
    this.setTintMode(Phaser.TintModes.FILL);
    this.scene.time.delayedCall(80, this.restoreTintAfterCollisionFlash, [flashToken], this);
  }

  private restoreTintAfterCollisionFlash(flashToken: number): void {
    if (!this.active || flashToken !== this.visualFlashToken) {
      return;
    }

    if (this.baseTint !== null) {
      this.setTint(this.baseTint);
      this.setTintMode(Phaser.TintModes.MULTIPLY);
    } else {
      this.clearTint();
    }
  }

  takeDamage(amount: number): void {
    if (this.indestructible) {
      return;
    }

    this.hp -= amount;
    this.flashHit();
    if (this.hp <= 0) {
      this.die();
    }
  }

  private flashHit(): void {
    const flashToken = ++this.visualFlashToken;
    this.setTint(0xffffff);
    this.setTintMode(Phaser.TintModes.FILL);
    this.scene.time.delayedCall(80, this.restoreTintAfterCollisionFlash, [flashToken], this);
  }

  die(): void {
    if (this.scoreValue > 0) {
      this.scene.events.emit(GAME_SCENE_EVENTS.enemyDeath, this.scoreValue, this.x, this.y);
    }

    this.deactivate();
  }

  clear(): void {
    this.deactivate();
  }

  preUpdate(time: number, delta: number): void {
    super.preUpdate(time, delta);
    if (isArcadeSimulationPaused(this.scene)) {
      return;
    }

    if (!this.active) {
      return;
    }

    this.angle += this.rotSpeed * (delta / (1000 / 60));
    if (this.y > this.scene.cameras.main.height + 80) {
      this.deactivate();
    }
  }

  private deactivate(): void {
    this.visualFlashToken += 1;
    despawnEntity(this);
    this.setScale(1);
    this.setDepth(2);
    this.clearTint();
    this.collisionDamage = 1;
    this.destroyOnPlayerImpact = true;
    this.indestructible = false;
    this.blocksProjectiles = false;
    this.scoreValue = 50;
    this.baseTint = null;
  }
}
