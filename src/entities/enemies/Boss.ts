import Phaser from 'phaser';
import { EnemyBase } from './EnemyBase';
import { Player } from '../Player';
import type {
  BossAnchor,
  BossAttackConfig,
  BossConfig,
  BossPhaseConfig,
  BossShotPattern,
} from '../../config/LevelsConfig';
import { GAME_SCENE_EVENTS } from '../../systems/GameSceneEvents';
import { fireAt, fireBossPattern } from './boss/volleys';
import { resolveBossMovement, resolveBossTravel } from './boss/movement';
import { resolveBossPhaseIndex } from './boss/phaseTransition';
import { BossAttackSchedule, resolveFastKillBonus } from './boss/attackSchedule';
import { getViewportBounds } from '../../utils/layout';
import { bossTextureKey } from '../../config/shipyardSprites';
import { BossVisualRig, capitalScale } from './boss/BossVisualRig';
import { BossAttackRuntime, type BossBeamLauncher, type BossSummonHandler } from './boss/BossAttackRuntime';
import { shakeCamera } from '@/systems/effects/cameraShake';

/** Reference height for authored anchors before adjusting for the HUD. */
const ARRIVAL_Y = 80;
const CONTROL_INSET = 70;
/** How fast a boss flies between anchors: quick enough to keep the rotation moving, slow enough to follow. */
const TRAVEL_SPEED = 260;
/** How fast the hull closes on its bob line, so leaving an anchor glides into the bob and never snaps. */
const BOB_SETTLE_SPEED = 120;
const SHIELD_TINT = 0x77ccff;

/** A queued shot of an aimed burst, due at a time on the boss's gameplay clock. */
interface QueuedShot {
  at: number;
  speed: number;
  originY: number;
}

const ENTRANCE_MS = 2700;

interface BossEntrance {
  draw(progress: number, homeY: number): void;
  destroy(): void;
}

export class Boss extends EnemyBase {
  /** 1-based, as announced to the player. */
  phase = 1;
  siphoning = false;
  twin?: Boss;
  onTwinLost?: (survivor: Boss, lost: Boss) => void;
  /** Authored offsets stay in the model's 88 × 56 coordinate space. */
  get hullScale() {
    return this.scaleX;
  }

