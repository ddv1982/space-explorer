import { BLAST_DEPTH } from '@/utils/drawOrder';
import type { Boss } from '@/entities/enemies/Boss';
import Phaser from 'phaser';
import { getVisualQualityProfile } from '../config/visualQuality';
import { applyCameraColorPulse, clearCameraFilters, prepareCameraColorFilter } from '../utils/renderingCompat';
import { HullFragments } from './effects/hullFragments';
import { PARTICLE, generateEffectsParticleTextures, type ParticleFrame } from './effects/particleTextureFactory';
import { EngineFlame, type EngineFlameTarget } from './effects/engineFlame';
import {
  FlashPool,
  NEUTRAL_EXPLOSION_STYLE,
  getEnemyExplosionStyle,
  type ExplosionStyle,
  type FlashSpawnSpec,
} from './effects/flashPool';
import { OverlayPool, createFastKillPopup as createOverlayFastKillPopup } from './effects/ephemeralOverlayTweens';
import { createPooledEmitters, type EmitterBurstState, type EmitterName } from './effects/emitterSetup';
import {
  runtimePerformanceBudget,
  scaleRuntimeParticleQuantity,
  shouldRenderRuntimeSecondaryEffects,
} from './RuntimePerformanceBudget';
import { LightingRig, resolveLightingBudget } from './lighting/LightingRig';
import { prefersReducedMotion } from '../utils/device';

const GRAZE_PALETTE = [0x9fe9ff, 0xdffbff] as const;
const EXIT_PALETTE = [0x7de4ff, 0xe6fbff] as const;
const CHAIN_PALETTE = [0xff6a1e, 0xffa63c, 0xffe6b0] as const;
const ARMOUR_PALETTE = [0xb9c4d2, 0xffd27a, 0xffffff] as const;
const HIT_SPLASH_PALETTE = [0xffffff, 0xffcc44, 0xff8800] as const;
const BLAST_COALESCE_MS = 36;
const BLAST_COALESCE_DIST_SQ = 44 * 44;
const RECENT_BLAST_SLOTS = 6;

/** Coalesce flashes and smoke from adjacent explosions without allocating on repeated hits. */
class BlastHistory {
  private readonly slots = Array.from({ length: RECENT_BLAST_SLOTS }, () => ({ x: 0, y: 0, time: -Infinity }));
  private cursor = 0;

  record(x: number, y: number, now: number): boolean {
    let clustered = false;
    for (const blast of this.slots) {
      if (now - blast.time > BLAST_COALESCE_MS) continue;
      const dx = x - blast.x;
      const dy = y - blast.y;
      if (dx * dx + dy * dy <= BLAST_COALESCE_DIST_SQ) {
        clustered = true;
        break;
      }
    }
    const slot = this.slots[this.cursor]!;
    slot.x = x;
    slot.y = y;
    slot.time = now;
    this.cursor = (this.cursor + 1) % this.slots.length;
    return clustered;
  }
}
/** What the light needs to know about the ability that fired it. */
export interface SignatureCue {
  /** Radius the ability clears, in game units. */
  reach?: number;
  /** Where a dash began. */
  from?: { x: number; y: number };
}

/** Half the drawn width of the `shock` frame at scale 1. */
const SHOCK_RADIUS = 88;

export class EffectsManager {
  private colorMatrix: Phaser.Filters.ColorMatrix | null = null;
  private emitters: Partial<Record<EmitterName, Phaser.GameObjects.Particles.ParticleEmitter>> = {};
  private readonly burstState: EmitterBurstState = {
    intensity: 1,
    palette: NEUTRAL_EXPLOSION_STYLE.palette,
    exhaustIntensity: 1,
    trailAngle: 90,
  };
  readonly shockwave = { x: 0, y: 0, age: 1, size: 0 };
  /** The one signature this hull carries. The sector builds it, because its shader ships with the set pieces. */
  signature?: { fire(cue?: SignatureCue): void; update(delta: number): void; destroy(): void };
  private fragments?: HullFragments;
  private flashPool: FlashPool | null = null;
  private colorPulse?: Phaser.Time.TimerEvent;
  private lighting: LightingRig | null = null;
  private overlayPool: OverlayPool | null = null;
  private engine?: EngineFlame;
  private readonly unsubscribeLightingBudget: () => void;
  private readonly blasts = new BlastHistory();

