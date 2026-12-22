import type Phaser from 'phaser';
import type { EnemyBullet } from '../EnemyBullet';
import { MIRROR_HP, MIRROR_SCORE, MIRROR_SPEED } from '../../config/constants';
import { EnemyBase, type DefeatCause } from './EnemyBase';

/** One turn: the plate is shut, parts as a warning, and stays open for the shot and the answer to it. */
const SHUT_MS = 2300;
const PART_MS = 550;
const OPEN_MS = 1750;
const TURN_MS = SHUT_MS + PART_MS + OPEN_MS;
/** After this many turns it breaks off. */
const TURNS = 3;
/** The plate keeps this share of a hit from getting through. */
const BLOCKED = 0.8;
/** It takes three bolts to make one, and it never answers faster than this. */
const BOLTS = 3;
const RETURN_MS = 420;
/** Slow enough to step out of its lane on a phone. */
const RETURN_SPEED = 165;

/**
 * A ship behind a polished plate. Bolts that hit the plate come back, slowly and straight down the same lane.
 * It has to open the plate to fire. Blasts and shots from behind go straight past it.
 */
export class Mirror extends EnemyBase {
  private bullets: Phaser.Physics.Arcade.Group | null = null;
  private since = 0;
  private fired = 0;
  private caught = 0;
  private returned = -RETURN_MS;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    super(scene, x, y, 'mirror-texture');
    this.maxHp = MIRROR_HP;
    this.hp = MIRROR_HP;
    this.speed = MIRROR_SPEED;
    this.scoreValue = MIRROR_SCORE;
    this.enemyType = 'mirror';
  }

  setEnemyBulletGroup(group: Phaser.Physics.Arcade.Group): void {
    this.bullets = group;
  }

  spawn(x: number, y: number): void {
    super.spawn(x, y);
    this.since = this.fired = this.caught = 0;
    this.returned = -RETURN_MS;
    this.setVelocity(0, this.approachSpeed);
  }

  private get age() {
    return this.since ? this.getGameplayTime() - this.since : 0;
  }

  /** How far the plate is open, 0–1. It shuts again in the last moments of a turn. */
  private get open() {
    if (this.age > TURN_MS * TURNS) return 0;
    const at = this.age % TURN_MS;
    if (at < SHUT_MS) return 0;
    return Math.min(1, (at - SHUT_MS) / PART_MS, (TURN_MS - at) / 220);
  }

  override guards(y: number) {
    return y > this.y && this.open < 0.5;
  }

  /** Only a bolt that says where it struck can hit the plate. */
  takeDamage(amount: number, impactX?: number, cause?: DefeatCause, impactY?: number): void {
    const blocked = impactY !== undefined && this.guards(impactY);
    super.takeDamage(blocked ? amount * (1 - BLOCKED) : amount, impactX, cause, impactY);
    if (!blocked || !this.active || this.standingDown || ++this.caught < BOLTS) return;
    const now = this.getGameplayTime();
    if (now - this.returned < RETURN_MS) return;
    this.caught = 0;
    this.returned = now;
    this.shot(impactX ?? this.x)?.fire(impactX ?? this.x, this.y + 18, 'shard', 0, RETURN_SPEED);
  }

  updateBehavior(_time: number, _delta: number): void {
    const { height } = this.scene.cameras.main;
    if (!this.since) {
      this.setVelocity(this.pursuit(70), this.approachSpeed);
      if (this.y < height * 0.2) return;
      this.since = this.getGameplayTime();
    }
    const { open, age } = this;
    if (age > TURN_MS * TURNS) {
      this.pose(0);
      this.setVelocity(0, this.speed * 2.6);
      return;
    }
    this.pose(Math.round(open * 4));
    // The plate is heavy. It follows the pilot slowly, and stops to fire.
    const vx = this.pursuit(105) * (1 - open);
    this.setVelocity(vx, 7);
    const turn = Math.floor(age / TURN_MS) + 1;
    if (this.fired >= turn || age % TURN_MS < SHUT_MS + PART_MS + 260) return;
    this.fired = turn;
    const target = this.flightTarget?.() ?? { x: this.x, y: this.y + 400 };
    for (const side of [-9, 9]) this.shot(this.x)?.fireAimed(this.x + side, this.y + 12, target.x + side, target.y);
  }

  private shot(x: number) {
    return (this.bullets?.getFirstDead(false) ?? this.bullets?.get(x, this.y)) as EnemyBullet | null | undefined;
  }
}
