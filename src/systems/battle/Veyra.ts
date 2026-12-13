import Phaser from 'phaser';
import { bankToFrame, PLAYER_SPRITE } from '@/config/shipyardSprites';
import type { EnemyBullet } from '@/entities/EnemyBullet';
import type { Boss } from '@/entities/enemies/Boss';
import type { EnemyBase } from '@/entities/enemies/EnemyBase';
import type { Sector } from '@/scenes/gameScene/gameplaySession';
import { prefersReducedMotion } from '@/utils/device';
import { withCanvasTexture } from '@/utils/generatedTexture';
import { stereoPan } from '@/utils/layout';
import { audioManager } from '../AudioManager';
import { createShipLabel } from '../effects/ephemeralOverlayTweens';
import { PARTICLE, PARTICLE_ATLAS } from '../effects/particleTextureFactory';
import { rescued } from '../narrative/consequences';
import { getPlayerState, updatePlayerState } from '../PlayerState';
import { near, clearShots } from './fields';
import { damage } from './terrain';

const ATTACK_MS = 1050;
const INTERCEPT_MS = 2200;
const CYAN = 0x37faff;
const FLASH_MS = 145;

interface MovingPoint {
  x: number;
  y: number;
  body: { halfWidth: number; halfHeight: number; velocity: { x: number; y: number } } | null;
}

/** Earliest close pass in the next 450 ms, relative to the pilot's current glide. */
export function incomingThreat<T extends MovingPoint & { active: boolean }>(pilot: MovingPoint, shots: readonly T[]) {
  let first: T | undefined;
  let soonest = 0.45;
  let nearest = Infinity;
  if (!pilot.body) return;
  for (const shot of shots) {
    if (!shot.active || !shot.body) continue;
    const dx = shot.x - pilot.x,
      dy = shot.y - pilot.y;
    if (dx * dx + dy * dy > 180 * 180) continue;
    const vx = shot.body.velocity.x - pilot.body.velocity.x,
      vy = shot.body.velocity.y - pilot.body.velocity.y;
    const closing = -(dx * vx + dy * vy);
    if (closing <= 0) continue;
    const seconds = closing / (vx * vx + vy * vy);
    if (seconds > soonest) continue;
    // Project the two Arcade bodies onto the axis perpendicular to relative travel.
    // If those intervals miss, a passing shot must not spend the guard charge.
    const halfWidth = pilot.body.halfWidth + shot.body.halfWidth;
    const halfHeight = pilot.body.halfHeight + shot.body.halfHeight;
    if (Math.abs(dx * vy - dy * vx) >= halfWidth * Math.abs(vy) + halfHeight * Math.abs(vx)) continue;
    const separation = (dx + seconds * vx) ** 2 + (dy + seconds * vy) ** 2;
    if (seconds === soonest && separation >= nearest) continue;
    nearest = separation;
    first = shot;
    soonest = seconds;
  }
  return first;
}

/** Continue the pilot's work on a fitting, favouring the battery on a fresh hull. */
export function assistOffset(boss: Pick<Boss, 'driveDamage' | 'batteryDamage'>) {
  if (boss.batteryDamage >= 1) return boss.driveDamage >= 1 ? 0 : -26;
  return boss.driveDamage < 1 && boss.driveDamage > boss.batteryDamage ? -26 : 26;
}

interface Trace {
  x: number;
  y: number;
  remaining: number;
  beam: Phaser.GameObjects.Image;
}

/** An earned boss escort. Only the exit animation runs outside the gameplay clock. */
export class Veyra {
  private readonly steady = prefersReducedMotion();
  private readonly hull: Phaser.GameObjects.Image;
  private readonly plume: Phaser.GameObjects.Image;
  private age = 0;
  private attack = 0;
  private engine: 'normal' | 'failing' | 'recovered' | 'gone' = 'normal';
  private remaining = 0;
  private cover = 0;
  private sparks = 0;
  private driftX = 0;
  private intercept = 0;
  private exhaust = 0;
  private readonly lance: Trace;
  private readonly guard: Trace;

  constructor(private readonly s: Sector) {
    const { scene, player } = s;
    // A soft edge stays smooth at oblique angles. Reuse the same two strips for the fight.
    const texture = withCanvasTexture(scene, 'veyra-ray', 32, 4, (ctx, w, h) => {
      const light = ctx.createLinearGradient(0, 0, w, 0);
      for (const [offset, color] of [
        [0, '#00fff500'],
        [0.32, '#00fff544'],
        [0.43, '#00fff5d0'],
        [0.5, '#efffff'],
      ] as const) {
        light.addColorStop(offset, color);
        light.addColorStop(1 - offset, color);
      }
      ctx.fillStyle = light;
      ctx.fillRect(0, 0, w, h);
    });
    const trace = () => ({
      x: 0,
      y: 0,
      remaining: 0,
      beam: scene.add
        .image(0, 0, texture)
        .setOrigin(0.5, 0)
        .setDepth(2.79)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setVisible(false),
    });
    this.lance = trace();
    this.guard = trace();
    this.hull = scene.add
      .image(player.x, player.y, PLAYER_SPRITE.key)
      .setDepth(2.8)
      .setScale(0.83)
      .setTint(0x74ffef)
      .setActive(false);
    this.plume = scene.add
      .image(0, 0, PARTICLE_ATLAS, PARTICLE.glow)
      .setDepth(2.79)
      .setOrigin(0.5, 0.2)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(CYAN);
    const state = getPlayerState(scene.registry);
    if (state.level === 14 && state.veyra) s.calls?.post('return', 6500, true);
    else if (state.level === 12 && state.veyra === 'rescued') this.engine = 'recovered';
    else if (state.level === 4 || state.level === 8) s.calls?.post('escort', 6500, true);
    audioManager.playSfx('veyraArrive');
    createShipLabel(scene, player.x, player.y, 'VEYRA • ON YOUR WING', '#85f9ff');
  }

