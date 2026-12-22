import Phaser from 'phaser';
import { EnemyBase, type DefeatCause } from './EnemyBase';
import { Player } from '../Player';
import type { BossAttackConfig, BossConfig, BossPhaseConfig, BossStyle } from '../../config/LevelsConfig';
import { GAME_SCENE_EVENTS } from '../../systems/GameSceneEvents';
import { combatTactics } from '@/config/gameplayDifficulty';
import {
  resolveBossMovement,
  resolveBossTravel,
  resolveAnchor,
  pursuitTarget,
  ARRIVAL_Y,
  CONTROL_INSET,
} from './boss/movement';
import {
  BossArmour,
  BossAttackSchedule,
  resolveBossPhaseIndex,
  resolveFastKillBonus,
  resolveTwinAttack,
} from './boss/attackSchedule';
import { getCombatBounds } from '../../utils/layout';
import { bossTextureKey } from '../../config/shipyardSprites';
import { BossVisualRig } from './boss/BossVisualRig';
import { CapitalRig } from './boss/CapitalRig';
import { PART, capitalReach, capitalScale, hullMask, partAt, partBeside } from './boss/hull';
import { fleetCatalog } from '@/config/fleetCatalog';
import { BossAttackRuntime, type BossBeamLauncher, type BossSummonHandler } from './boss/BossAttackRuntime';
import { BossTintController } from './boss/BossTintController';

/** How fast a boss flies between anchors: quick enough to keep the rotation moving, slow enough to follow. */
const TRAVEL_SPEED = 260;
/** How fast the hull closes on its bob line, so leaving an anchor glides into the bob and never snaps. */
const BOB_SETTLE_SPEED = 120;

const ENTRANCE_MS = 2700;

interface BossEntrance {
  draw(progress: number, homeY: number): void;
  destroy(): void;
}

export class Boss extends EnemyBase {
  /** 1-based, as announced to the player. */
  phase = 1;
  siphoning = false;
  lens?: { x: number };
  rotorAngle?: number;

  get nextPattern() {
    return this.schedule.upcoming?.volley[0].kind;
  }

  // Arena effects replace one scheduled volley or silence it, never add a second attack.
  private replacement?: BossAttackConfig | null;
  redirectVolley(attack: BossAttackConfig | null, delay = 0) {
    this.replacement = attack;
    if (delay) this.schedule.hold(this.getGameplayTime(), delay);
  }
  twin?: Boss;
  onTwinLost?: (survivor: Boss, lost: Boss) => void;
  /** Authored offsets stay in the model's 88 × 56 coordinate space. */
  get hullScale() {
    return this.scaleX;
  }

  get capital() {
    return this.config ? fleetCatalog.fittings[this.getPhaseConfig().style].capital : undefined;
  }

  override castShadow(cast: Parameters<EnemyBase['castShadow']>[0]) {
    if (this.capital) for (const wing of this.capitalRig.wings) cast(wing, 2.2);
    cast(this, this.capital ? 2.2 : 1);
  }

  /** Guns on a capital ship sit inside its outline, so its shots still give the pilot room to react. */
  muzzleY(offset: number) {
    return this.y + offset * this.hullScale * (this.capital ? 0.56 : 1);
  }

  /** The Arcade body only finds candidates. The drawn hull decides, and a lost wing stops nothing. */
  override solidAt(x: number, y: number) {
    return !this.solid || this.partAt(x, y) !== null;
  }

  private partAt(x: number, y: number) {
    if (!this.solid) return null;
    const lost = { drive: this.driveLost, battery: this.batteryLost };
    return partAt(this.solid, (x - this.x) / this.hullScale, (y - this.y) / this.hullScale, lost);
  }

  get combinedHp() {
    return this.hp + (this.twin?.active ? this.twin.hp : 0);
  }
  get combinedMaxHp() {
    return this.maxHp + (this.twin?.maxHp ?? 0);
  }
  private readonly armour = new BossArmour();
  get driveDamage() {
    return this.armour.driveDamage;
  }
  get batteryDamage() {
    return this.armour.batteryDamage;
  }
  private tactics = combatTactics(0, 'normal');
  private movementTime = 0;
  get driveLost() {
    return this.driveDamage >= 1;
  }
  get batteryLost() {
    return this.batteryDamage >= 1;
  }
  get hasHangar() {
    return this.config?.phases.some((p) => p.attacks.some((a) => a.volley.some((v) => v.kind === 'summon')));
  }

