import { BLAST_DEPTH } from '@/utils/drawOrder';
import Phaser from 'phaser';
import { getVisualQualityProfile } from '../../config/visualQuality';
import { BILLOW_FRAMES, BLAST_FRAMES, PARTICLE, PARTICLE_ATLAS, SHARD_FRAMES } from './particleTextureFactory';

type EmitterConfig = Phaser.Types.GameObjects.Particles.ParticleEmitterConfig;

interface ScaledParticle extends Phaser.GameObjects.Particles.Particle {
  __baseScale?: number;
}

export interface EmitterBurstState {
  intensity: number;
  palette: readonly number[];
  exhaustIntensity: number;
  trailAngle: number;
}

function burstScale(value: number): number {
  return value * getVisualQualityProfile().particleBurstScale;
}

function pickFromPalette(palette: readonly number[]): number {
  return palette[Math.floor(Math.random() * palette.length)] ?? 0xffffff;
}

/**
 * Pooled, non-emitting particle emitters sharing `PARTICLE_ATLAS`.
 * `maxAlive` caps extreme chain blasts so overlapping explosions stay crisp without spiking fill-rate.
 */
const EMITTERS = {
  // Smoke rolls away beneath the ships, so it never hides a target.
  smoke: { frame: BILLOW_FRAMES, depth: 2.97, reserve: 48, maxAlive: 48 },
  fire: { frame: BLAST_FRAMES, depth: BLAST_DEPTH, reserve: 84, maxAlive: 84 },
  ember: { frame: PARTICLE.glow, depth: BLAST_DEPTH, reserve: 84, maxAlive: 84 },
  spark: { frame: PARTICLE.spark, depth: BLAST_DEPTH, reserve: 96, maxAlive: 112 },
  debris: { frame: SHARD_FRAMES, depth: 3.35, reserve: 48, maxAlive: 48 },
  muzzle: { frame: PARTICLE.flare, depth: 6, reserve: 16, maxAlive: 16 },
  exhaust: { frame: PARTICLE.glow, depth: 3.9, reserve: 64, maxAlive: 64 },
  trail: { frame: PARTICLE.glow, depth: 3.9, reserve: 96, maxAlive: 96 },
  enemyTrail: { frame: PARTICLE.glow, depth: 3.9, reserve: 64, maxAlive: 64 },
} as const satisfies Record<string, { frame: string | string[]; depth: number; reserve: number; maxAlive: number }>;

export type EmitterName = keyof typeof EMITTERS;

// Fire bursts out and then stalls. Smoke keeps rolling after it.
const FIRE_SCALE = 0.17;
const FIRE_GROWTH = 1.75;
const SMOKE_SCALE = 0.2;
const SMOKE_GROWTH = 1.5;
const burstOut = (t: number) => 1 - (1 - t) ** 3;

