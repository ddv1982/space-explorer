import type { Boss } from '@/entities/enemies/Boss';
import { HullFragments } from './effects/hullFragments';
import Phaser from 'phaser';
import { getVisualQualityProfile } from '../config/visualQuality';
import { applyCameraColorPulse, clearCameraFilters, prepareCameraColorFilter } from '../utils/renderingCompat';
import { PARTICLE, generateEffectsParticleTextures } from './effects/particleTextureFactory';
import { EngineFlame, type EngineFlameTarget } from './effects/engineFlame';
import { FlashPool } from './effects/flashPool';
import { NEUTRAL_EXPLOSION_STYLE, getEnemyExplosionStyle, type ExplosionStyle } from './effects/explosionStyles';
import {
  createFastKillPopup as createOverlayFastKillPopup,
  createScorePopup as createOverlayScorePopup,
  createSpawnWarning as createOverlaySpawnWarning,
} from './effects/ephemeralOverlayTweens';
import { createPooledEmitters, type EmitterBurstState, type EmitterName } from './effects/emitterSetup';
import {
  runtimePerformanceBudget,
  scaleRuntimeParticleQuantity,
  shouldRenderRuntimeSecondaryEffects,
} from './RuntimePerformanceBudget';
import { LightingRig } from './lighting/LightingRig';
import { resolveLightingBudget } from './lighting/lightingBudget';
import { isTouchMobileDevice, prefersReducedMotion } from '../utils/device';

const GRAZE_PALETTE = [0x9fe9ff, 0xdffbff] as const;
const HIT_SPLASH_PALETTE = [0xffffff, 0xffcc44, 0xff8800] as const;
const BLAST_COALESCE_MS = 36;
const BLAST_COALESCE_DIST_SQ = 44 * 44;
const RECENT_BLAST_SLOTS = 6;

interface RecentBlast {
  x: number;
  y: number;
  time: number;
}

export class EffectsManager {
  private scene!: Phaser.Scene;
  private colorMatrix: Phaser.Filters.ColorMatrix | null = null;
  private emitters: Partial<Record<EmitterName, Phaser.GameObjects.Particles.ParticleEmitter>> = {};
  private readonly burstState: EmitterBurstState = {
    intensity: 1,
    palette: NEUTRAL_EXPLOSION_STYLE.palette,
    exhaustIntensity: 1,
    burstColor: 0xffee88,
    trailAngle: 90,
  };
  readonly shockwave = { x: 0, y: 0, age: 1, size: 0 };
  private fragments?: HullFragments;
  private flashPool: FlashPool | null = null;
  private colorPulseToken = 0;
  private lighting: LightingRig | null = null;
  private readonly scoreTextures = new Map<number, Phaser.Textures.Texture>();
  private engineFlames: EngineFlame[] = [];
  private unsubscribeLightingBudget: (() => void) | null = null;
  private readonly recentBlasts: RecentBlast[] = [];
  private recentBlastCursor = 0;

  private getParticleQuantity(quantity: number): number {
    return scaleRuntimeParticleQuantity(quantity * getVisualQualityProfile().particleQuantityScale);
  }

  setup(scene: Phaser.Scene): void {
    this.scene = scene;
    this.clearCameraFX();
    this.colorMatrix = prepareCameraColorFilter(scene.cameras.main, this.colorMatrix);
    this.generateParticleTextures();
    this.createParticleEmitters();
    this.flashPool = new FlashPool(scene);
    if (!prefersReducedMotion() && getVisualQualityProfile().tier === 'auto') this.fragments = new HullFragments(scene);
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
    this.lighting?.follow(target, 0x57baff, 350, 1.1);
  }

  /** Advances dynamic light pulses and pooled flashes on gameplay time; not called while paused. */
  updateLighting(delta: number): void {
    this.lighting?.update(delta);
    if (this.shockwave.age < 1) this.shockwave.age += delta / 380;
    this.flashPool?.update(delta);
    this.fragments?.update(delta, this.secondaryBlast);
  }