  /** A ship running on one drive vents its core briefly after each volley. */
  get venting() {
    return this.driveLost && !this.batteryLost && this.getGameplayTime() - this.lastVolleyTime < 650;
  }
  private config: BossConfig | null = null;
  private schedule = new BossAttackSchedule(0, false);
  private reach = 44;
  private baseY = ARRIVAL_Y;
  private approachY = ARRIVAL_Y;
  private moveDir = 1;
  /** 0-1 charge before the next volley, drawn by the visual rig. */
  private attackWindup = 0;
  private lastVolleyTime = -Infinity;
  private entrance?: BossEntrance;
  private volleysFired = 0;
  /** Where the boss is flying for the next attack, or null once there (or when it has no anchor). */
  private travelTarget: { x: number; y: number } | null = null;
  /** The anchored attack the boss has reached and holds still for until it fires. */
  private holdingFor: BossAttackConfig | null = null;
  private readonly tintController: BossTintController;
  private readonly visualRig: BossVisualRig;
  private readonly capitalRig: CapitalRig;
  private solid: Uint8Array | null = null;
  private readonly attackRuntime: BossAttackRuntime;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    super(scene, x, y, 'mechanisms');
    this.speed = 0;
    this.scoreValue = 2000;
    this.enemyType = 'boss';
    this.despawnOffscreen = false;
    this.visualRig = new BossVisualRig(scene);
    this.capitalRig = new CapitalRig(scene);
    this.attackRuntime = new BossAttackRuntime(scene, this);
    this.tintController = new BossTintController({
      scene,
      isActive: () => this.active,
      setTint: (color) => this.setTint(color),
      setTintMode: (mode) => this.setTintMode(mode),
      clearTint: () => this.clearTint(),
      restoreHullTint: () => this.restoreBaseTint(),
      clearHitFlash: () => this.invalidateHitFlash(),
    });
  }

  get entering() {
    return !!this.entrance;
  }

  // The ship in the background has no body. Keep the pooled combat hull off the flight plane.
  enter(entrance: BossEntrance) {
    this.entrance = entrance;
    this.setVisible(false);
    this.body!.enable = false;
  }

  get vulnerable() {
    return !this.entering && !this.tintController.isShieldActive;
  }

  override takeDamage(amount: number, impactX?: number, _cause?: DefeatCause, impactY = this.y): void {
    if (this.entering) return;
    if (this.tintController.isShieldActive) {
      this.tintController.flashShieldImpact();
      return;
    }

    if (impactX !== undefined) {
      const part = this.partAt(impactX, impactY) ?? partBeside((impactX - this.x) / this.hullScale);
      amount = this.armour.hit(amount, part);
      if (this.venting && part === PART.core) amount *= 1.35;
    }
    super.takeDamage(this.siphoning ? amount * 0.5 : amount);
  }

  setEnemyBulletGroup(group: Phaser.Physics.Arcade.Group): void {
    this.attackRuntime.setBulletGroup(group);
  }

  setSummonHandler(handler: BossSummonHandler): void {
    this.attackRuntime.setSummonHandler(handler);
  }

  setBeamLauncher(launcher: BossBeamLauncher): void {
    this.attackRuntime.setBeamLauncher(launcher);
  }

  setPlayer(player: Player | null): void {
    this.attackRuntime.setPlayer(player);
  }

  /** `config` is required on first spawn; a pooled respawn without one replays the last fight. */
  override spawn(
    x: number,
    y: number,
    config: BossConfig | null = this.config,
    tactics = combatTactics(0, 'normal')
  ): void {
    this.tactics = tactics;
    if (!config) throw new Error('A boss needs its fight config to spawn');
    this.tintController.invalidate();
    this.siphoning = false;
    this.twin = undefined;
    this.onTwinLost = undefined;
    this.config = config;
    this.maxHp = config.maxHp;
    this.schedule = new BossAttackSchedule(config.parSeconds * 1000, config.escalatesPastPar);
    this.phase = 1;
    this.wear(config.phases[0].style);
    // Keep a stable footprint through armour changes. Exclude antennae and empty frame corners.
    if (this.capital) (this.body as Phaser.Physics.Arcade.Body).setSize(86, 58);
    else (this.body as Phaser.Physics.Arcade.Body).setSize(72, 40);
    super.spawn(x, y);
    this.layout();
    this.resetCombatState();
  }

  /** All phases share one footprint. Leave space below the status bar and beside the touch keys. */
  layout() {
    const { width, height, left, right } = getCombatBounds(this.scene);
    const size = capitalScale(this.config!.phases[0].style, width, height);
    this.setScale(size);
    // Anchor travel bypasses patrol bounds. Reframe immediately, even during a paused rotation.
    if (this.entering) this.x = left + width * (this.twin ? (this.config?.twin ? 0.29 : 0.71) : 0.5);
    this.reach = this.capital ? capitalReach(size, width, CONTROL_INSET) : 44 * size;
    this.x = Phaser.Math.Clamp(this.x, left + this.reach, right - this.reach - CONTROL_INSET);
    (this.body as Phaser.Physics.Arcade.Body).updateFromGameObject();
    this.baseY = this.approachY = this.capital
      ? (width < 600 ? 62 : 22) + 27 * size
      : Math.max(ARRIVAL_Y, Math.min(height * 0.29, (width < 600 ? 108 : 91) + 27 * size));
    this.travelTarget = this.holdingFor = null;
  }

  override preUpdate(time: number, delta: number): void {
    super.preUpdate(time, delta);
    if (!this.active || !this.config || this.entering) return;
    const now = this.getGameplayTime();
    const windup = this.attackWindup;
    const recoil = Math.max(0, 1 - (now - this.lastVolleyTime) / 180);
    const { style } = this.getPhaseConfig();
    if (this.capital) {
      this.capitalRig.update(this, style, now, windup, recoil, this.tintController.isShieldActive);
      return;
    }
    this.visualRig.update(
      this,
      style,
      now,
      windup,
      recoil,
      this.tintController.isShieldActive,
      this.attackRuntime.getPlayer(),
      now - ENTRANCE_MS
    );
  }

  private endEntrance() {
    this.entrance?.destroy();
    this.entrance = undefined;
  }

  override despawn(): void {
    this.endEntrance();
    this.visualRig.hide();
    this.capitalRig.hide();
    super.despawn();
  }

  /** `time` is this boss's gameplay clock: milliseconds of unpaused fight since it spawned. */
  updateBehavior(time: number, delta: number): void {
    this.attackWindup = 0;
    if (!this.config) return;
    if (this.entrance) {
      if (time < ENTRANCE_MS) {
        this.entrance.draw(time / ENTRANCE_MS, this.baseY);
        return;
      }
      this.endEntrance();
      this.schedule.hold(time);
      this.setVisible(true);
      this.body!.enable = true;
      this.body!.reset(this.x, this.baseY);
      this.movementTime = time;
      this.tintController.setShieldActive(this.schedule.upcoming?.shielded === true);
      return;
    }

    this.updatePhaseState(time);
    // A wrecked drive coasts between attacks. Its reserve thrusters pulse during the visible wind-up.
    const thrust = this.tactics.reserveThrust && this.schedule.windup(time) > 0;
    const step = delta * (this.driveLost ? (thrust ? 1.65 : this.venting ? 0.32 : 0.62) : 1);
    this.movementTime += step;
    this.updateMovement(time, step);
    if (this.attackRuntime.hasBulletGroup()) {
      this.attackRuntime.fireQueuedShots(time);
      const attack = this.schedule.takeDue(time);
      if (attack) {
        if (this.replacement !== null) this.fireAttack(this.replacement ?? attack, time);
        this.holdingFor = null;
        this.replacement = undefined;
      }
      if (this.replacement !== null) this.attackWindup = this.schedule.windup(time);
    }
    // After firing, so the shield opens on the frame a shielded volley leaves, not one frame later.
    this.tintController.setShieldActive(!this.driveLost && this.schedule.upcoming?.shielded === true);
  }

  private resetCombatState(): void {
    this.armour.reset(this.maxHp);
    this.movementTime = 0;
    this.phase = 1;
    this.baseY = this.approachY;
    this.moveDir = 1;
    this.volleysFired = 0;
    this.lastVolleyTime = -Infinity;
    this.attackWindup = 0;
    this.attackRuntime.reset();
    this.replacement = this.lens = this.rotorAngle = undefined;
    this.travelTarget = null;
    this.holdingFor = null;
    this.tintController.reset();
    this.schedule.start(this.getPhaseConfig().attacks, 0);
  }

  private getPhaseConfig(): BossPhaseConfig {
    const phases = this.config?.phases ?? [];
    const phase = phases[this.phase - 1] ?? phases[0];
    if (!phase) throw new Error('A boss needs at least one phase');
    return phase;
  }

  private updateMovement(time: number, delta: number): void {
    const viewport = getCombatBounds(this.scene);
    const upcoming = this.schedule.upcoming;
    // The Architect crosses the arena before its late spirals. Travel honours the full wind-up.
    const sweep = this.tactics.finalSweep && this.phase === 4 && upcoming?.volley[0]?.kind === 'spiral';
    if (upcoming && (upcoming.anchor || sweep) && this.holdingFor !== upcoming) {
      this.travelTarget ??= resolveAnchor(
        upcoming.anchor ?? { x: this.x < viewport.centerX ? 0.8 : 0.2, y: 108 },
        viewport,
        this.reach,
        this.approachY
      );
      const step = resolveBossTravel({ x: this.x, y: this.y }, this.travelTarget, TRAVEL_SPEED, delta);
      this.x = step.x;
      this.y = step.y;
      // The volley waits until the boss is in place, then charges in full.
      this.schedule.hold(time);
      if (step.arrived) {
        this.holdingFor = upcoming;
        this.travelTarget = null;
        this.baseY = step.y;
      }
      return;
    }
    if (this.holdingFor) return;

    const phase = this.getPhaseConfig();
    const player = this.attackRuntime.getPlayer();
    const partner = this.twin?.active ? this.twin : null;
    const exchange = partner && this.exchanging;
    const course = exchange ? partner.getPhaseConfig().movement : phase.movement;
    const inset = Math.max(0, this.reach - course.edgePadding);
    const movement = resolveBossMovement({
      movement: course,
      x: this.x,
      baseY: this.baseY + (partner && !this.config?.twin ? 78 : 0),
      moveDir: this.moveDir,
      time: this.movementTime,
      delta,
      playerX: player
        ? pursuitTarget(
            player.x,
            viewport.width,
            this.tactics.flank && this.driveLost,
            this.volleysFired,
            phase.style === 'architect' && this.phase === 3 ? player.body!.velocity.x : 0
          )
        : undefined,
      minX: viewport.left + inset,
      maxX: viewport.right - inset - CONTROL_INSET,
    });

    const maxRise = (BOB_SETTLE_SPEED * delta) / 1000;
    this.x = movement.x;
    this.y += Phaser.Math.Clamp(movement.y - this.y, -maxRise, maxRise);
    this.moveDir = movement.moveDir;
  }

  private updatePhaseState(time: number): void {
    const config = this.config;
    if (!config) return;
    const next = resolveBossPhaseIndex(config.phases, this.phase - 1, this.hp / this.maxHp);
    if (next === null) return;

    const previousStyle = this.getPhaseConfig().style;
    this.phase = next + 1;
    const phase = this.getPhaseConfig();
    this.schedule.start(phase.attacks, time, config.phaseChangePauseMs);
    this.attackRuntime.cancelBurst();
    this.replacement = undefined;
    this.travelTarget = null;
    this.holdingFor = null;
    if (phase.style !== previousStyle) this.wear(phase.style);
    this.scene.events.emit(GAME_SCENE_EVENTS.bossPhaseChange, this.phase);
    this.tintController.flashPhaseChange();
  }

  /** The picture and what can be hit always change together. */
  private wear(style: BossStyle) {
    this.setTexture(bossTextureKey(style));
    this.solid = this.capital ? hullMask(this.texture) : null;
  }

  private get exchangeCycle() {
    return this.getGameplayTime() / 7200;
  }

  get exchangeCue() {
    return Math.max(0, (this.exchangeCycle % 1) * 6 - 5);
  }

  private get exchanging() {
    return Math.floor(this.exchangeCycle) % 2 === 1;
  }

  private fireAttack(attack: BossAttackConfig, time: number): void {
    const partner = this.twin;
    const chosen = resolveTwinAttack(
      attack,
      this.getPhaseConfig().attacks,
      partner ? partner.getPhaseConfig().attacks : null,
      Boolean(partner?.active),
      this.exchanging,
      this.volleysFired
    );
    this.attackRuntime.fireVolley(chosen, {
      time,
      moveDir: this.moveDir,
      volley: this.volleysFired,
      tactics: this.tactics,
      finalPhase: this.phase === this.config?.phases.length,
    });
    this.lastVolleyTime = time;
    this.volleysFired += 1;
  }

  protected override restoreBaseTint(): void {
    if (this.tintController.applyBaseTint()) return;
    super.restoreBaseTint();
  }

  override die(): void {
    // The fight clock is this boss's gameplay time, so pauses and hit-stops never cost the bonus.
    const parMs = (this.config?.parSeconds ?? 0) * 1000;
    const fastKillBonus = resolveFastKillBonus(this.getGameplayTime(), parMs);
    if (this.twin?.active) this.onTwinLost?.(this.twin, this);
    else this.scene.events.emit(GAME_SCENE_EVENTS.bossDeath, this.scoreValue, this.x, this.y, fastKillBonus);
    this.scene.events.emit(GAME_SCENE_EVENTS.enemyDeath, this.scoreValue, this.x, this.y, false, 'combat');
    this.tintController.reset();
    this.despawn();
  }
}
