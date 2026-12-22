import { clampFlightX, combatWidth, FLIGHT_EDGE_MARGIN, HULL_HALF_HEIGHT, movementBuffer } from '@/utils/flightFrame';
import { prefersReducedMotion } from '@/utils/device';
import Phaser from 'phaser';
import { FLIGHT_CONFIG } from '../config/flightConfig';
import { PLAYER_CONFIG } from '../config/playerConfig';
import { getShipHull, type ShipHullId, type ShipHullSpec } from '../config/shipHulls';
import { fleetCatalog } from '@/config/fleetCatalog';
import { mastery, liveries } from '@/config/mastery';
import { PLAYER_SPRITE, bankToFrame } from '../config/shipyardSprites';
import type { FlightParams } from '../systems/flight/flightModel';
import { edgePressure, keyboardCoastDrag, keyboardDesiredVelocity, stepFlight } from '../systems/flight/flightModel';
import type { InputManager } from '../systems/InputManager';
import { PlayerStateData, getPlayerMaxHp, getPlayerFireRate, getPlayerDamage } from '../systems/PlayerState';
import { GAME_SCENE_EVENTS } from '../systems/GameSceneEvents';
import type { PlayerDamageContext, PlayerDamageResult, PlayerFatalResult } from '../systems/PlayerDamage';

/** The bank frames carry most of the visible roll; a small rotation adds a sense of yaw. */
const MOMENTUM_BANK_ROTATION = (4 * Math.PI) / 180;
const PLAYER_BANK_FRAMES = PLAYER_SPRITE.frames;

type FlightInput = Pick<InputManager, 'isLeft' | 'isRight' | 'isUp' | 'isDown' | 'getTouchDesiredVelocity'>;

interface DesiredVelocity {
  vx: number;
  vy: number;
}

export class Player extends Phaser.Physics.Arcade.Sprite {
  hp: number = PLAYER_CONFIG.baseMaxHp;
  maxHp: number = PLAYER_CONFIG.baseMaxHp;
  damage: number = PLAYER_CONFIG.baseDamage;
  private baseFireRate: number = PLAYER_CONFIG.baseFireRate;
  private rapidFireMs = 0;
  private counterfireMs = 0;
  private siphonBurstMs = 0;
  private hullSpec: ShipHullSpec = getShipHull('vanguard');
  private flight: FlightParams = FLIGHT_CONFIG;

  variant = false;
  get hull(): ShipHullSpec {
    return this.hullSpec;
  }

  get edgePressure(): number {
    const width = combatWidth(this.scene.scale);
    // Arcade updates the body before copying its position to the sprite in POST_UPDATE.
    return edgePressure(this.body?.center?.x ?? this.x, width, movementBuffer(this.scene.scale, width));
  }

  get hullId(): ShipHullId {
    return this.hullSpec.id;
  }

  get engineTint(): number {
    return this.hullSpec.engineTint;
  }

  get coreTint(): number {
    return this.hullSpec.coreTint;
  }

  get fireRate() {
    if (this.rapidFireMs > 0) return this.baseFireRate * 0.7;
    if (this.counterfireMs > 0) return this.baseFireRate * 0.72;
    if (this.siphonBurstMs > 0) return this.baseFireRate * 0.82;
    return this.baseFireRate;
  }

  boostFireRate() {
    this.rapidFireMs = 8000;
  }

  triggerSiphonBurst(durationMs = 1500) {
    this.siphonBurstMs = Math.max(this.siphonBurstMs, durationMs);
  }

  shields: number = 0;
  isAlive: boolean = true;
  isMovingUp: boolean = false;
  private deathStarted: boolean = false;
  private invulnerable: boolean = false;
  private invulnerableTimer: number = 0;
  private exhaustTimer: number = 0;
  private readonly exhaustInterval: number = 50;
  private visualFlashToken = 0;
  /** Applied acceleration in units of normal thrust, used only by the engine effects. */
  thrustX = 0;
  thrustY = 0;
  private coastDrag = FLIGHT_CONFIG.drag;
  private bank = 0;
  legendary = false;
  private finishTint = 0xffffff;
  private restoreFinish() {
    if (this.finishTint && this.finishTint !== 0xffffff) {
      this.setTint(this.finishTint);
      this.setTintMode(Phaser.TintModes.MULTIPLY);
    } else this.clearTint();
  }
  /**
   * Changes whenever the ship moved without the drag (a respawn or keyboard steering), so a held
   * touch drag re-anchors to the ship's current position instead of pulling it back.
   */
  private dragAnchorGeneration = 0;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    super(scene, x, y, 'player-ship');
    scene.add.existing(this);
    scene.physics.add.existing(this);