  update(dt: number, boss: Boss, ships: EnemyBase[], shots: EnemyBullet[]) {
    if (this.engine === 'gone') return;
    if (this.s.campaign && this.s.levelManager.currentLevel === 12) {
      if (
        this.engine === 'normal' &&
        this.age >= 800 &&
        (boss.phase >= 2 || !boss.twin?.active || boss.twin.phase >= 2)
      ) {
        this.engine = 'failing';
        this.remaining = 8500;
        const { player, scene } = this.s;
        const distance = Math.min(170, scene.scale.width * 0.36);
        this.driftX = player.x + (player.x < scene.scale.width / 2 ? distance : -distance);
        this.s.calls?.post('drive', 8000, true);
        this.clearTraces();
        this.s.effectsManager.createSparkBurst(this.hull.x, this.hull.y);
        clearShots(shots, this.hull, 115);
        createShipLabel(this.s.scene, this.hull.x, this.hull.y, 'COVER VEYRA', '#ffdf9a');
      }
      if (this.engine === 'failing') {
        this.distress(dt, shots);
        return;
      }
    }
    this.fly(dt, boss.x);
    if (this.age < 700) return;
    if ((this.intercept -= dt) <= 0) {
      const threat = incomingThreat(this.s.player, shots);
      if (threat) {
        this.fire(this.guard, threat.x, threat.y);
        threat.kill();
        this.intercept = INTERCEPT_MS;
      }
    }
    if ((this.attack -= dt) <= 0 && this.strike(boss, ships)) this.attack = ATTACK_MS;
    this.drawTrace(this.lance, dt);
    this.drawTrace(this.guard, dt);
  }

  private strike(boss: Boss, ships: EnemyBase[]) {
    const { player, scene } = this.s;
    let closest: EnemyBase | undefined;
    let distance = Infinity;
    for (const enemy of ships) {
      if (
        !enemy.active ||
        enemy.order?.retreat ||
        enemy.y < 0 ||
        enemy.y > scene.scale.height ||
        enemy.x < 0 ||
        enemy.x > scene.scale.width
      )
        continue;
      const d = (enemy.x - player.x) ** 2 + (enemy.y - player.y) ** 2;
      if (d < distance) {
        distance = d;
        closest = enemy;
      }
    }
    if (closest) {
      this.fire(this.lance, closest.x, closest.y);
      damage(this.s, closest, 1);
      return true;
    }
    if (!boss.vulnerable) return false;
    const offset = assistOffset(boss) * boss.hullScale;
    const amount = Math.max(1, Math.round(boss.maxHp * 0.003));
    // The exposed core multiplies centred hits. Leave the finishing shot to the pilot.
    if (boss.hp <= amount * (offset === 0 ? 1.5 : 1)) return false;
    this.fire(this.lance, boss.x + offset, boss.y);
    boss.takeDamage(amount, boss.x + offset);
    return true;
  }

  private distress(dt: number, shots: EnemyBullet[]) {
    const { scene, player, effectsManager } = this.s;
    const ship = this.hull;
    const { width, height } = scene.scale;
    if (this.remaining > 7650) ship.x += (this.driftX - ship.x) * (1 - Math.exp(-dt / 190));
    ship
      .setVisible(true)
      .setTint(0xff9c66)
      .setPosition(Phaser.Math.Clamp(ship.x, 40, width - 40), Phaser.Math.Clamp(ship.y, 100, height - 65));
    this.plume.setVisible(false);
    this.remaining -= dt;
    if ((this.sparks -= dt) <= 0) {
      effectsManager.trailDamagedHull(ship.x, ship.y + 12);
      this.sparks = 220;
    }
    if (this.remaining <= 7650 && near(player, ship, Math.min(104, width * 0.24))) {
      this.cover += dt;
      clearShots(shots, ship, 75);
      ship.setTint(0x82ffda);
    }
    if (this.cover >= 1200) this.resolveEngine(true);
    else if (this.remaining <= 0) this.resolveEngine(false);
  }