  get combinedHp() {
    return this.hp + (this.twin?.active ? this.twin.hp : 0);
  }
  get combinedMaxHp() {
    return this.maxHp + (this.twin?.maxHp ?? 0);
  }
  private driveHits = 0;
  private batteryHits = 0;
  get driveDamage() {
    return this.driveHits / Math.ceil(this.maxHp * 0.115);
  }
  get batteryDamage() {
    return this.batteryHits / Math.ceil(this.maxHp * 0.115);
  }
  private hardSector = 0;
  private movementTime = 0;
  private salvoIndex = 0;
  get driveLost() {
    return this.driveDamage >= 1;
  }
  get batteryLost() {
    return this.batteryDamage >= 1;
  }
  private config: BossConfig | null = null;
  private schedule = new BossAttackSchedule(0, false);
  private baseY = ARRIVAL_Y;
  private approachY = ARRIVAL_Y;
  private moveDir = 1;
  /** 0-1 charge before the next volley, drawn by the visual rig. */
  private attackWindup = 0;
  private lastVolleyTime = -Infinity;
  private entrance?: BossEntrance;
  private volleysFired = 0;
  private readonly patternUses = new Map<BossShotPattern, number>();
  private queuedShots: QueuedShot[] = [];
  /** Where the boss is flying for the next attack, or null once there (or when it has no anchor). */
  private travelTarget: { x: number; y: number } | null = null;
  /** The anchored attack the boss has reached and holds still for until it fires. */
  private holdingFor: BossAttackConfig | null = null;
  private shieldActive = false;
  private bossFlashToken = 0;
  private readonly visualRig: BossVisualRig;
  private readonly attackRuntime: BossAttackRuntime;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    super(scene, x, y, bossTextureKey('barrage'));
    this.speed = 0;
    this.scoreValue = 2000;
    this.enemyType = 'boss';
    this.despawnOffscreen = false;
    this.visualRig = new BossVisualRig(scene);
    this.attackRuntime = new BossAttackRuntime(scene, this);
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
    return !this.entering && !this.shieldActive;
  }

  override takeDamage(amount: number, impactX?: number): void {
    if (this.entering) return;
    if (this.shieldActive) {
      this.flashShieldImpact();
      return;
    }

    // Module hits still count toward hull damage. Unaimed damage never selects a wing.
    if (impactX !== undefined) {
      const offset = (impactX - this.x) / this.hullScale;
      if (Math.abs(offset) <= 10) {
        if (this.driveLost && this.batteryLost) amount *= 1.5;
      } else if (offset < 0 ? this.driveLost : this.batteryLost) {
        // A burnt-out socket still transfers shock, but rewards moving onto the live module or core.
        amount *= 0.5;
      } else if (offset < 0) this.driveHits += amount;
      else this.batteryHits += amount;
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
  override spawn(x: number, y: number, config: BossConfig | null = this.config, hardSector = 0): void {
    this.hardSector = hardSector;
    if (!config) throw new Error('A boss needs its fight config to spawn');
    this.bossFlashToken += 1;
    this.siphoning = false;
    this.twin = undefined;
    this.onTwinLost = undefined;
    this.config = config;
    this.maxHp = config.maxHp;
    this.schedule = new BossAttackSchedule(config.parSeconds * 1000, config.escalatesPastPar);
    this.setTexture(bossTextureKey(config.phases[0].style));
    // Keep a stable footprint through armour changes. Exclude antennae and empty frame corners.
    (this.body as Phaser.Physics.Arcade.Body).setSize(72, 40);
    super.spawn(x, y);
    this.layout();
    this.resetCombatState();
  }

  /** All phases share one footprint. Leave space below the status bar and beside the touch keys. */
  layout() {
    const { width, height, left, right } = getViewportBounds(this.scene);
    const size = capitalScale(this.config!.phases[0].style, width, height);
    this.setScale(size);
    // Anchor travel bypasses patrol bounds. Reframe immediately, even during a paused rotation.
    if (this.entering) this.x = left + width * (this.twin ? (this.config?.twin ? 0.29 : 0.71) : 0.5);
    this.x = Phaser.Math.Clamp(this.x, left + 44 * size, right - 44 * size - CONTROL_INSET);
    (this.body as Phaser.Physics.Arcade.Body).updateFromGameObject();
    this.baseY = this.approachY = Math.max(ARRIVAL_Y, Math.min(height * 0.29, (width < 600 ? 108 : 91) + 27 * size));
    this.travelTarget = this.holdingFor = null;
  }

  override preUpdate(time: number, delta: number): void {
    super.preUpdate(time, delta);
    if (!this.active || !this.config || this.entering) return;
    const now = this.getGameplayTime();
    this.visualRig.update(
      this,
      this.getPhaseConfig().style,
      now,
      this.attackWindup,
      Math.max(0, 1 - (now - this.lastVolleyTime) / 180),
      this.shieldActive,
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
      this.setShieldActive(this.schedule.upcoming?.shielded === true);
      return;
    }

    this.updatePhaseState(time);
    // A wrecked drive coasts between attacks. Its reserve thrusters pulse during the visible wind-up.
    const thrust = this.hardSector >= 5 && this.schedule.windup(time) > 0;
    const step = delta * (this.driveLost ? (thrust ? 1.65 : 0.62) : 1);
    this.movementTime += step;
    this.updateMovement(time, step);
    if (this.attackRuntime.hasBulletGroup()) {
      this.fireQueuedShots(time);
      const attack = this.schedule.takeDue(time);
      if (attack) this.fireAttack(attack, time);
      this.attackWindup = this.schedule.windup(time);
    }
    // After firing, so the shield opens on the frame a shielded volley leaves, not one frame later.
    this.setShieldActive(!this.driveLost && this.schedule.upcoming?.shielded === true);
  }

  private resetCombatState(): void {
    this.driveHits = this.batteryHits = this.salvoIndex = this.movementTime = 0;
    this.phase = 1;
    this.baseY = this.approachY;
    this.moveDir = 1;
    this.volleysFired = 0;
    this.lastVolleyTime = -Infinity;
    this.attackWindup = 0;
    this.patternUses.clear();
    this.queuedShots = [];
    this.travelTarget = null;
    this.holdingFor = null;
    this.shieldActive = false;
    this.schedule.start(this.getPhaseConfig().attacks, 0);
    this.clearTint();
  }

  private getPhaseConfig(): BossPhaseConfig {
    const phases = this.config?.phases ?? [];
    const phase = phases[this.phase - 1] ?? phases[0];
    if (!phase) throw new Error('A boss needs at least one phase');
    return phase;
  }

  private updateMovement(time: number, delta: number): void {
    const viewport = getViewportBounds(this.scene);
    const upcoming = this.schedule.upcoming;
    // The Architect crosses the arena before its late spirals. Travel honours the full wind-up.
    const sweep = this.hardSector === 14 && this.phase === 4 && upcoming?.volley[0]?.kind === 'spiral';
    if (upcoming && (upcoming.anchor || sweep) && this.holdingFor !== upcoming) {
      this.travelTarget ??= this.resolveAnchor(
        upcoming.anchor ?? { x: this.x < viewport.centerX ? 0.8 : 0.2, y: 108 },
        viewport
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
    const flanking = this.hardSector >= 6 && this.driveLost;
    const flank = flanking ? (this.volleysFired % 2 ? -1 : 1) * Math.min(viewport.width * 0.19, 176) : 0;
    const course = exchange ? partner.getPhaseConfig().movement : phase.movement;
    const inset = Math.max(0, 44 * this.hullScale - course.edgePadding);
    const movement = resolveBossMovement({
      movement: course,
      x: this.x,
      baseY: this.baseY + (partner && !this.config?.twin ? 78 : 0),
      moveDir: this.moveDir,
      time: this.movementTime,
      delta,
      playerX: player
        ? player.x +
          flank +
          (phase.style === 'architect' && this.phase === 3
            ? Phaser.Math.Clamp(player.body!.velocity.x * 0.26, -135, 135)
            : 0)
        : undefined,
      minX: viewport.left + inset,
      maxX: viewport.right - inset - CONTROL_INSET,
    });

    const maxRise = (BOB_SETTLE_SPEED * delta) / 1000;
    this.x = movement.x;
    this.y += Phaser.Math.Clamp(movement.y - this.y, -maxRise, maxRise);
    this.moveDir = movement.moveDir;
  }

  private resolveAnchor(anchor: BossAnchor, viewport: ReturnType<typeof getViewportBounds>): { x: number; y: number } {
    const margin = 44 * this.hullScale;
    return {
      x: Phaser.Math.Clamp(
        viewport.left + anchor.x * viewport.width,
        viewport.left + margin,
        viewport.right - margin - CONTROL_INSET
      ),
      y: viewport.top + anchor.y + this.approachY - ARRIVAL_Y,
    };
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
    this.queuedShots = [];
    this.travelTarget = null;
    this.holdingFor = null;
    if (phase.style !== previousStyle) this.setTexture(bossTextureKey(phase.style));
    this.scene.events.emit(GAME_SCENE_EVENTS.bossPhaseChange, this.phase);
    this.flashPhaseChange();
  }

  private setShieldActive(active: boolean): void {
    if (this.shieldActive === active) {
      return;
    }

    this.shieldActive = active;
    this.invalidateHitFlash();
    if (active) {
      this.setTint(SHIELD_TINT);
      this.setTintMode(Phaser.TintModes.MULTIPLY);
      return;
    }

    this.clearTint();
  }

  private get exchanging() {
    return Math.floor(this.getGameplayTime() / 7200) % 2 === 1;
  }

  private fireAttack(attack: BossAttackConfig, time: number): void {
    const partner = this.twin;
    if (partner && !partner.active) {
      // Each pair of volleys advances both rotations by one attack.
      const source = this.volleysFired % 2 === 0 ? this : partner;
      const options = source.getPhaseConfig().attacks;
      attack = options[Math.floor(this.volleysFired / 2) % options.length];
    } else if (partner && this.exchanging) {
      const options = partner.getPhaseConfig().attacks;
      attack = options[this.volleysFired % options.length];
    }
    this.fireVolley(attack, time);
    this.lastVolleyTime = time;
    this.volleysFired += 1;
    this.holdingFor = null;
  }

  private fireVolley(attack: BossAttackConfig, time: number) {
    const runtime = this.attackRuntime;
    const viewport = getViewportBounds(this.scene);
    // Replace a scheduled attack only. Keep the warning, wall openings and twin rotations intact.
    const counter = this.hardSector >= 5 && this.batteryLost;
    const exposed = this.driveLost && this.phase === this.config?.phases.length;
    const finalBurst =
      exposed &&
      this.volleysFired % 3 === 1 &&
      !this.twin &&
      !attack.volley.some((p) => p.kind === 'wall' || p.kind === 'beam');
    if (counter && (finalBurst || attack.volley.every((p) => p.kind === 'summon'))) {
      this.crossfire(runtime);
      return;
    }
    for (let pattern of attack.volley) {
      if (this.getPhaseConfig().style === 'breaker' && pattern.kind === 'arc' && pattern.originsX) {
        const arms = pattern.originsX.filter((x) => (x < 0 ? !this.driveLost : !this.batteryLost));
        if (!arms.length) {
          if (counter) this.crossfire(runtime);
          continue;
        }
        pattern = { ...pattern, originsX: arms };
      }
      const uses = this.patternUses.get(pattern) ?? 0;
      if (pattern.kind === 'wall') this.patternUses.set(pattern, uses + 1);
      const look = pattern.kind === 'aimedBurst' || pattern.kind === 'aimedArc' ? 'aimed' : 'barb';
      fireBossPattern(pattern, {
        x: this.x,
        y: this.y,
        scale: this.hullScale,
        moveDir: this.moveDir,
        volley: this.volleysFired,
        time,
        patternUses: uses,
        viewport: { left: viewport.left, width: viewport.width },
        fireBullet: (x, y, velocityX, velocityY) => {
          if (this.canFire()) runtime.fireBullet(x, y, velocityX, velocityY, look);
        },
        getPlayerAimAngle: (exitY) => runtime.getPlayerAimAngle(exitY, this.hardSector >= 4 ? 0.16 : 0),
        summonEscorts: (types) => {
          if (!this.batteryLost) runtime.summonEscorts(types);
        },
        launchBeam: (beam) => runtime.launchBeam(beam),
        queueAimedShot: (delayMs, speed, originY) => this.queuedShots.push({ at: time + delayMs, speed, originY }),
      });
    }
  }

  private crossfire(runtime: BossAttackRuntime) {
    // Two crossing groups leave a seam around the predicted heading.
    const exitY = this.y + 24 * this.hullScale;
    const angle = runtime.getPlayerAimAngle(exitY, 0.16);
    for (const side of [-1, 1]) {
      for (let i = 0; i < (this.hardSector >= 11 ? 4 : 3); i++) {
        fireAt(
          (x, y, vx, vy) => runtime.fireBullet(x, y, vx, vy, 'aimed'),
          this.x + side * 26 * this.hullScale,
          exitY,
          angle + side * (9 + i * 10),
          1.08
        );
      }
    }
  }

  private canFire() {
    return !this.batteryLost || ++this.salvoIndex % 3 !== 0;
  }

  private fireQueuedShots(time: number): void {
    if (this.queuedShots.length === 0) return;
    const runtime = this.attackRuntime;
    const due = this.queuedShots.filter((shot) => shot.at <= time);
    this.queuedShots = this.queuedShots.filter((shot) => shot.at > time);
    for (const shot of due) {
      if (!this.canFire()) continue;
      const exitY = this.y + shot.originY * this.hullScale;
      fireAt(
        (x, y, velocityX, velocityY) => runtime.fireBullet(x, y, velocityX, velocityY, 'aimed'),
        this.x,
        exitY,
        runtime.getPlayerAimAngle(exitY),
        shot.speed
      );
    }
  }

  protected override restoreBaseTint(): void {
    if (this.shieldActive) {
      this.setTint(SHIELD_TINT);
      this.setTintMode(Phaser.TintModes.MULTIPLY);
      return;
    }

    super.restoreBaseTint();
  }

  private flashShieldImpact(): void {
    const flashToken = ++this.bossFlashToken;
    this.setTint(0x356195);
    this.setTintMode(Phaser.TintModes.SCREEN);
    this.scene.time.delayedCall(70, this.restoreShieldTintAfterImpact, [flashToken], this);
  }

  private flashPhaseChange(): void {
    const flashToken = ++this.bossFlashToken;
    this.invalidateHitFlash();
    this.setTint(0xff0000);
    this.setTintMode(Phaser.TintModes.MULTIPLY);
    shakeCamera(this.scene, 300, 0.02);
    this.scene.time.delayedCall(300, this.restoreTintAfterPhaseChangeFlash, [flashToken], this);
  }

  private restoreShieldTintAfterImpact(flashToken: number): void {
    if (this.active && this.shieldActive && flashToken === this.bossFlashToken) {
      this.setTint(SHIELD_TINT);
      this.setTintMode(Phaser.TintModes.MULTIPLY);
    }
  }

  private restoreTintAfterPhaseChangeFlash(flashToken: number): void {
    if (!this.active || flashToken !== this.bossFlashToken) {
      return;
    }

    this.restoreBaseTint();
  }

  override die(): void {
    // The fight clock is this boss's gameplay time, so pauses and hit-stops never cost the bonus.
    const parMs = (this.config?.parSeconds ?? 0) * 1000;
    const fastKillBonus = resolveFastKillBonus(this.getGameplayTime(), parMs);
    if (this.twin?.active) this.onTwinLost?.(this.twin, this);
    else this.scene.events.emit(GAME_SCENE_EVENTS.bossDeath, this.scoreValue, this.x, this.y, fastKillBonus);
    this.scene.events.emit(GAME_SCENE_EVENTS.enemyDeath, this.scoreValue, this.x, this.y);
    this.shieldActive = false;
    this.clearTint();
    this.despawn();
  }
}
