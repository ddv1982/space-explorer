import { BLAST_DEPTH } from '@/utils/drawOrder';
import Phaser from 'phaser';
import { PARTICLE, PARTICLE_ATLAS, type ParticleFrame } from './particleTextureFactory';

/**
 * How each kind of hull dies. Every blast shares the same fire and smoke; the style colours its sparks,
 * embers and shockwave with the ship's identity accent and shapes the ring to its silhouette.
 */
export interface ExplosionStyle {
  /** Spark and ember tints, hottest last. */
  palette: readonly number[];
  ringTint: number;
  ringScaleX: number;
  ringScaleY: number;
  /** Heavy hulls shed debris and smoke longer. */
  heavy: boolean;
}

const STYLE = (
  palette: readonly number[],
  ringTint: number,
  ringScaleX = 1,
  ringScaleY = 1,
  heavy = false
): ExplosionStyle => ({ palette, ringTint, ringScaleX, ringScaleY, heavy });

const DEFAULT_STYLE = STYLE([0xff5d73, 0xff8c52, 0xffe0e5], 0xff6f82);

const ENEMY_STYLES: Record<string, ExplosionStyle> = {
  swarm: STYLE([0xffff5d, 0xffd73d, 0xffffff], 0xffff73, 1, 0.72),
  swarmling: STYLE([0xffff5d, 0xff5db1, 0xffffff], 0xffd0ec, 1, 0.72),
  diver: STYLE([0xff5df0, 0xff5d9e, 0xffffff], 0xff73df, 0.72, 1.2),
  splitter: STYLE([0xff7a4b, 0xff5d9e, 0xffffff], 0xff9a73, 0.72, 1.2),
  dodger: STYLE([0x4bf0ff, 0x63a4ff, 0xffffff], 0x63dfff, 1.3, 0.7),
  gunship: STYLE([0x63a4ff, 0x4bf0ff, 0xffffff], 0x63a4ff, 1.3, 0.7, true),
  bomber: STYLE([0xffb14b, 0xff6a3d, 0xfff0c4], 0xffa45d, 1.18, 1.18, true),
  sower: STYLE([0xb45dff, 0xff6a3d, 0xf0e0ff], 0xc08cff, 1.18, 1.18, true),
  lancer: STYLE([0xd8e9ff, 0x8bb9ff, 0xffffff], 0xc9e3ff, 0.58, 1.45, true),
  fighter: STYLE([0xff8a3a, 0xc8452f, 0xffe2c8], 0xff9a5a),
  rival: STYLE([0xff5d73, 0xffb0bc, 0xffffff], 0xff8a9a, 1.3, 1.3, true),
  magpie: STYLE([0x3dffd8, 0xf2f4f2, 0xffffff], 0x8affe8, 1.2, 0.8),
  tether: STYLE([0xff4f8a, 0xe9e2f2, 0xffffff], 0xff8ab0, 1.5, 0.6),
  sleeper: STYLE([0xff8a2a, 0x8e7f74, 0xfff0c8], 0xffb066, 1.15, 1.15, true),
  mirror: STYLE([0xc99bff, 0xf2f0ff, 0xffffff], 0xd8b8ff, 1.4, 0.8, true),
  courier: STYLE([0xffd76a, 0xfff0c4, 0xffffff], 0xffe08a),
};

/** Generic blasts (asteroids, bombs, the player) burn amber. */
export const NEUTRAL_EXPLOSION_STYLE = STYLE([0xffb861, 0xffdfad, 0xffffff], 0xffb066, 1, 1, true);

export function getEnemyExplosionStyle(enemyType: string): ExplosionStyle {
  return ENEMY_STYLES[enemyType] ?? DEFAULT_STYLE;
}

type FlashEase = 'linear' | 'cubicOut' | 'quadOut' | 'cubicIn' | 'quadIn';

export interface FlashSpawnSpec {
  x: number;
  y: number;
  frame: ParticleFrame;
  tint: number;
  depth: number;
  /** Radians. */
  rotation?: number;
  fromScaleX: number;
  toScaleX: number;
  fromScaleY?: number;
  toScaleY?: number;
  fromAlpha?: number;
  toAlpha?: number;
  durationMs: number;
  ease?: FlashEase;
}

interface PooledFlashSlot {
  image: Phaser.GameObjects.Image;
  active: boolean;
  elapsedMs: number;
  durationMs: number;
  fromScaleX: number;
  toScaleX: number;
  fromScaleY: number;
  toScaleY: number;
  fromAlpha: number;
  toAlpha: number;
  ease: FlashEase;
  startedAt: number;
}

const POOL_SIZE = 36;

function evaluateEase(ease: FlashEase, t: number): number {
  switch (ease) {
    case 'cubicOut': {
      const inv = 1 - t;
      return 1 - inv * inv * inv;
    }
    case 'quadOut':
      return t * (2 - t);
    case 'cubicIn':
      return t * t * t;
    case 'quadIn':
      return t * t;
    default:
      return t;
  }
}

/**
 * Pre-allocated additive flash / shockwave / ring pool backed by `PARTICLE_ATLAS`.
 * Replaces per-explosion and per-hit `scene.add.image` + `scene.tweens.add` + `destroy` churn,
 * keeps every additive flash in the same WebGL texture batch as particles, and pauses automatically
 * alongside gameplay delta.
 */