  private getParticleQuantity(quantity: number): number {
    return scaleRuntimeParticleQuantity(quantity * getVisualQualityProfile().particleQuantityScale);
  }

  constructor(private readonly scene: Phaser.Scene) {
    this.clearCameraFX();
    this.colorMatrix = prepareCameraColorFilter(scene.cameras.main, this.colorMatrix);
    generateEffectsParticleTextures(scene);
    this.emitters = createPooledEmitters(scene, this.burstState);
    this.flashPool = new FlashPool(scene);
    this.overlayPool = new OverlayPool(scene);
    if (!prefersReducedMotion() && getVisualQualityProfile().tier !== 'low') this.fragments = new HullFragments(scene);
    this.lighting = new LightingRig(scene, this.resolveLightingBudget());
    this.unsubscribeLightingBudget = runtimePerformanceBudget.subscribe(() =>
      this.lighting?.setBudget(this.resolveLightingBudget())
    );
  }

  /** Reflected planetary light rolls over the normal maps as the limb moves past the fleet. */
  followSun(target: { x: number; y: number; strength: number; radius: number; colour: number }) {
    this.lighting?.follow(target, target.colour, target.radius, 0.79);
  }

  followStation(target: { x: number; y: number; visible: boolean }) {
    this.lighting?.follow(target, 0x57baff, 275, 0.68);
  }

  /** Advances dynamic light pulses and pooled flashes on gameplay time; not called while paused. */
  updateLighting(delta: number): void {
    this.lighting?.update(delta);
    if (this.shockwave.age < 1) this.shockwave.age += delta / 380;
    this.flashPool?.update(delta);
    this.signature?.update(delta);
    this.overlayPool?.update(delta);
    this.fragments?.update(delta, this.secondaryBlast, this.crash, this.burn);
  }

  /** Low quality, reduced motion and a struggling machine end a capital ship in its blast alone. */
  get dropsWreckage() {
    return !!this.fragments && shouldRenderRuntimeSecondaryEffects();
  }

  /** Wreckage reaches the ground. */
  onCrash?: (x: number, y: number, size: number) => void;
  private readonly crash = (x: number, y: number, size: number) => {
    this.createExplosion(x, y, 2.2, 0.8);
    this.flare(x, y, size * 0.34, 620);
    this.onCrash?.(x, y, size);
  };
  /** Fire that walks along a dying capital ship. */
  private readonly burn = (x: number, y: number, size: number) => {
    if (!shouldRenderRuntimeSecondaryEffects()) return;
    this.burstState.intensity = 0.5 + size * 0.16;
    this.burstState.palette = NEUTRAL_EXPLOSION_STYLE.palette;
    this.burst('fire', 5, x, y);
    this.burst('spark', 6, x, y);
    this.burst('smoke', 2, x, y);
    this.flare(x, y, size * 0.13, 260);
    this.pulseLight(x, y, 0xff963a, 70 * size, 1.5, 260);
  };
  private flare(x: number, y: number, scale: number, durationMs: number) {
    this.flashPool?.spawn({
      x,
      y,
      frame: PARTICLE.glow,
      tint: 0xff9a45,
      depth: 7,
      fromScaleX: scale,
      toScaleX: scale * 1.7,
      fromAlpha: 0.95,
      toAlpha: 0,
      durationMs,
      ease: 'cubicOut',
    });
  }
  shedHull(boss: Boss, part: number): void {
    if (shouldRenderRuntimeSecondaryEffects()) this.fragments?.shed(boss, part);
  }
  /** Ground below the fight catches the same flashes as the hulls. */
  onLight?: (x: number, y: number, colour: number, radius: number, strength: number) => void;