  /** A short dynamic light flash (no particles); respects the tier's light budget. */
  pulseLight(x: number, y: number, color: number, radius: number, intensity: number, durationMs: number): void {
    this.lighting?.pulse(x, y, color, radius, intensity, durationMs);
  }

  /**
   * Burning engines for a ship: a flickering twin flame plus a cyan light that shades its tail rather
   * than washing out the whole hull. Returns a release function.
   */
  attachEngine(target: EngineFlameTarget): () => void {
    const flame = new EngineFlame(this.scene, target, () => this.lighting?.bloomStrength ?? 0);
    this.engineFlames.push(flame);
    const releaseLight = this.lighting?.follow(target, 0x47c7ff, 74, 0.55, 24);
    return () => {
      releaseLight?.();
      const index = this.engineFlames.indexOf(flame);
      if (index >= 0) this.engineFlames.splice(index, 1)[0]!.destroy();
    };
  }

  private resolveLightingBudget() {
    return resolveLightingBudget(getVisualQualityProfile(), {
      touchDevice: isTouchMobileDevice(),
      pressureLevel: runtimePerformanceBudget.getSnapshot().pressureLevel,
      reducedMotion:
        typeof window !== 'undefined' && (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false),
    });
  }

  destroy(): void {
    this.colorPulseToken += 1;
    this.unsubscribeLightingBudget?.();
    this.unsubscribeLightingBudget = null;
    this.lighting?.destroy();
    this.lighting = null;
    this.fragments?.destroy();
    this.fragments = undefined;
    this.flashPool?.destroy();
    this.flashPool = null;
    for (const flame of this.engineFlames) flame.destroy();
    this.engineFlames = [];
    this.scoreTextures.clear();
    this.recentBlasts.length = 0;
    this.recentBlastCursor = 0;
    this.destroyEmitters();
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

    const pulseToken = ++this.colorPulseToken;
    this.colorMatrix = applyCameraColorPulse(camera, this.colorMatrix, pulse);

    this.scene.time.delayedCall(durationMs, () => {
      this.restoreCameraColorGradeAfterPulse(pulseToken);
    });
  }

  private restoreCameraColorGradeAfterPulse(pulseToken: number): void {
    if (pulseToken !== this.colorPulseToken || !this.colorMatrix) {
      return;
    }

    this.colorMatrix.setActive(false);
  }

  private generateParticleTextures(): void {
    generateEffectsParticleTextures(this.scene);
  }

