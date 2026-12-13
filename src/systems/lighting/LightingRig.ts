import Phaser from 'phaser';
import type { LightingBudget } from './lightingBudget';

/** Slightly under full white so dynamic light has headroom to visibly brighten baked albedo. */
const LIT_AMBIENT = 0xa8adbd;
/** Light height as a fraction of radius: high enough to light upward-facing hull plates. */
const LIGHT_HEIGHT = 0.35;

interface PooledLight {
  light: Phaser.GameObjects.Light;
  /** Remaining life in ms for pulses; Infinity for followers. */
  remainingMs: number;
  durationMs: number;
  peakIntensity: number;
  follow: { target: FollowTarget; intensity: number; offsetY: number } | null;
  startedAt: number;
}

type FollowTarget = { x: number; y: number; visible?: boolean; strength?: number; radius?: number };

/** A requested follow light; `slot` is null while the light budget cannot afford it. */
interface FollowerRegistration {
  target: FollowTarget;
  color: number;
  radius: number;
  intensity: number;
  offsetY: number;
  slot: PooledLight | null;
}

type Lightable = Phaser.GameObjects.GameObject & {
  texture?: Phaser.Textures.Texture;
  setLighting?: (enable: boolean) => unknown;
};

/**
 * Scene-owned dynamic lighting for shipyard sprites. Any game object whose texture carries a normal map is
 * lit automatically; explosions pulse pooled lights and the player's engines carry a follow light.
 * Pulses fade on gameplay delta, so a paused game freezes them mid-fade.
 */
export class LightingRig {
  private readonly pool: PooledLight[] = [];
  private readonly followers: FollowerRegistration[] = [];
  private budget: LightingBudget;
  private sequence = 0;
  private destroyed = false;

  private readonly handleAddedToScene = (object: Phaser.GameObjects.GameObject): void => {
    this.applyLighting(object as Lightable);
  };

  constructor(
    private readonly scene: Phaser.Scene,
    budget: LightingBudget
  ) {
    this.budget = budget;
    scene.lights.enable();
    scene.lights.setAmbientColor(budget.normalMapLighting ? LIT_AMBIENT : 0xffffff);
    scene.events.on(Phaser.Scenes.Events.ADDED_TO_SCENE, this.handleAddedToScene);
    for (const child of scene.children.list) this.applyLighting(child as Lightable);
  }

  /** Short-lived light; reuses the oldest pulse when the pool is full. No-op with a zero budget. */
  pulse(x: number, y: number, color: number, radius: number, intensity: number, durationMs: number): void {
    const slot = this.acquire(false);
    if (!slot) return;
    slot.follow = null;
    slot.remainingMs = durationMs;
    slot.durationMs = durationMs;
    slot.peakIntensity = intensity;
    slot.light.setPosition(x, y);
    slot.light.setRadius(radius);
    slot.light.z = radius * LIGHT_HEIGHT;
    slot.light.setColor(color);
    slot.light.setIntensity(intensity);
    slot.light.setVisible?.(intensity > 0);
  }

  /**
   * Persistent light that tracks a target, `offsetY` px below it (hidden while the target is invisible).
   * Returns a release function.
   */
  follow(target: FollowTarget, color: number, radius: number, intensity: number, offsetY = 0): () => void {
    const registration: FollowerRegistration = { target, color, radius, intensity, offsetY, slot: null };
    this.followers.push(registration);
    this.attachFollower(registration);
    return () => {
      const index = this.followers.indexOf(registration);
      if (index >= 0) this.followers.splice(index, 1);
      if (registration.slot) this.release(registration.slot);
      registration.slot = null;
    };
  }

