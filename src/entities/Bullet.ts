import { outsideFlightArea } from '@/utils/flightFrame';
import Phaser from 'phaser';
import { BULLET_SPEED } from '../config/constants';
import { despawnEntity, isArcadeSimulationPaused, spawnEntity } from '../utils/entityUtils';
import { GAME_SCENE_EVENTS } from '../systems/GameSceneEvents';
import { ensurePlayerBulletTexture } from '../utils/SpriteFactory';
import { getRuntimeTrailInterval } from '../systems/RuntimePerformanceBudget';
import type { PlayerShotLook } from '../config/shipSystems';

/** Where a seeking shot should steer: the nearest live target, or null to fly straight. */
export type BulletTargetFinder = (x: number, y: number) => { x: number; y: number } | null;

export interface BulletBehaviour {
  charged?: boolean;
  bossScale?: number;
  /** Pierces: passes through ships, damaging each one once. */
  pierce?: boolean;
  /** Fired by a ship's signature: no plate stops it or sends it back. */
  signature?: boolean;
  /** Seeks: turns toward the target `findTarget` returns, at this many degrees per second. */
  seekDegreesPerSecond?: number;
  findTarget?: BulletTargetFinder;
}

export class Bullet extends Phaser.Physics.Arcade.Sprite {
  private static readonly trailIntervalMs = 150;
  private lastTrailTime = 0;
  charged = false;
  bossScale = 1;
  signature = false;
  private pierce = false;
  private seekRadiansPerMs = 0;
  private findTarget: BulletTargetFinder | null = null;
  private readonly piercedTargets = new Set<object>();

  constructor(scene: Phaser.Scene, x: number, y: number) {
    ensurePlayerBulletTexture(scene);

    super(scene, x, y, 'player-bullet', 'bolt');
    scene.add.existing(this);
    scene.physics.add.existing(this);

    despawnEntity(this);
    this.setDepth(4);
    this.setBlendMode(Phaser.BlendModes.ADD);
    // The texture carries a glow halo; the hitbox stays the original 8x18 bolt, centred in every look.
    (this.body as Phaser.Physics.Arcade.Body | null)?.setSize(8, 18);
  }

  fire(
    x: number,
    y: number,
    velocityX: number = 0,
    velocityY?: number,
    behaviour: BulletBehaviour = {},
    look: PlayerShotLook = 'bolt'
  ): void {
    const resolvedVelocityY = velocityY ?? BULLET_SPEED;

    // Every look is a same-sized frame of one texture, so this never resizes the body or breaks a batch.
    this.setFrame(look);
    spawnEntity(this, x, y);
    this.lastTrailTime = 0;
    if (this.charged !== !!behaviour.charged) {
      this.charged = !!behaviour.charged;
      // Filled, because a gold tint on a blue bolt would only turn it green.
      this.setTint(this.charged ? 0xfff0b4 : 0xffffff);
      this.setTintMode(this.charged ? Phaser.TintModes.FILL : Phaser.TintModes.MULTIPLY);
    }
    this.bossScale = behaviour.bossScale ?? 1;
    this.pierce = behaviour.pierce === true;
    this.signature = behaviour.signature === true;
    this.seekRadiansPerMs = Phaser.Math.DegToRad(behaviour.seekDegreesPerSecond ?? 0) / 1000;
    this.findTarget = behaviour.findTarget ?? null;
    this.piercedTargets.clear();
    this.setVelocity(velocityX, resolvedVelocityY);
    this.setRotation(Phaser.Math.Angle.Between(0, 0, velocityX, resolvedVelocityY) + Phaser.Math.DegToRad(90));
  }

  /**
   * Called when the shot overlaps a ship. Returns whether the hit counts: a piercing shot damages each
   * ship once and flies on; any other shot is spent on its first hit.
   */
  registerHit(target: object): boolean {
    if (!this.pierce) {
      this.kill();
      return true;
    }
    if (this.piercedTargets.has(target)) return false;
    this.piercedTargets.add(target);
    return true;
  }

  kill(): void {
    despawnEntity(this);
    this.lastTrailTime = 0;
    this.piercedTargets.clear();
    this.findTarget = null;
    this.setRotation(0);
  }

  private steerTowardTarget(delta: number): void {
    const target = this.findTarget?.(this.x, this.y);
    const body = this.body as Phaser.Physics.Arcade.Body | null;
    if (!target || !body) return;
    const heading = Math.atan2(body.velocity.y, body.velocity.x);
    const wanted = Math.atan2(target.y - this.y, target.x - this.x);
    const maxTurn = this.seekRadiansPerMs * delta;
    const next = heading + Phaser.Math.Clamp(Phaser.Math.Angle.Wrap(wanted - heading), -maxTurn, maxTurn);
    const speed = body.velocity.length();
    this.setVelocity(Math.cos(next) * speed, Math.sin(next) * speed);
    this.setRotation(next + Phaser.Math.DegToRad(90));
  }

  preUpdate(time: number, delta: number): void {
    super.preUpdate(time, delta);
    if (isArcadeSimulationPaused(this.scene)) {
      return;
    }

    if (this.active && this.seekRadiansPerMs > 0) this.steerTowardTarget(delta);

    if (this.active && time >= this.lastTrailTime + getRuntimeTrailInterval(Bullet.trailIntervalMs)) {
      this.lastTrailTime = time;
      this.scene.events.emit(
        GAME_SCENE_EVENTS.playerBulletTrail,
        this.x - Math.sin(this.rotation) * 6,
        this.y + Math.cos(this.rotation) * 6,
        this.rotation
      );
    }

    if (outsideFlightArea(this.scene.cameras.main, this.x, this.y)) {
      this.kill();
    }
  }
}