  private createParticleEmitters(): void {
    this.destroyEmitters();
    this.emitters = createPooledEmitters(this.scene, this.burstState);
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

  private destroyEmitters(): void {
    for (const emitter of Object.values(this.emitters)) emitter?.destroy();
    this.emitters = {};
  }

  // ---------------------------------------------------------------------------
  // Public effect methods
  // ---------------------------------------------------------------------------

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
   * Layered blast: a white flash and flare, a billowing fireball cooling from white to red, sparks and
   * embers in the hull's accent, a shockwave ring, lingering smoke and (for heavy hulls) debris, plus a
   * dynamic light pulse that shades nearby lit sprites.
   */
  private detonate(x: number, y: number, intensity: number, style: ExplosionStyle, budget: number): void {
    if (!this.emitters.fire) return;
    const clustered = this.noteBlastCluster(x, y);
    const puffScale = clustered ? 0.45 : 1;
    const scaled = (count: number) => Math.max(1, Math.round(count * intensity * budget));

    this.burstState.intensity = intensity;
    this.burstState.palette = style.palette;

    this.burst('fire', Math.max(1, Math.round(scaled(12) * puffScale)), x, y);
    this.burst('spark', scaled(12), x, y);
    this.burst('ember', scaled(7), x, y);
    if (shouldRenderRuntimeSecondaryEffects()) {
      this.burst('smoke', Math.max(1, Math.round(scaled(style.heavy ? 7 : 4) * puffScale)), x, y);
      this.createExplosionShockwave(x, y, intensity, style);
    }
    if (style.heavy && intensity >= 0.9) {
      if (!clustered && this.fragments && shouldRenderRuntimeSecondaryEffects()) {
        if (intensity >= 2) {
          this.shockwave.x = x;
          this.shockwave.y = y;
          this.shockwave.size = 42 * intensity;
          this.shockwave.age = 0;
        }
        const count = intensity >= 3 ? 12 : intensity >= 2 ? 6 : 3;
        this.fragments.scatter(x, y, count, Math.min(1.45, intensity * 0.67), false);
      } else this.burst('debris', scaled(5), x, y);
    }
    this.lighting?.pulse(x, y, style.ringTint, 160 * intensity, 1.2 * intensity, 460);
  }

  /** Detects stacked simultaneous blasts in the same spot so fireball/smoke overdraw stays clean. */
  private noteBlastCluster(x: number, y: number): boolean {
    const now = this.scene.time.now;
    let clustered = false;
    for (let i = 0; i < this.recentBlasts.length; i += 1) {
      const blast = this.recentBlasts[i]!;
      if (now - blast.time > BLAST_COALESCE_MS) continue;
      const dx = x - blast.x;
      const dy = y - blast.y;
      if (dx * dx + dy * dy <= BLAST_COALESCE_DIST_SQ) {
        clustered = true;
        break;
      }
    }
    if (this.recentBlasts.length < RECENT_BLAST_SLOTS) {
      this.recentBlasts.push({ x, y, time: now });
    } else {
      const slot = this.recentBlasts[this.recentBlastCursor]!;
      slot.x = x;
      slot.y = y;
      slot.time = now;
      this.recentBlastCursor = (this.recentBlastCursor + 1) % RECENT_BLAST_SLOTS;
    }
    return clustered;
  }

  /** White-hot flash and lens flare, then an expanding shockwave ring shaped to the hull. */
  private createExplosionShockwave(x: number, y: number, intensity: number, style: ExplosionStyle): void {
    const pool = this.flashPool;
    if (!pool) return;

    pool.spawn({
      x,
      y,
      frame: PARTICLE.flare,
      tint: 0xffffff,
      depth: 8,
      fromScaleX: 0.3 * intensity,
      toScaleX: 0.9 * intensity,
      durationMs: 160,
      ease: 'cubicOut',
    });

    const bloom = this.lighting?.bloomStrength ?? 0;
    pool.spawn({
      x,
      y,
      frame: PARTICLE.glow,
      tint: 0xffd59a,
      depth: 8,
      fromScaleX: (0.5 + 0.3 * bloom) * intensity,
      toScaleX: (1.8 + 0.85 * bloom) * intensity,
      durationMs: 260,
      ease: 'quadOut',
    });

    pool.spawn({
      x,
      y,
      frame: PARTICLE.ring,
      tint: style.ringTint,
      depth: 8,
      fromScaleX: 0.08 * intensity * style.ringScaleX,
      toScaleX: 0.7 * intensity * style.ringScaleX,
      fromScaleY: 0.08 * intensity * style.ringScaleY,
      toScaleY: 0.7 * intensity * style.ringScaleY,
      durationMs: 380,
      ease: 'cubicOut',
    });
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

  createSpawnWarning(x: number): void {
    createOverlaySpawnWarning(this.scene, x);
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
    createOverlayScorePopup(this.scene, x, y, score, this.scoreTextures);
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
      depth: 8,
      fromScaleX: 0.16,
      toScaleX: 0.3,
      durationMs: 90,
      ease: 'linear',
    });
  }

  createPowerUpBurst(x: number, y: number, color: number = 0xffee88): void {
    this.burstState.burstColor = color;
    this.burst('burst', 14, x, y);
  }

  createAsteroidDebris(x: number, y: number): void {
    this.burst('debris', 10, x, y);
    this.burstState.intensity = 0.6;
    this.burst('smoke', 3, x, y);
  }
}