  update(delta: number): void {
    if (!Number.isFinite(delta) || delta <= 0) return;
    for (const slot of this.pool) {
      if (slot.follow) {
        const { target, intensity, offsetY } = slot.follow;
        const active = target.visible !== false && intensity > 0;
        if (target.radius && target.radius !== slot.light.radius) {
          slot.light.setRadius(target.radius);
          slot.light.z = target.radius * LIGHT_HEIGHT;
        }
        slot.light.setPosition(target.x, target.y + offsetY);
        slot.light.setIntensity(active ? intensity * (target.strength ?? 1) : 0);
        slot.light.setVisible?.(active);
        continue;
      }
      if (slot.remainingMs <= 0) continue;
      slot.remainingMs = Math.max(0, slot.remainingMs - delta);
      const life = slot.remainingMs / slot.durationMs;
      const intensity = slot.peakIntensity * life * life;
      slot.light.setIntensity(intensity);
      if (slot.remainingMs <= 0) slot.light.setVisible?.(false);
    }
  }

  setBudget(budget: LightingBudget): void {
    if (this.destroyed) return;
    this.budget = budget;
    while (this.pool.length > budget.lights) {
      // Shed pulses before follow lights; a shed follower waits for the budget to recover.
      let pulseIndex = this.pool.length - 1;
      while (pulseIndex >= 0 && this.pool[pulseIndex]!.follow) pulseIndex -= 1;
      const [slot] = this.pool.splice(pulseIndex >= 0 ? pulseIndex : this.pool.length - 1, 1);
      const owner = this.followers.find((registration) => registration.slot === slot);
      if (owner) owner.slot = null;
      this.scene.lights.removeLight(slot!.light);
    }
    for (const registration of this.followers) {
      if (!registration.slot) this.attachFollower(registration);
    }
    this.scene.lights.setAmbientColor(budget.normalMapLighting ? LIT_AMBIENT : 0xffffff);
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.scene.events.off(Phaser.Scenes.Events.ADDED_TO_SCENE, this.handleAddedToScene);
    for (const slot of this.pool) this.scene.lights.removeLight(slot.light);
    this.pool.length = 0;
    this.followers.length = 0;
  }

  private attachFollower(registration: FollowerRegistration): void {
    const slot = this.acquire(true);
    if (!slot) return;
    const { target, color, radius, intensity, offsetY } = registration;
    registration.slot = slot;
    slot.follow = { target, intensity, offsetY };
    slot.remainingMs = Number.POSITIVE_INFINITY;
    slot.light.setRadius(radius);
    slot.light.z = radius * LIGHT_HEIGHT;
    slot.light.setColor(color);
    const active = target.visible !== false && intensity > 0;
    slot.light.setPosition(target.x, target.y + offsetY);
    slot.light.setIntensity(active ? intensity * (target.strength ?? 1) : 0);
    slot.light.setVisible?.(active);
  }

  private applyLighting(object: Lightable): void {
    if (!this.budget.normalMapLighting || !object.setLighting) return;
    if ((object.texture?.dataSource.length ?? 0) === 0) return;
    object.setLighting(true);
  }

  /** Local additive halos use the same particle texture as the hot source. */
  get bloomStrength(): number {
    return this.budget.bloom === 'full' ? 1 : this.budget.bloom === 'soft' ? 0.55 : 0;
  }

  private acquire(persistent: boolean): PooledLight | null {
    if (this.destroyed || this.budget.lights <= 0) return null;
    const free = this.pool.find((slot) => !slot.follow && slot.remainingMs <= 0);
    if (free) return this.stamp(free);
    if (this.pool.length < this.budget.lights) {
      const light = this.scene.lights.addLight(0, 0, 100, 0xffffff, 0);
      const slot: PooledLight = {
        light,
        remainingMs: 0,
        durationMs: 1,
        peakIntensity: 0,
        follow: null,
        startedAt: 0,
      };
      this.pool.push(slot);
      return this.stamp(slot);
    }
    // Full: a pulse steals the oldest pulse; followers never steal and never get stolen.
    if (persistent) return null;
    const pulses = this.pool.filter((slot) => !slot.follow);
    if (pulses.length === 0) return null;
    return this.stamp(pulses.reduce((oldest, slot) => (slot.startedAt < oldest.startedAt ? slot : oldest)));
  }

  private stamp(slot: PooledLight): PooledLight {
    slot.startedAt = ++this.sequence;
    return slot;
  }

  private release(slot: PooledLight): void {
    slot.follow = null;
    slot.remainingMs = 0;
    slot.light.setIntensity(0);
    slot.light.setVisible?.(false);
  }
}