  /** A short dynamic light flash (no particles); respects the tier's light budget. */
  pulseLight(x: number, y: number, color: number, radius: number, intensity: number, durationMs: number): void {
    this.lighting?.pulse(x, y, color, radius, intensity, durationMs);
    this.onLight?.(x, y, color, radius * 1.6, intensity);
  }

  /** One player hull lives for the entire sector, including respawns. */
  attachEngine(target: EngineFlameTarget): void {
    this.engine = new EngineFlame(this.scene, target, () => this.lighting?.bloomStrength ?? 0);
    this.lighting?.follow(target, target.engineTint ?? 0x47c7ff, 74, 0.55, 24);
  }

  private resolveLightingBudget() {
    return resolveLightingBudget(getVisualQualityProfile(), {
      pressureLevel: runtimePerformanceBudget.pressure,
      reducedMotion: prefersReducedMotion(),
    });
  }

  destroy(): void {
    this.colorPulse?.remove();
    this.colorPulse = undefined;
    this.unsubscribeLightingBudget();
    this.engine?.destroy();
    this.engine = undefined;
    this.lighting?.destroy();
    this.lighting = null;
    this.signature?.destroy();
    this.signature = undefined;
    this.fragments?.destroy();
    this.fragments = undefined;
    this.flashPool?.destroy();
    this.flashPool = null;
    this.overlayPool?.destroy();
    this.overlayPool = null;
    for (const emitter of Object.values(this.emitters)) emitter?.destroy();
    this.emitters = {};
    this.clearCameraFX();
    this.colorMatrix = null;
  }

  pulseCameraColor(
    pulse: { brightness?: number; contrast?: number; saturation?: number },
    durationMs: number = 180
  ): void {
    const camera = this.scene?.cameras?.main;
    if (!camera) {
      return;
    }

    this.colorPulse?.remove();
    this.colorMatrix = applyCameraColorPulse(camera, this.colorMatrix, pulse);
    this.colorPulse = this.scene.time.delayedCall(durationMs, () => {
      this.colorMatrix?.setActive(false);
      this.colorPulse = undefined;
    });
  }

  /** Bursts a pooled emitter without mutating its config; quantity is scaled by quality tier and pressure. */
  private burst(name: EmitterName, quantity: number, x: number, y: number): void {
    const emitter = this.emitters[name];
    if (!emitter) return;
    const count = this.getParticleQuantity(quantity);
    if (count > 0) emitter.explode(count, x, y);
  }

  private clearCameraFX(): void {
    const camera = this.scene?.cameras?.main;
    if (!camera) {
      return;
    }

    clearCameraFilters(camera);
  }

  createExplosion(x: number, y: number, intensity: number = 1, particleBudgetScale: number = 1): void {
    this.detonate(x, y, intensity, NEUTRAL_EXPLOSION_STYLE, Phaser.Math.Clamp(particleBudgetScale, 0.1, 1));
  }

  splitHull(boss: Boss) {
    if (shouldRenderRuntimeSecondaryEffects()) this.fragments?.splitHull(boss);
  }

  createEnemyExplosion(x: number, y: number, enemyType: string, intensity: number = 1): void {
    // The boss-death event already fired the multistage blast, regardless of the killing shot.
    if (enemyType === 'boss') return;
    const style = getEnemyExplosionStyle(enemyType);
    this.detonate(x, y, intensity, style, 1);
    if (enemyType === 'splitter' && shouldRenderRuntimeSecondaryEffects()) this.fragments?.scatter(x, y, 2, 1, true);
  }

