import { approachScale, combatWidth } from '@/utils/flightFrame';
import Phaser from 'phaser';
import type { Order } from '@/systems/battle/tactics';
import { bankToFrame } from '@/config/shipyardSprites';
import { prefersReducedMotion } from '@/utils/device';
import { ACE_HP_MULTIPLIER, ACE_SCORE_MULTIPLIER, ACE_TINT } from '../../config/aceConfig';
import { GAME_SCENE_EVENTS } from '../../systems/GameSceneEvents';
import { isCreditedDefeat, type DefeatCause } from '../../systems/combatRewards';
import { despawnEntity, isArcadeSimulationPaused, spawnEntity } from '../../utils/entityUtils';
import { ENEMY_DEPTH, textureGroupedDepth } from '../../utils/drawOrder';

export type { DefeatCause };

export abstract class EnemyBase extends Phaser.Physics.Arcade.Sprite {
  order?: Order;
  onDefeat?: (ship: EnemyBase, cause: DefeatCause) => void;
  /** A snapshot of incoming fire, refreshed by the director rather than scanning every frame. */
  evadeX = 0;
  veteran = false;
  aimLead = 0;
  seekerUntil = 0;
  flightTarget: (() => { x: number; y: number } | null) | null = null;
  hp: number = 1;
  maxHp: number = 1;
  speed: number = 100;
  scoreValue: number = 100;
  enemyType: string = 'base';
  despawnOffscreen: boolean = true;
  private hitFlashMs = 0;
  private defeatCount = 0;
  private aceMarked = false;
  private baseMaxHp: number | null = null;
  private baseScoreValue: number | null = null;
  private gameplayTime = 0;
  private roll = 0;
  protected readonly steady = prefersReducedMotion();

  /** Only the rendered pose changes. The Arcade body and the firing origin stay fixed. */
  protected pose(index: number) {
    // A numeric zero means “use firstFrame” to Phaser, which is the centre pose.
    if (Number(this.frame.name) !== index) this.setFrame(String(index), false, false);
  }

  protected bankInto(turn: number, delta: number) {
    if (this.steady) return;
    this.roll += (turn - this.roll) * (1 - Math.exp(-delta / 95));
    // Phaser counts the base texture alongside its numbered cuts.
    this.pose(bankToFrame(this.roll, this.texture.frameTotal - 1));
  }

  constructor(scene: Phaser.Scene, x: number, y: number, textureKey: string) {
    super(scene, x, y, textureKey);
    scene.add.existing(this);
    scene.physics.add.existing(this);

    despawnEntity(this);
    this.setDepth(textureGroupedDepth(ENEMY_DEPTH, textureKey));
  }

  castShadow(cast: (ship: Phaser.GameObjects.Sprite | Phaser.GameObjects.Image, height?: number) => void) {
    cast(this);
  }

  /** Whether a point inside the body meets hull. */
  solidAt(_x: number, _y: number) {
    return true;
  }

  /** Whether armour turns a shot that lands at this height. */
  guards(_y: number) {
    return false;
  }

  get standingDown() {
    return !!this.order?.yielding;
  }

  takeDamage(amount: number, _impactX?: number, cause: DefeatCause = 'combat', _impactY?: number): void {
    // Give shots already in flight a moment to clear the surrender signal.
    if (this.order?.yielding && this.order.yielding > 1350) return;
    this.hp -= this.order?.protected ? amount * 0.5 : amount;
    this.flashHit();
    if (this.hp <= 0) {
      this.die(cause);
    }
  }

  private flashHit(): void {
    // A solid flash would erase an entire capital ship during sustained fire.
    const large = this.enemyType === 'boss';
    this.setTint(large ? 0x2c180e : 0xffffff);
    this.setTintMode(large ? Phaser.TintModes.SCREEN : Phaser.TintModes.FILL);
    this.hitFlashMs = 80;
  }

  /**
   * Restores the resting tint after a flash or telegraph: aces keep their
   * gilded sheen instead of returning to an untinted sprite.
   */
  protected restoreBaseTint(): void {
    if (this.aceMarked || this.veteran) {
      this.setTint(this.aceMarked ? ACE_TINT : 0xff956b);
      this.setTintMode(Phaser.TintModes.MULTIPLY);
      return;
    }

    this.clearTint();
  }

  /** Fixed veteran hulls. An authored ace can also be a veteran, without multiplying the two bonuses. */
  promoteVeteran(): void {
    if (this.veteran) return;
    this.veteran = true;
    this.baseMaxHp ??= this.maxHp;
    const armor = this.enemyType === 'gunship' ? 13 : this.enemyType === 'fighter' ? 6 : 9;
    this.hp = this.maxHp = Math.max(this.maxHp, armor);
    this.restoreBaseTint();
  }

  isAce(): boolean {
    return this.aceMarked;
  }

  /**
   * Gilds this enemy as a Marked Ace: ~2x HP, 4x score, guaranteed power-up
   * drop on defeat (granted by the enemy-death handler via the ace flag).
   * Base stats are captured so pooled reuse can restore them exactly.
   */
  markAsAce(): void {
    if (this.aceMarked) {
      return;
    }

    this.aceMarked = true;
    this.baseMaxHp ??= this.maxHp;
    this.baseScoreValue = this.scoreValue;
    this.maxHp = Math.max(this.maxHp, Math.round(this.baseMaxHp * ACE_HP_MULTIPLIER));
    this.hp = this.maxHp;
    this.scoreValue = Math.max(1, Math.round(this.scoreValue * ACE_SCORE_MULTIPLIER));
    this.restoreBaseTint();
  }

