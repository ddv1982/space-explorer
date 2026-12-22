import { combatWidth } from '@/utils/flightFrame';
import { BEAM_DEPTH } from '@/utils/drawOrder';
import { ensureBeamTexture } from '@/utils/SpriteFactory';
import type Phaser from 'phaser';
import { TETHER_HP, TETHER_SCORE, TETHER_SPEED } from '../../config/constants';
import { BEAM_TEXTURE_HEIGHT, BEAM_TEXTURE_WIDTH } from '../hazardBeamGeometry';
import { EnemyBase } from './EnemyBase';

interface Point {
  x: number;
  y: number;
}
/** Called while a live cable hangs between two points. */
export type Cable = (from: Point, to: Point) => void;

/** One turn of the cable: slack, a thin warning line, then the cut. */
const SLACK_MS = 1500;
const WARN_MS = 950;
const LIVE_MS = 1300;
export const TURN_MS = SLACK_MS + WARN_MS + LIVE_MS;
/** After this many turns the pair lets go and leaves. */
const TURNS = 3;
const TINT = 0xff4f7a;

/**
 * Half of a pair. Two ships hold a cutting beam between them, which warns before it turns on.
 * Break either one and the other flies on with an empty reel.
 */
export class Tether extends EnemyBase {
  cable?: Cable;
  private partner: Tether | null = null;
  /** The ship that was there first runs the clock for both. */
  private leads = false;
  /** A ship that has had a partner never takes another. */
  private paired = false;
  private since = 0;
  private beam?: Phaser.GameObjects.Image;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    super(scene, x, y, 'tether-texture');
    this.maxHp = TETHER_HP;
    this.hp = TETHER_HP;
    this.speed = TETHER_SPEED;
    this.scoreValue = TETHER_SCORE;
    this.enemyType = 'tether';
  }

  get waiting() {
    return this.active && !this.paired && !this.since;
  }

  spawn(x: number, y: number): void {
    super.spawn(x, y);
    this.release();
    this.since = 0;
    this.paired = false;
    this.setVelocity(0, this.approachSpeed);
  }

  join(other: Tether) {
    this.partner = other;
    other.partner = this;
    this.leads = true;
    other.leads = false;
    this.paired = other.paired = true;
  }

  private release() {
    const { partner } = this;
    this.partner = null;
    if (partner) partner.partner = null;
    this.beam?.setVisible(false);
    partner?.beam?.setVisible(false);
  }

  /** Where the pair is in its turn, or null while it is not holding a cable. */
  private phase(time: number) {
    const age = time - this.since;
    return this.since && age < TURN_MS * TURNS ? age % TURN_MS : null;
  }

  updateBehavior(time: number, delta: number): void {
    const { partner } = this;
    if (!partner?.active) {
      this.since ||= time;
      this.setVelocity(this.pursuit(95), this.speed * 2.1);
      this.bankInto(Math.max(-1, Math.min(1, this.body!.velocity.x / 95)), delta);
      return;
    }
    const lead = this.leads ? this : partner;
    if (this.leads && !this.since && this.y > 70 && partner.y > 70) this.since = time;
    const { width: view, height } = this.scene.cameras.main;
    const width = combatWidth({ width: view, height });
    const gap = Math.max(84, Math.min(190, width * 0.19));
    // A narrow sky can start both at the same x. The leader then goes right.
    const side = (this.x - partner.x || (this.leads ? 1 : -1)) < 0 ? -1 : 1;
    const centre = Math.max(gap + 24, Math.min(width - gap - 24, (this.x + partner.x) / 2));
    const done = lead.since && time - this.since > TURN_MS * TURNS && this.leads;
    // One dips while the other climbs, so the line always leans and always leaves a way round.
    const swing = Math.cos(time / 900) * 34 * (this.leads ? 1 : -1);
    const vx = Math.max(-90, Math.min(90, (centre + side * gap - this.x) * 1.8));
    this.setVelocity(vx, lead.since ? 24 + swing : this.approachSpeed);
    this.bankInto(vx / 90, delta);
    if (!this.leads) return;
    if (done) this.release();
    else this.hang(this.phase(time), partner);
  }

  private hang(at: number | null, partner: Tether) {
    if (at === null || at < SLACK_MS || partner.grounded || this.grounded) {
      this.beam?.setVisible(false);
      return;
    }
    const live = at >= SLACK_MS + WARN_MS;
    const { scene } = this;
    this.beam ??= scene.add.image(0, 0, ensureBeamTexture(scene), 'crossWarning').setDepth(BEAM_DEPTH).setTint(TINT);
    const dx = partner.x - this.x,
      dy = partner.y - this.y;
    const warning = (at - SLACK_MS) / WARN_MS;
    this.beam
      .setVisible(true)
      .setFrame(live ? 'crossActive' : 'crossWarning', false, false)
      .setPosition((this.x + partner.x) / 2, (this.y + partner.y) / 2)
      .setRotation(Math.atan2(dy, dx))
      .setScale(Math.hypot(dx, dy) / BEAM_TEXTURE_WIDTH, (live ? 26 : 14) / BEAM_TEXTURE_HEIGHT)
      .setAlpha(live ? 0.95 : 0.35 + 0.4 * warning);
    if (live) this.cable?.(this, partner);
  }

  /** Surrendering and retreating ships reel the cable in. */
  private get grounded() {
    return !!(this.order?.yielding || this.order?.retreat);
  }

  preUpdate(time: number, delta: number): void {
    super.preUpdate(time, delta);
    if (this.grounded) this.beam?.setVisible(false);
  }

  despawn(): void {
    this.release();
    super.despawn();
  }

  destroy(fromScene?: boolean): void {
    this.beam?.destroy();
    super.destroy(fromScene);
  }
}