  private readonly secondaryBlast = (x: number, y: number) => {
    if (!shouldRenderRuntimeSecondaryEffects()) return;
    this.burstState.intensity = 0.48;
    this.burstState.palette = NEUTRAL_EXPLOSION_STYLE.palette;
    this.burst('fire', 4, x, y);
    this.burst('spark', 5, x, y);
    this.pulseLight(x, y, 0xff963a, 86, 0.88, 170);
  };

  /**
   * A brief flare sits over a warm fireball cooling to red. The burst includes sparks and
   * embers in the hull's accent, a shockwave ring, lingering smoke and (for heavy hulls) debris, plus a
   * dynamic light pulse that shades nearby lit sprites.
   */
  private detonate(x: number, y: number, intensity: number, style: ExplosionStyle, budget: number): void {
    if (!this.emitters.fire) return;
    const clustered = this.blasts.record(x, y, this.scene.time.now);
    const puffScale = clustered ? 0.45 : 1;
    const scaled = (count: number) => Math.max(1, Math.round(count * intensity * budget));

    this.burstState.intensity = intensity;
    this.burstState.palette = style.palette;

    this.burst('fire', Math.max(1, Math.round(scaled(8) * puffScale)), x, y);
    this.burst('spark', scaled(12), x, y);
    this.burst('ember', scaled(7), x, y);
    const secondary = shouldRenderRuntimeSecondaryEffects();
    if (secondary) {
      this.burst('smoke', Math.max(1, Math.round(scaled(style.heavy ? 7 : 4) * puffScale)), x, y);
      if (!clustered) this.flashPool?.spawnBlast(x, y, intensity, style, this.lighting?.bloomStrength ?? 0);
    }
    if (style.heavy && intensity >= 0.9) {
      if (!clustered && this.fragments && secondary) {
        if (intensity >= 2 || (this.shockwave.age >= 1 && !prefersReducedMotion())) {
          this.shockwave.x = x;
          this.shockwave.y = y;
          this.shockwave.size = 42 * intensity;
          this.shockwave.age = 0;
        }
        const count = intensity >= 3 ? 12 : intensity >= 2 ? 6 : 3;
        this.fragments.scatter(x, y, count, Math.min(1.45, intensity * 0.67), false);
      } else this.burst('debris', scaled(5), x, y);
    }
    this.pulseLight(x, y, style.ringTint, 160 * intensity, 1.2 * intensity, 460);
  }

  createSparkBurst(x: number, y: number): void {
    this.burstState.intensity = 0.7;
    this.burstState.palette = NEUTRAL_EXPLOSION_STYLE.palette;
    this.burst('spark', 8, x, y);
  }

  createShieldImpact(x: number, y: number): void {
    const reducedMotion = prefersReducedMotion();
    this.pulseLight(x, y, 0x42caff, 110, 0.97, 220);
    if (!reducedMotion)
      this.flashPool?.spawn({
        x,
        y,
        frame: PARTICLE.shield,
        tint: 0x93f6ff,
        depth: 7,
        fromScaleX: 0.45,
        toScaleX: 0.82,
        fromAlpha: 1,
        durationMs: 315,
        ease: 'quadOut',
      });
    this.flashPool?.spawn({
      x,
      y,
      frame: PARTICLE.ring,
      tint: 0x44aaff,
      depth: 7,
      fromScaleX: reducedMotion ? 0.25 : 0.11,
      toScaleX: reducedMotion ? 0.25 : 0.27,
      fromAlpha: 0.8,
      toAlpha: 0,
      durationMs: 180,
      ease: 'cubicOut',
    });
  }

  createGrazeSpark(x: number, y: number): void {
    this.burstState.intensity = 0.6;
    this.burstState.palette = GRAZE_PALETTE;
    this.burst('spark', 3, x, y);
  }

