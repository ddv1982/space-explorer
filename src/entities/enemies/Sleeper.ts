import type Phaser from 'phaser';
import type { EnemyBullet } from '../EnemyBullet';
import { SLEEPER_HP, SLEEPER_SCORE, SLEEPER_SPEED } from '../../config/constants';
import { EnemyBase, type DefeatCause } from './EnemyBase';

/** How close a pilot may come before it stirs. */
export const WAKE_REACH = 215;
/** It needs this long to unfold, and cannot act before then. */
export const WAKE_MS = 800;
const FIRE_MS = 1650;
const FAN = [-0.24, 0, 0.24] as const;

/**
 * Wreckage with a lamp that is not quite out. Fly near, or hit it, and it unfolds and hunts.
 * Shots do double damage while it is still folded.
 */
export class Sleeper extends EnemyBase {
  stirred?: (x: number, y: number) => void;
  private bullets: Phaser.Physics.Arcade.Group | null = null;
  private woke = 0;
  private fired = 0;
  private spin = 0;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    super(scene, x, y, 'sleeper-texture');
    this.maxHp = SLEEPER_HP;
    this.hp = SLEEPER_HP;
    this.speed = SLEEPER_SPEED;
    this.scoreValue = SLEEPER_SCORE;
    this.enemyType = 'sleeper';
  }

  setEnemyBulletGroup(group: Phaser.Physics.Arcade.Group): void {
    this.bullets = group;
  }

  get asleep() {
    return !this.woke;
  }

  spawn(x: number, y: number): void {
    super.spawn(x, y);
    this.woke = this.fired = 0;
    // Each one tumbles its own way, but the same run always looks the same.
    this.spin = (Math.round(x) % 2 ? 1 : -1) * (0.16 + (Math.round(x) % 5) * 0.03);
    this.rotation = (x % 7) - 3;
    this.setVelocity(0, this.speed);
  }

  takeDamage(amount: number, impactX?: number, cause?: DefeatCause, impactY?: number): void {
    super.takeDamage(this.asleep ? amount * 2 : amount, impactX, cause, impactY);
  }

  updateBehavior(time: number, delta: number): void {
    const target = this.flightTarget?.();
    if (!this.woke) {
      if (!this.steady) this.rotation += (this.spin * delta) / 1000;
      const near = target && this.y > 0 && Math.hypot(target.x - this.x, target.y - this.y) < WAKE_REACH;
      if (!near && this.hp >= this.maxHp) return;
      this.woke = time;
      this.fired = time + WAKE_MS - FIRE_MS + 350;
      this.setVelocity(0, 12);
      this.stirred?.(this.x, this.y);
      return;
    }
    const open = Math.min(1, (time - this.woke) / WAKE_MS);
    this.pose(Math.min(4, Math.floor(open * 4.99)));
    if (open < 1) {
      // Turn to face the pilot by the shortest way.
      this.rotation = Math.atan2(Math.sin(this.rotation), Math.cos(this.rotation)) * Math.exp(-delta / 170);
      return;
    }
    this.rotation = 0;
    const { height } = this.scene.cameras.main;
    this.setVelocity(this.pursuit(150), this.y > height * 0.45 ? this.speed * 2.8 : this.speed * 0.9);
    if (time - this.fired < FIRE_MS || this.y > height * 0.62) return;
    this.fired = time;
    this.fire(target ?? { x: this.x, y: this.y + 400 });
  }

  private fire(target: { x: number; y: number }) {
    const aim = Math.atan2(target.y - this.y, target.x - this.x);
    for (const lean of FAN) {
      const { x } = this,
        y = this.y + 14;
      const bullet = (this.bullets?.getFirstDead(false) ?? this.bullets?.get(x, y)) as EnemyBullet | null | undefined;
      bullet?.fireAimed(x, y, x + Math.cos(aim + lean) * 400, y + Math.sin(aim + lean) * 400);
    }
  }
}