  private clearRank(): void {
    this.veteran = false;
    this.aimLead = 0;
    this.aceMarked = false;
    if (this.baseMaxHp != null) {
      this.maxHp = this.baseMaxHp;
    }
    if (this.baseScoreValue != null) {
      this.scoreValue = this.baseScoreValue;
    }
    this.baseMaxHp = null;
    this.baseScoreValue = null;
  }

  protected invalidateHitFlash(): void {
    this.hitFlashMs = 0;
  }

  die(cause: DefeatCause = 'combat'): void {
    // Contact still breaks the formation, but cannot complete a timed kill wave.
    const credited = isCreditedDefeat(cause);
    if (credited) this.defeatCount += 1;
    this.onDefeat?.(this, cause);
    this.scene.events.emit(
      GAME_SCENE_EVENTS.enemyDeath,
      credited ? this.scoreValue : 0,
      this.x,
      this.y,
      this.aceMarked || this.alwaysDropsPowerUp(),
      cause
    );
    this.despawn();
  }

  /** Prize ships override this to always leave a power-up, the way a Marked Ace does. */
  protected alwaysDropsPowerUp(): boolean {
    return false;
  }

  /**
   * Monotonic marker used by encounter systems to distinguish a credited combat defeat
   * from ordinary pooling/despawning, even if this instance is reused immediately.
   */
  getDefeatCount(): number {
    return this.defeatCount;
  }

  despawn(): void {
    this.order = undefined;
    this.onDefeat = undefined;
    this.invalidateHitFlash();
    despawnEntity(this);
    this.clearRank();
    this.clearTint();
  }

  spawn(x: number, y: number): void {
    this.invalidateHitFlash();
    // Pooled reuse must never inherit ace tint/stats/drop state from a
    // previous life; restore base stats before hp is refilled below.
    this.clearRank();
    spawnEntity(this, x, y);
    this.gameplayTime = 0;
    this.seekerUntil = 0;
    this.roll = 0;
    this.order = undefined;
    this.evadeX = 0;
    this.rotation = 0;
    if (this.texture.frameTotal > 2) this.setFrame(this.texture.firstFrame, false, false);
    this.hp = this.maxHp;
    this.clearTint();
  }

  protected get approachSpeed() {
    return this.speed * approachScale(this.scene.cameras.main.height);
  }

  /** Steer only while approaching. Once close, commit so a last-second dodge works. */
  protected pursuit(speed: number, offset = 0): number {
    const target = this.flightTarget?.();
    if (!target || this.y < 0 || target.y - this.y < 115) return 0;
    const margin = this.displayWidth / 2;
    const aim = Math.max(
      margin,
      Math.min(combatWidth(this.scene.cameras.main) - margin, (this.order?.destination ?? target.x) + offset)
    );
    const dx = aim - this.x;
    return speed * Math.tanh(dx / 135);
  }

  protected updateHorizontalSine(
    delta: number,
    startX: number,
    sineTime: number,
    amplitude: number,
    frequency: number
  ): number {
    const nextSineTime = sineTime + delta;
    this.x = startX + Math.sin(nextSineTime * frequency) * amplitude;
    return nextSineTime;
  }

  /** Keep persistent targets in the same lane as their owner after a resize. */
  reframe(scaleX: number, _scaleY: number) {
    if (this.order?.destination !== undefined) this.order.destination *= scaleX;
  }

  protected getGameplayTime(): number {
    return this.gameplayTime;
  }

  preUpdate(time: number, delta: number): void {
    super.preUpdate(time, delta);
    if (isArcadeSimulationPaused(this.scene)) {
      return;
    }

    if (this.active) {
      if (this.despawnOffscreen && this.y > this.scene.cameras.main.height + 50) {
        this.despawn();
        return;
      }
      const gameplayDelta = Number.isFinite(delta) ? Math.max(0, delta) : 0;
      if (this.hitFlashMs > 0) {
        this.hitFlashMs -= gameplayDelta;
        if (this.hitFlashMs <= 0) {
          this.hitFlashMs = 0;
          this.restoreBaseTint();
        }
      }
      this.gameplayTime += gameplayDelta;
      const order = this.order;
      if (order?.yielding) {
        this.setVelocity(0, -12);
        return;
      }
      if (order?.retreat) {
        this.setVelocity(order.side * 115, -225);
        if (this.y < -65 || this.x < -40 || this.x > combatWidth(this.scene.cameras.main) + 40) this.despawn();
        return;
      }
      this.updateBehavior(this.gameplayTime, gameplayDelta);
      if (this.enemyType !== 'boss' && this.enemyType !== 'rival' && this.hp < this.maxHp * 0.55 && this.body) {
        if (Math.abs(this.body.velocity.x) > 62) this.setVelocityX(Math.sign(this.body.velocity.x) * 62);
      }
    }
  }

  abstract updateBehavior(time: number, delta: number): void;
}