  /** Cyan Surge Pulse: soft flash pop plus a wide expanding neon ring. */
  createSurgePulse(x: number, y: number): void {
    this.flashPool?.spawn({
      x,
      y,
      frame: PARTICLE.glow,
      tint: 0xd6f6ff,
      depth: 7,
      fromScaleX: 0.13,
      toScaleX: 0.5,
      durationMs: 180,
      ease: 'cubicOut',
    });
    this.flashPool?.spawn({
      x,
      y,
      frame: PARTICLE.ring,
      tint: 0x9be8ff,
      depth: 7,
      fromScaleX: 0.1,
      toScaleX: 0.85,
      durationMs: 380,
      ease: 'cubicOut',
    });
  }

  createSignature(x: number, y: number, tint: number, cue: SignatureCue): void {
    this.signature?.fire(cue);
    if (!prefersReducedMotion()) this.pulseLight(x, y, tint, 420, 1.3, 620);
  }

  private flash(spec: Omit<FlashSpawnSpec, 'depth' | 'frame'> & { depth?: number; frame?: ParticleFrame }): void {
    this.flashPool?.spawn({ frame: PARTICLE.flare, depth: BLAST_DEPTH, ...spec });
  }

  /** A piercing shot leaves the far side of the hull it went through as a thin needle of light. */
  createExitFlash(x: number, y: number, heading: number): void {
    const reach = 26;
    this.flash({
      x: x + Math.sin(heading) * reach,
      y: y - Math.cos(heading) * reach,
      tint: 0xaeeeff,
      rotation: heading,
      fromScaleX: 0.07,
      fromScaleY: 0.3,
      toScaleX: 0.02,
      toScaleY: 0.95,
      durationMs: 170,
      ease: 'cubicOut',
    });
    if (!shouldRenderRuntimeSecondaryEffects()) return;
    this.burstState.intensity = 0.5;
    this.burstState.palette = EXIT_PALETTE;
    this.burst('spark', 3, x, y);
  }

  /** The blast an explosive kill sets off, drawn to the radius it really reaches. */
  createChainBlast(x: number, y: number, radius: number): void {
    const scale = radius / SHOCK_RADIUS;
    this.burstState.intensity = 0.8;
    this.burstState.palette = CHAIN_PALETTE;
    this.burst('fire', 6, x, y);
    this.burst('spark', 10, x, y);
    this.flash({
      x,
      y,
      frame: PARTICLE.shock,
      tint: 0xff8a2a,
      fromScaleX: scale * 0.2,
      toScaleX: scale,
      fromAlpha: prefersReducedMotion() ? 0.4 : 0.95,
      durationMs: 340,
      ease: 'cubicOut',
    });
    this.pulseLight(x, y, 0xff7a24, radius * 1.7, 1.25, 320);
  }

  /** Heat leaves through the fins on both sides of the hull with every volley. */
  createHeatVent(x: number, y: number, heat: number): void {
    if (heat <= 0.05 || !shouldRenderRuntimeSecondaryEffects()) return;
    for (const side of [-1, 1])
      this.flash({
        x: x + side * 14,
        y: y + 9,
        frame: PARTICLE.glow,
        tint: 0xff5a1e,
        depth: 4.9,
        fromScaleX: 0.24 * heat,
        fromScaleY: 0.4 * heat,
        toScaleX: 0.4 * heat,
        toScaleY: 0.85 * heat,
        fromAlpha: 0.7 * heat,
        durationMs: 190,
      });
  }

  /** Every fifth volley empties the coils. */
  createChargedMuzzle(x: number, y: number): void {
    const calm = prefersReducedMotion();
    this.flash({
      x,
      y,
      frame: PARTICLE.ring,
      tint: 0xffc23c,
      fromScaleX: calm ? 0.24 : 0.08,
      toScaleX: calm ? 0.24 : 0.6,
      fromScaleY: calm ? 0.12 : 0.04,
      toScaleY: calm ? 0.12 : 0.26,
      durationMs: 280,
      ease: 'cubicOut',
    });
    this.flash({
      x,
      y: y - 6,
      tint: 0xffe39a,
      fromScaleX: 0.5,
      fromScaleY: 0.4,
      toScaleX: 0.16,
      toScaleY: 0.9,
      fromAlpha: calm ? 0.4 : 1,
      durationMs: 130,
    });
    this.pulseLight(x, y, 0xffc23c, 120, 1, 150);
  }