  private resolveEngine(safe: boolean) {
    const { scene, calls } = this.s;
    const tow = !safe && rescued(getPlayerState(scene.registry).rescues ?? 0, 5);
    this.engine = safe ? 'recovered' : 'gone';
    updatePlayerState(scene.registry, { veyra: safe ? 'rescued' : tow ? 'towed' : 'withdrew' });
    calls?.post(safe ? 'saved' : tow ? 'repair' : 'retreat', 6800, true);
    createShipLabel(
      scene,
      this.hull.x,
      this.hull.y,
      safe ? 'DRIVE ONLINE' : tow ? 'TOW SECURED' : 'VEYRA WITHDREW',
      '#b4fff5'
    );
    this.hull.setVisible(safe).setTint(0x74ffef);
    this.plume.setVisible(safe);
  }

  private fire(trace: Trace, x: number, y: number) {
    trace.x = x;
    trace.y = y;
    trace.remaining = FLASH_MS;
    const { effectsManager, scene } = this.s;
    effectsManager.createGrazeSpark(x, y);
    effectsManager.pulseLight(x, y, CYAN, 105, 1.1, 140);
    audioManager.playSfx(trace === this.guard ? 'veyraIntercept' : 'helperShot', stereoPan(scene, this.hull.x));
  }

  private drawTrace(trace: Trace, dt: number) {
    const beam = trace.beam;
    if (trace.remaining <= 0) {
      beam.setVisible(false);
      return;
    }
    const alpha = trace.remaining / FLASH_MS;
    const { x, y, rotation } = this.hull;
    const startX = x + 12 * Math.sin(rotation),
      startY = y - 12 * Math.cos(rotation);
    const dx = trace.x - startX,
      dy = trace.y - startY;
    beam
      .setVisible(true)
      .setPosition(startX, startY)
      .setRotation(Math.atan2(-dx, dy))
      .setDisplaySize((trace === this.guard ? 23 : 16) * (0.5 + alpha * 0.5), Math.hypot(dx, dy))
      .setAlpha(alpha);
    trace.remaining -= dt;
  }

  private fly(dt: number, bossX: number) {
    const { player, scene, effectsManager } = this.s;
    const { width, height } = scene.scale;
    const ship = this.hull;
    const first = this.age === 0;
    this.age += dt;
    // Drift across the pilot's bow and lean into the boss's lane. At the edges, bias inward.
    const lead = Phaser.Math.Clamp((bossX - player.x) * 0.28, -70, 70);
    const sweep = this.steady ? 0 : Math.cos(this.age * 0.00076);
    const reach = Math.min(118, width * 0.22);
    const offset = this.steady ? 76 : lead + reach * sweep;
    const y = Phaser.Math.Clamp(player.y - 105 + 34 * Math.abs(sweep), 45, height - 45);
    // Keep a shoulder free when the pilot flies up to the top edge.
    const beside = player.y - y < 52;
    const slot = beside ? (player.x < width / 2 ? reach : -reach) : offset;
    const x = Phaser.Math.Clamp(player.x + slot, 36, width - 36);
    if (first) {
      ship.setVisible(true).setPosition(x, this.steady ? y : height + 30);
      this.plume.setVisible(true);
    }
    const follow = 1 - Math.exp(-dt / 155);
    const bank = this.steady ? 0 : Phaser.Math.Clamp((x - ship.x) / 76, -1, 1);
    ship.setPosition(ship.x + (x - ship.x) * follow, ship.y + (y - ship.y) * follow).setRotation(bank * 0.31);
    const frame = bankToFrame(bank, PLAYER_SPRITE.frames);
    if (Number(ship.frame.name) !== frame) ship.setFrame(String(frame), false, false);
    this.syncEngine(this.age < 650 || Math.abs(bank) > 0.55);
    if (!this.steady && (this.exhaust -= dt) <= 0) {
      effectsManager.createEngineExhaust(this.plume.x, this.plume.y, 0.65);
      this.exhaust = 55;
    }
  }

  private syncEngine(boost: boolean) {
    const { x, y, rotation, alpha } = this.hull;
    this.plume
      .setPosition(x - 16 * Math.sin(rotation), y + 16 * Math.cos(rotation))
      .setRotation(rotation)
      .setDisplaySize(12, boost && !this.steady ? 51 : 31)
      .setAlpha(alpha);
  }

  private clearTraces() {
    for (const trace of [this.lance, this.guard]) {
      trace.beam.setVisible(false);
      trace.remaining = 0;
    }
  }

  standDown() {
    this.clearTraces();
    this.hull.setVisible(false);
    this.plume.setVisible(false);
    this.age = 0;
  }

  depart() {
    // Clearing Gemini before the repair deadline also secures the area.
    if (this.engine === 'failing') this.resolveEngine(true);
    if (this.engine === 'gone') return;
    this.clearTraces();
    audioManager.playSfx('veyraDepart');
    let lastY = this.hull.y;
    this.s.scene.tweens.add({
      targets: this.hull,
      y: this.steady ? this.hull.y : -60,
      alpha: 0,
      duration: this.steady ? 250 : 780,
      ease: 'Quad.easeIn',
      onUpdate: () => {
        this.syncEngine(true);
        if (!this.steady && lastY - this.hull.y >= 16) {
          this.s.effectsManager.createEngineExhaust(this.plume.x, this.plume.y, 1);
          lastY = this.hull.y;
        }
      },
    });
  }
}
