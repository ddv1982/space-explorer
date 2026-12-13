import Phaser from 'phaser';
import type { ExplosionStyle } from './explosionStyles';
import { PARTICLE, PARTICLE_ATLAS, type ParticleFrame } from './particleTextureFactory';

type FlashEase = 'linear' | 'cubicOut' | 'quadOut' | 'cubicIn' | 'quadIn';

export interface FlashSpawnSpec {
  x: number;
  y: number;
  frame: ParticleFrame;
  tint: number;
  depth: number;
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
        .setDepth(8)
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
      depth: 8,
      fromScaleX: 0.3 * intensity,
      toScaleX: 0.9 * intensity,
      durationMs: 160,
      ease: 'cubicOut',
    });

    this.spawn({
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

    this.spawn({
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
      .setScale(spec.fromScaleX, fromScaleY)
      .setAlpha(fromAlpha)
      .setVisible(true)
      .setActive(true);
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