  createChargedImpact(x: number, y: number): void {
    this.flash({
      x,
      y,
      frame: PARTICLE.shock,
      tint: 0xffc23c,
      fromScaleX: 0.06,
      toScaleX: 0.3,
      durationMs: 220,
      ease: 'cubicOut',
    });
  }

  /** The generator draws a new shield in around the hull. */
  createShieldReturn(x: number, y: number): void {
    const calm = prefersReducedMotion();
    for (let i = 0; i < 3; i++)
      this.flash({
        x,
        y,
        frame: PARTICLE.ring,
        tint: 0x4fc4ff,
        depth: 4.9,
        fromScaleX: calm ? 0.42 : 1 + i * 0.4,
        toScaleX: 0.4,
        fromAlpha: calm ? 0.5 : 0.12,
        toAlpha: calm ? 0 : 0.85,
        durationMs: 360 + i * 110,
        ease: 'cubicOut',
      });
    this.createShieldImpact(x, y);
  }

  /** Three facets flare as they turn a hit around. */
  createReflection(x: number, y: number): void {
    for (const lane of [-1, 0, 1])
      this.flash({
        x: x + lane * 17,
        y: y - 20 + Math.abs(lane) * 6,
        tint: lane ? 0xc7a8ff : 0xffffff,
        rotation: lane * 0.55,
        fromScaleX: 0.5,
        fromScaleY: 0.16,
        toScaleX: 0.2,
        toScaleY: 0.05,
        fromAlpha: prefersReducedMotion() ? 0.4 : 1,
        durationMs: 260,
        ease: 'quadIn',
      });
    this.pulseLight(x, y - 16, 0xcbb4ff, 170, 1.2, 240);
  }

  /** Plates take a hit: steel flies off and the hull stays whole. */
  createArmourChip(x: number, y: number): void {
    this.burst('debris', 5, x, y);
    this.burstState.intensity = 0.7;
    this.burstState.palette = ARMOUR_PALETTE;
    this.burst('spark', 9, x, y);
  }

  /** A drone burns one shot out of the sky. */
  createIntercept(from: { x: number; y: number }, to: { x: number; y: number }): void {
    const dx = to.x - from.x,
      dy = to.y - from.y;
    this.flash({
      x: from.x + dx / 2,
      y: from.y + dy / 2,
      tint: 0x86ffd8,
      rotation: Math.atan2(dy, dx),
      // The flare fades towards its tips, so it reaches a little past both ends.
      fromScaleX: (Math.hypot(dx, dy) * 1.5) / 96,
      toScaleX: (Math.hypot(dx, dy) * 1.5) / 96,
      fromScaleY: 0.22,
      toScaleY: 0.02,
      durationMs: 190,
    });
    this.flash({
      x: to.x,
      y: to.y,
      frame: PARTICLE.ring,
      tint: 0x86ffd8,
      fromScaleX: 0.05,
      toScaleX: 0.24,
      durationMs: 220,
      ease: 'cubicOut',
    });
    this.createGrazeSpark(to.x, to.y);
  }

  createRocketImpact(x: number, y: number): void {
    this.burstState.intensity = 0.6;
    this.burstState.palette = CHAIN_PALETTE;
    this.burst('fire', 4, x, y);
    this.flash({
      x,
      y,
      frame: PARTICLE.shock,
      tint: 0xffb45a,
      fromScaleX: 0.05,
      toScaleX: 0.26,
      durationMs: 240,
      ease: 'cubicOut',
    });
    this.pulseLight(x, y, 0xff9a3c, 90, 0.9, 180);
  }