function createEmitterConfigs(state: EmitterBurstState): Record<EmitterName, EmitterConfig> {
  return {
    fire: {
      speed: { onEmit: () => Phaser.Math.FloatBetween(24, 84 * state.intensity) },
      angle: { min: 0, max: 360 },
      scale: {
        onEmit: (particle) => {
          const base = burstScale(FIRE_SCALE * state.intensity);
          if (particle) (particle as ScaledParticle).__baseScale = base;
          return base;
        },
        onUpdate: (particle, _key, t) =>
          ((particle as ScaledParticle | undefined)?.__baseScale ?? FIRE_SCALE) * (1 + FIRE_GROWTH * burstOut(t)),
      },
      alpha: { start: 0.5, end: 0, ease: 'Quad.easeIn' },
      rotate: { min: 0, max: 360 },
      lifespan: { min: 260, max: 560 },
      blendMode: Phaser.BlendModes.ADD,
      // The flare supplies the white flash. Stacked fire starts warm even on a large kill.
      color: [0xff9a3c, 0xff7420, 0xec4c17, 0xa8260b, 0x4a1206],
      colorEase: 'Linear',
    },
    smoke: {
      speed: { onEmit: () => Phaser.Math.FloatBetween(8, 46 * state.intensity) },
      angle: { min: 0, max: 360 },
      scale: {
        onEmit: (particle) => {
          const base = burstScale(SMOKE_SCALE * state.intensity);
          if (particle) (particle as ScaledParticle).__baseScale = base;
          return base;
        },
        onUpdate: (particle, _key, t) =>
          ((particle as ScaledParticle | undefined)?.__baseScale ?? SMOKE_SCALE) * (1 + SMOKE_GROWTH * burstOut(t)),
      },
      alpha: { start: 0.62, end: 0, ease: 'Quad.easeIn' },
      // The light is painted in, so a puff may only lean a little.
      rotate: { min: -32, max: 32 },
      lifespan: { min: 620, max: 1250 },
      blendMode: Phaser.BlendModes.NORMAL,
      // Lit from within at first, then ash.
      color: [0xe08a5c, 0x9c7f86, 0x6d6878, 0x4d4b5c],
    },
    spark: {
      speed: { onEmit: () => Phaser.Math.FloatBetween(140, 420 * Math.max(0.7, state.intensity)) },
      angle: { min: 0, max: 360 },
      scaleX: { start: burstScale(0.8), end: 0.1 },
      scaleY: { start: burstScale(0.9), end: 0.3 },
      lifespan: { min: 160, max: 400 },
      blendMode: Phaser.BlendModes.ADD,
      tint: { onEmit: () => pickFromPalette(state.palette) },
    },
    ember: {
      speed: { min: 30, max: 150 },
      angle: { min: 0, max: 360 },
      scale: { start: burstScale(0.12), end: 0 },
      alpha: { start: 1, end: 0.2 },
      lifespan: { min: 450, max: 950 },
      blendMode: Phaser.BlendModes.ADD,
      tint: { onEmit: () => pickFromPalette(state.palette) },
    },
    debris: {
      speed: { min: 70, max: 260 },
      angle: { min: 0, max: 360 },
      scale: { min: burstScale(0.2), max: burstScale(0.46) },
      lifespan: { min: 420, max: 900 },
      alpha: { start: 1, end: 0 },
      blendMode: Phaser.BlendModes.NORMAL,
      rotate: { start: 0, end: 540 },
      tint: [0xffffff, 0xd8cfc0, 0xb9c0cc],
    },
    muzzle: {
      speed: { min: 0, max: 20 },
      scale: { start: burstScale(0.32), end: 0 },
      alpha: { start: 0.9, end: 0 },
      lifespan: { min: 60, max: 110 },
      blendMode: Phaser.BlendModes.ADD,
      tint: [0x9fe9ff, 0xdffbff],
    },
    exhaust: {
      speed: { onEmit: () => Phaser.Math.FloatBetween(40, 90 + state.exhaustIntensity * 60) },
      angle: { min: 84, max: 96 },
      scale: {
        onEmit: (particle) => {
          const base = burstScale(0.16 + state.exhaustIntensity * 0.05);
          if (particle) (particle as ScaledParticle).__baseScale = base;
          return base;
        },
        onUpdate: (particle, _key, t) => ((particle as ScaledParticle | undefined)?.__baseScale ?? 0.2) * (1 - t),
      },
      lifespan: { onEmit: () => Phaser.Math.FloatBetween(90, state.exhaustIntensity > 1 ? 360 : 220) },
      blendMode: Phaser.BlendModes.ADD,
      alpha: { start: 0.8, end: 0 },
      color: [0xffffff, 0x9fe9ff, 0x2f94ff, 0x0b2a66],
    },
    trail: {
      speed: { min: 14, max: 34 },
      angle: { onEmit: () => state.trailAngle + Phaser.Math.FloatBetween(-6, 6) },
      scale: { start: burstScale(0.14), end: 0 },
      lifespan: { min: 140, max: 260 },
      blendMode: Phaser.BlendModes.ADD,
      tint: [0x5bd8ff, 0xbff6ff],
      alpha: { start: 0.6, end: 0 },
    },
    enemyTrail: {
      speed: { min: 14, max: 34 },
      angle: { onEmit: () => state.trailAngle + Phaser.Math.FloatBetween(-6, 6) },
      scale: { start: burstScale(0.12), end: 0 },
      lifespan: { min: 100, max: 190 },
      blendMode: Phaser.BlendModes.ADD,
      tint: [0xff275a, 0xff8069],
      alpha: { start: 0.7, end: 0 },
    },
  };
}

export function createPooledEmitters(
  scene: Phaser.Scene,
  state: EmitterBurstState
): Partial<Record<EmitterName, Phaser.GameObjects.Particles.ParticleEmitter>> {
  const configs = createEmitterConfigs(state);
  const emitters: Partial<Record<EmitterName, Phaser.GameObjects.Particles.ParticleEmitter>> = {};

  for (const name of Object.keys(EMITTERS) as EmitterName[]) {
    const { frame, depth, reserve, maxAlive } = EMITTERS[name];
    const emitter = scene.add.particles(0, 0, PARTICLE_ATLAS, {
      ...configs[name],
      frame,
      maxAliveParticles: maxAlive,
      emitting: false,
    });
    emitter.setDepth(depth);
    emitter.reserve(reserve);
    if (name === 'fire' || name === 'ember') {
      // Start puffs along their outgoing paths. Co-located additive sprites clip to a white disc.
      emitter.onParticleEmit((particle: Phaser.GameObjects.Particles.Particle) => {
        particle.x += particle.velocityX * 0.075;
        particle.y += particle.velocityY * 0.075;
      });
    }
    if (name === 'spark') {
      // Sparks move in straight lines: orient each streak once at emission instead of calling atan2 every frame.
      emitter.onParticleEmit((particle: Phaser.GameObjects.Particles.Particle) => {
        particle.x += particle.velocityX * 0.016;
        particle.y += particle.velocityY * 0.016;
        particle.rotation = Math.atan2(particle.velocityY, particle.velocityX);
        particle.angle = Phaser.Math.RadToDeg(particle.rotation);
      });
    }
    emitters[name] = emitter;
  }

  return emitters;
}