export class FlashPool {
  private readonly slots: PooledFlashSlot[] = [];
  private sequence = 0;

  constructor(scene: Phaser.Scene) {
    for (let i = 0; i < POOL_SIZE; i += 1) {
      const image = scene.add
        .image(0, 0, PARTICLE_ATLAS, 'glow')
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(BLAST_DEPTH)
        .setVisible(false)
        .setActive(false);
      this.slots.push({
        image,
        active: false,
        elapsedMs: 0,
        durationMs: 1,
        fromScaleX: 1,
        toScaleX: 1,
        fromScaleY: 1,
        toScaleY: 1,
        fromAlpha: 1,
        toAlpha: 0,
        ease: 'linear',
        startedAt: 0,
      });
    }
  }

  /** White-hot flash and lens flare, then an expanding shockwave ring shaped to the hull. */
  spawnBlast(x: number, y: number, intensity: number, style: ExplosionStyle, bloom: number): void {
    this.spawn({
      x,
      y,
      frame: PARTICLE.flare,
      tint: 0xffffff,
      depth: BLAST_DEPTH,
      fromScaleX: 0.21 * intensity,
      fromScaleY: 0.085 * intensity,
      toScaleY: 0.24 * intensity,
      toScaleX: 0.64 * intensity,
      durationMs: 115,
      ease: 'cubicOut',
    });

    this.spawn({
      x,
      y,
      frame: PARTICLE.glow,
      tint: 0xffb975,
      fromAlpha: 0.48,
      depth: BLAST_DEPTH,
      fromScaleX: (0.5 + 0.3 * bloom) * intensity,
      toScaleX: (1.8 + 0.85 * bloom) * intensity,
      durationMs: 260,
      ease: 'quadOut',
    });

    this.spawn({
      x,
      y,
      frame: PARTICLE.shock,
      tint: style.ringTint,
      fromAlpha: 0.8,
      depth: BLAST_DEPTH,
      fromScaleX: 0.05 * intensity * style.ringScaleX,
      toScaleX: 0.5 * intensity * style.ringScaleX,
      fromScaleY: 0.05 * intensity * style.ringScaleY,
      toScaleY: 0.5 * intensity * style.ringScaleY,
      durationMs: 380,
      ease: 'cubicOut',
    });
  }

  spawn(spec: FlashSpawnSpec): void {
    const slot = this.acquire();
    const fromScaleY = spec.fromScaleY ?? spec.fromScaleX;
    const toScaleY = spec.toScaleY ?? spec.toScaleX;
    const fromAlpha = spec.fromAlpha ?? 1;
    const toAlpha = spec.toAlpha ?? 0;

    slot.active = true;
    slot.elapsedMs = 0;
    slot.durationMs = Math.max(1, spec.durationMs);
    slot.fromScaleX = spec.fromScaleX;
    slot.toScaleX = spec.toScaleX;
    slot.fromScaleY = fromScaleY;
    slot.toScaleY = toScaleY;
    slot.fromAlpha = fromAlpha;
    slot.toAlpha = toAlpha;
    slot.ease = spec.ease ?? 'linear';
    slot.startedAt = ++this.sequence;

    slot.image
      .setFrame(spec.frame)
      .setPosition(spec.x, spec.y)
      .setDepth(spec.depth)
      .setTint(spec.tint)
      .setRotation(spec.rotation ?? 0)
      .setScale(spec.fromScaleX, fromScaleY)
      .setAlpha(fromAlpha)
      .setVisible(true)
      .setActive(true);
  }

  reframe(scaleX: number, scaleY: number) {
    for (const { active, image } of this.slots) {
      if (active) image.setPosition(image.x * scaleX, image.y * scaleY);
    }
  }

  update(delta: number): void {
    if (!Number.isFinite(delta) || delta <= 0) return;
    for (let i = 0; i < this.slots.length; i += 1) {
      const slot = this.slots[i]!;
      if (!slot.active) continue;
      slot.elapsedMs += delta;
      if (slot.elapsedMs >= slot.durationMs) {
        slot.active = false;
        slot.image.setVisible(false).setActive(false);
        continue;
      }
      const eased = evaluateEase(slot.ease, slot.elapsedMs / slot.durationMs);
      slot.image.setScale(
        slot.fromScaleX + (slot.toScaleX - slot.fromScaleX) * eased,
        slot.fromScaleY + (slot.toScaleY - slot.fromScaleY) * eased
      );
      slot.image.setAlpha(slot.fromAlpha + (slot.toAlpha - slot.fromAlpha) * eased);
    }
  }

  destroy(): void {
    for (const slot of this.slots) slot.image.destroy();
    this.slots.length = 0;
  }

  private acquire(): PooledFlashSlot {
    let oldest = this.slots[0]!;
    for (let i = 0; i < this.slots.length; i += 1) {
      const slot = this.slots[i]!;
      if (!slot.active) return slot;
      if (slot.startedAt < oldest.startedAt) oldest = slot;
    }
    return oldest;
  }
}