  createMuzzleFlash(x: number, y: number): void {
    this.burst('muzzle', 1, x, y);
    if (this.lighting?.bloomStrength) this.pulseLight(x, y, 0x68dfff, 62, 0.64, 82);
  }

  createEngineExhaust(x: number, y: number, intensity: number): void {
    if (intensity > 1 && prefersReducedMotion()) intensity = 1;
    this.burstState.exhaustIntensity = intensity;
    this.burst('exhaust', Math.ceil(intensity * 2), x, y);
  }

  trailDamagedHull(x: number, y: number) {
    this.burstState.intensity = 0.36;
    this.burst('smoke', 1, x, y);
    this.burst('ember', 1, x, y);
  }

  reframeWarnings(scaleX: number, scaleY: number): void {
    this.overlayPool?.reframe(scaleX);
    this.flashPool?.reframe(scaleX, scaleY);
  }

  createSpawnWarning(x: number): void {
    this.overlayPool?.spawnWarning(x);
  }

  /** Wormhole warp-in telegraph: a violet streak collapses to a point of light. */
  createWormholeTelegraph(x: number, y: number): void {
    this.flashPool?.spawn({
      x,
      y,
      frame: PARTICLE.flare,
      tint: 0xb48cff,
      depth: 7,
      fromScaleX: 1.45,
      fromScaleY: 0.4,
      toScaleX: 0.25,
      toScaleY: 0.6,
      fromAlpha: 0.9,
      toAlpha: 0.25,
      durationMs: 600,
      ease: 'cubicIn',
    });
    this.flashPool?.spawn({
      x,
      y,
      frame: PARTICLE.glow,
      tint: 0xd9c8ff,
      depth: 7,
      fromScaleX: 0.05,
      toScaleX: 0.25,
      fromAlpha: 0,
      toAlpha: 0.85,
      durationMs: 600,
      ease: 'quadIn',
    });
  }

  createScorePopup(x: number, y: number, score: number): void {
    this.overlayPool?.spawnScore(x, y, score);
  }

  createFastKillPopup(x: number, y: number, bonus: number): void {
    createOverlayFastKillPopup(this.scene, x, y, bonus);
  }

  createBulletTrail(x: number, y: number, rotation: number): void {
    this.burstState.trailAngle = 90 + (rotation * 180) / Math.PI;
    this.emitters.trail?.explode(1, x, y);
  }

  createEnemyBulletTrail(x: number, y: number, rotation: number): void {
    this.burstState.trailAngle = 270 + (rotation * 180) / Math.PI;
    this.emitters.enemyTrail?.explode(1, x, y);
  }

  createHitSplash(x: number, y: number): void {
    if (this.lighting?.bloomStrength) this.pulseLight(x, y, 0xffcd86, 67, 0.85, 110);
    this.burstState.intensity = 0.6;
    this.burstState.palette = HIT_SPLASH_PALETTE;
    this.burst('spark', 6, x, y);
    this.flashPool?.spawn({
      x,
      y,
      frame: PARTICLE.flare,
      tint: 0xffe2b0,
      depth: BLAST_DEPTH,
      fromScaleX: 0.16,
      toScaleX: 0.3,
      durationMs: 90,
      ease: 'linear',
    });
  }

  // One fixed pool sprite behind the hull. Its colour matches the collected cargo.
  createPickupGlow(x: number, y: number, tint: number): void {
    this.flashPool?.spawn({
      x,
      y,
      tint,
      frame: PARTICLE.glow,
      depth: 4.9,
      fromScaleX: 1.65,
      toScaleX: 1.65,
      fromScaleY: 0.9,
      toScaleY: 0.9,
      fromAlpha: prefersReducedMotion() ? 0.2 : 0.42,
      durationMs: 320,
    });
  }

  createAsteroidDebris(x: number, y: number): void {
    this.burst('debris', 10, x, y);
    this.burstState.intensity = 0.6;
    this.burst('smoke', 3, x, y);
  }
}