    this.setDepth(5);
    (this.body as Phaser.Physics.Arcade.Body).setSize(24, 32);
    this.setMaxVelocity(FLIGHT_CONFIG.maxSpeed);
    (this.body as Phaser.Physics.Arcade.Body).setMaxSpeed(FLIGHT_CONFIG.maxSpeed);
    this.setCollideWorldBounds(true);
    this.setOrigin(0.5);
  }

  applyState(state: PlayerStateData): void {
    this.hullSpec = getShipHull(state.hull);
    const spec = this.hullSpec.flight;
    this.flight =
      state.discipline === 'flight'
        ? { ...spec, maxSpeed: spec.maxSpeed * 1.12, acceleration: spec.acceleration * 1.12 }
        : spec;
    if (this.scene?.textures?.exists?.(this.hullSpec.textureKey) && this.texture?.key !== this.hullSpec.textureKey) {
      this.setTexture(this.hullSpec.textureKey, String(bankToFrame(0, PLAYER_BANK_FRAMES)));
    }
    this.setMaxVelocity(this.flight.maxSpeed);
    (this.body as Phaser.Physics.Arcade.Body | null)?.setMaxSpeed?.(this.flight.maxSpeed);
    this.coastDrag = this.flight.drag;
    this.maxHp = getPlayerMaxHp(state);
    this.hp = state.currentHp > 0 ? Math.min(state.currentHp, this.maxHp) : this.maxHp;
    this.damage = getPlayerDamage(state);
    const { paint, variant } = mastery(this.hullSpec.id);
    this.variant = !!variant && (!state.voyage || state.voyage.mode === 'plus');
    if (this.variant) this.hullSpec = { ...this.hullSpec, ability: fleetCatalog.commander[this.hullSpec.id].name };
    this.legendary = liveries[paint].name === 'Legend';
    if (this.legendary) this.hullSpec = { ...this.hullSpec, engineTint: 0xff9951, coreTint: 0x9ffff6 };
    this.finishTint = state.voyage?.mode === 'plus' && !paint ? 0xffda91 : liveries[paint].tint;
    this.restoreFinish();
    this.baseFireRate = getPlayerFireRate(state) * this.hullSpec.cadence;
    this.rapidFireMs = 0;
    this.counterfireMs = 0;
    this.siphonBurstMs = 0;
    this.shields = state.currentShields;
  }

  takeDamage(context: PlayerDamageContext): PlayerDamageResult {
    if (this.shouldIgnoreDamage()) {
      return { outcome: 'ignored', source: context.source, hullDamage: 0 };
    }

    if (this.absorbShieldHit()) {
      return { outcome: 'absorbed', source: context.source, hullDamage: 0 };
    }

    return this.applyHullDamage(context);
  }

  playDeathAnimation(): void {
    const steady = prefersReducedMotion();
    this.setVisible(true);

    this.scene.tweens.add({
      targets: this,
      y: this.y - (steady ? 0 : 18),
      angle: steady ? 0 : 28,
      alpha: 0,
      duration: 220,
      // Ease out so the hull kicks and dissolves on frame 1 instead of stalling motionless for ~70 ms.
      ease: 'Cubic.easeOut',
      onComplete: () => {
        this.setVisible(false);
      },
    });
  }

  getFireDirection(out: Phaser.Math.Vector2 = new Phaser.Math.Vector2()): Phaser.Math.Vector2 {
    return out.set(0, -1);
  }

  getMuzzlePosition(distance: number, out: Phaser.Math.Vector2 = new Phaser.Math.Vector2()): Phaser.Math.Vector2 {
    return out.set(this.x, this.y - distance);
  }

  private cloaked = false;
  get phased() {
    return this.cloaked;
  }
  set phased(value: boolean) {
    this.cloaked = value;
    if (this.isAlive) this.showHull();
  }

  private showHull() {
    this.setAlpha(this.cloaked ? 0.56 : this.invulnerable ? 0.76 : 1);
  }
  dash() {
    const { x, y } = this.body!.velocity;
    const length = Math.hypot(x, y);
    const width = combatWidth(this.scene.scale);
    const distance = Math.min(210, width * 0.36) * (this.variant ? 0.65 : 1);
    const dx = length > 20 ? x / length : 0,
      dy = length > 20 ? y / length : -1;
    this.body!.reset(
      clampFlightX(this.scene.scale, this.x + dx * distance, FLIGHT_EDGE_MARGIN),
      Phaser.Math.Clamp(this.y + dy * distance, HULL_HALF_HEIGHT, this.scene.scale.height - HULL_HALF_HEIGHT)
    );
    this.dragAnchorGeneration++;
    this.setInvulnerable(Math.max(this.invulnerableTimer, 420));
  }
  brace(duration = 3000) {
    this.setInvulnerable(duration);
    this.counterfireMs = duration;
  }

  private shouldIgnoreDamage(): boolean {
    return this.cloaked || this.invulnerable || !this.isAlive || this.deathStarted;
  }

  private absorbShieldHit(): boolean {
    if (this.shields <= 0) {
      return false;
    }

    this.shields--;
    if ((this.hullSpec?.counterfireMs ?? 0) > 0) this.counterfireMs = this.hullSpec.counterfireMs;
    this.setInvulnerable(800);
    this.flashShield();
    return true;
  }

  private applyHullDamage(context: PlayerDamageContext): PlayerDamageResult {
    const hullDamage = Math.min(this.hp, context.amount);
    this.hp = Math.round((this.hp - context.amount) * 100) / 100;

    if (this.hp <= 0) {
      this.hp = 0;
      const result: PlayerFatalResult = { outcome: 'fatal', source: context.source, hullDamage };
      this.die(result);
      return result;
    }

    this.setInvulnerable(1500);
    this.flashWhite();
    return { outcome: 'damaged', source: context.source, hullDamage };
  }

  private setInvulnerable(duration: number): void {
    this.invulnerable = true;
    this.invulnerableTimer = duration;
    this.showHull();
  }

  private flashWhite(): void {
    const flashToken = ++this.visualFlashToken;
    this.setTint(0xffffff);
    this.setTintMode(Phaser.TintModes.FILL);
    this.scene.time.delayedCall(100, this.clearTintIfAlive, [flashToken], this);
  }

  private flashShield(): void {
    const flashToken = ++this.visualFlashToken;
    this.setTint(0x44aaff);
    this.setTintMode(Phaser.TintModes.FILL);
    this.scene.time.delayedCall(150, this.clearTintIfAlive, [flashToken], this);
  }

  private clearTintIfAlive(flashToken: number): void {
    if (this.isAlive && flashToken === this.visualFlashToken) {
      this.restoreFinish();
    }
  }

  private die(result: PlayerFatalResult): void {
    if (this.deathStarted) {
      return;
    }

    this.deathStarted = true;
    this.visualFlashToken += 1;
    this.invulnerable = true;
    this.invulnerableTimer = 0;
    this.isAlive = false;
    this.coastDrag = this.flight?.drag ?? FLIGHT_CONFIG.drag;
    this.isMovingUp = false;
    this.applyDeathVisualState();
    this.disableBodyForDeath();

    this.scene.events.emit(GAME_SCENE_EVENTS.playerDeath, result);
  }

  private applyDeathVisualState(): void {
    this.scene.tweens.killTweensOf(this);
    this.setAcceleration(0, 0);
    this.setAlpha(1);
    this.setScale(1);
    this.setAngle(0);
    this.setTint(0xff6644);
  }

  private disableBodyForDeath(): void {
    const body = this.body as Phaser.Physics.Arcade.Body | null;
    if (!body) {
      return;
    }

    body.stop();
    body.enable = false;
  }

  update(inputManager: FlightInput, delta: number): void {
    if (!this.isAlive) return;

    if (this.rapidFireMs > 0) this.rapidFireMs -= delta;
    if (this.counterfireMs > 0) this.counterfireMs -= delta;
    if (this.siphonBurstMs > 0) this.siphonBurstMs -= delta;
    this.updateInvulnerability(delta);
    const horizontal = (Number(inputManager.isRight()) - Number(inputManager.isLeft())) as -1 | 0 | 1;
    const vertical = (Number(inputManager.isDown()) - Number(inputManager.isUp())) as -1 | 0 | 1;
    this.updateFlight(inputManager, horizontal, vertical, delta);
  }

  private updateFlight(inputManager: FlightInput, horizontal: -1 | 0 | 1, vertical: -1 | 0 | 1, delta: number): void {
    const keyboardSteering = horizontal !== 0 || vertical !== 0;
    if (keyboardSteering) this.dragAnchorGeneration += 1;
    const speed = this.flight.maxSpeed;
    const touch = keyboardSteering
      ? null
      : inputManager.getTouchDesiredVelocity(this.x, this.y, this.dragAnchorGeneration, speed);
    const desired: DesiredVelocity = touch ?? keyboardDesiredVelocity(horizontal, vertical, speed);
    if (touch) this.coastDrag = this.flight.drag;
    // The body is the velocity source of truth so respawns, bounds and push-backs are respected.
    const body = this.body as Phaser.Physics.Arcade.Body | null;
    const vx = body?.velocity.x ?? 0;
    const vy = body?.velocity.y ?? 0;
    const next = stepFlight(
      { vx, vy, bank: this.bank },
      desired.vx,
      desired.vy,
      delta,
      this.flight,
      this.coastDrag,
      this.edgePressure
    );
    if (keyboardSteering) this.coastDrag = keyboardCoastDrag(Math.hypot(next.vx, next.vy), this.flight.drag);
    const steering = desired.vx !== 0 || desired.vy !== 0;
    const thrustScale = delta > 0 && steering ? 1000 / (this.flight.acceleration * delta) : 0;
    this.thrustX = (next.vx - vx) * thrustScale;
    this.thrustY = (next.vy - vy) * thrustScale;
    this.setAcceleration(0, 0);
    this.setVelocity(next.vx, next.vy);
    this.bank = next.bank;
    this.rotation = next.bank * MOMENTUM_BANK_ROTATION;
    this.applyBankFrame();
    this.isMovingUp = desired.vy < 0;
    this.emitExhaustIfDue(delta, steering);
  }

  private applyBankFrame(): void {
    const frame = bankToFrame(this.bank, PLAYER_BANK_FRAMES);
    // Phaser treats numeric 0 as the default frame, which is the wings-level pose.
    if (Number(this.frame.name) !== frame) this.setFrame(String(frame), false, false);
  }

  private updateInvulnerability(delta: number): void {
    if (!this.invulnerable) {
      return;
    }

    this.invulnerableTimer -= delta;
    if (this.invulnerableTimer <= 0) {
      this.invulnerable = false;
      this.showHull();
    }
  }

  private emitExhaustIfDue(delta: number, steering: boolean): void {
    this.exhaustTimer -= delta;
    if (this.exhaustTimer > 0) {
      return;
    }

    const intensity = steering ? (this.thrustY < -0.5 ? 1.4 : 1) : 0.3;
    this.scene.events.emit(GAME_SCENE_EVENTS.playerExhaust, this.x, this.y + 20, intensity);
    this.exhaustTimer = this.exhaustInterval;
  }

  spawn(x: number, y: number, options: { hp?: number; shields?: number; invulnerabilityDuration?: number } = {}): void {
    this.enableBody(true, x, y, true, true);
    this.resetSpawnState(options.hp);
    if (options.shields !== undefined) this.shields = options.shields;
    this.stopBodyMotion();
    this.applySpawnInvulnerability(options.invulnerabilityDuration ?? 0);
  }

  private resetSpawnState(hp: number | undefined): void {
    this.visualFlashToken += 1;
    this.hp = hp ?? this.maxHp;
    this.isAlive = true;
    this.isMovingUp = false;
    this.deathStarted = false;
    this.rapidFireMs = 0;
    this.counterfireMs = 0;
    this.siphonBurstMs = 0;
    this.coastDrag = this.flight.drag;
    this.bank = 0;
    this.thrustX = this.thrustY = 0;
    this.dragAnchorGeneration += 1;
    this.applyBankFrame();
    this.setAcceleration(0, 0);
    this.setVisible(true);
    this.setAlpha(1);
    this.setScale(1);
    this.setAngle(0);
    this.invulnerable = false;
    this.invulnerableTimer = 0;
    this.restoreFinish();
  }

  private stopBodyMotion(): void {
    const body = this.body as Phaser.Physics.Arcade.Body | null;
    body?.stop();
  }

  private applySpawnInvulnerability(duration: number): void {
    if (duration > 0) {
      this.setInvulnerable(duration);
    }
  }

  prepareForRespawn(): void {
    if (this.isAlive) {
      return;
    }

    this.visualFlashToken += 1;
    this.scene.tweens.killTweensOf(this);
    this.restoreFinish();
    this.setVisible(false);
    this.setAlpha(0);
  }
}
