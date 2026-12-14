import { shaders } from '@/config/shaders';
import Phaser from 'phaser';
import type { VisualQualityProfile } from '../../config/visualQuality';

export interface LightingBudget {
  lights: number;
  normalMapLighting: boolean;
  bloom: 'off' | 'soft' | 'full';
}

export interface LightingEnvironment {
  touchDevice: boolean;
  /** RuntimePerformanceBudget pressure level (Auto only); 0 means no pressure. */
  pressureLevel: number;
  reducedMotion: boolean;
}

/** Auto's internal budget for touch devices: half the lights and soft bloom. */
const TOUCH_BUDGET: LightingBudget = { lights: 4, normalMapLighting: true, bloom: 'soft' };

/**
 * Lighting cost per tier. Low is the baked look. Auto starts phones on the touch budget and desktops
 * on the full profile, then sheds bloom first and lights second as frame pressure rises. Reduced
 * motion keeps lights but drops bloom.
 */
export function resolveLightingBudget(profile: VisualQualityProfile, environment: LightingEnvironment): LightingBudget {
  let budget: LightingBudget = {
    lights: profile.dynamicLights,
    normalMapLighting: profile.normalMapLighting,
    bloom: profile.bloom,
  };
  if (profile.tier === 'auto') {
    if (environment.touchDevice) budget = { ...TOUCH_BUDGET };
    if (environment.pressureLevel >= 1) budget.bloom = budget.bloom === 'full' ? 'soft' : 'off';
    if (environment.pressureLevel >= 2) {
      budget.bloom = 'off';
      budget.lights = Math.floor(budget.lights / 2);
    }
    if (environment.pressureLevel >= 3) budget.lights = 0;
  }
  if (environment.reducedMotion) budget.bloom = 'off';
  return budget;
}

/** Reuse Phaser's quad batch, light uniforms and texture bindings. No screen-sized render pass. */
export function installHullLighting(renderer: Phaser.Renderer.WebGL.WebGLRenderer): void {
  const quad = renderer.renderNodes.getNode('BatchHandlerQuad') as Phaser.Renderer.WebGL.RenderNodes.BatchHandlerQuad;
  const programs = quad.programManager;
  programs.removeAddition('NormalMap');
  programs.replaceAddition('ApplyLighting', {
    name: 'ApplyLighting',
    tags: ['LIGHTING'],
    disable: true,
    additions: {
      ...(renderer.standardDerivativesExtension
        ? {
            extensions: '#extension GL_OES_standard_derivatives : enable',
            fragmentDefine: '#define HULL_AA',
          }
        : {}),
      fragmentHeader: shaders.hullLighting,
      fragmentProcess: 'fragColor = shadeHull(fragColor, texCoord);',
    },
  });
}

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
  follow: FollowerRegistration | null;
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
    slot.light.setVisible(intensity > 0);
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
        this.syncFollower(slot.light, slot.follow);
        continue;
      }
      if (slot.remainingMs <= 0) continue;
      slot.remainingMs = Math.max(0, slot.remainingMs - delta);
      const life = slot.remainingMs / slot.durationMs;
      const intensity = slot.peakIntensity * life * life;
      slot.light.setIntensity(intensity);
      if (slot.remainingMs <= 0) slot.light.setVisible(false);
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
      if (slot.follow) slot.follow.slot = null;
      this.scene.lights.removeLight(slot.light);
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
    for (const slot of this.pool) {
      if (slot.follow) slot.follow.slot = null;
      this.scene.lights.removeLight(slot.light);
    }
    this.pool.length = 0;
    this.followers.length = 0;
  }

  private attachFollower(registration: FollowerRegistration): void {
    const slot = this.acquire(true);
    if (!slot) return;
    registration.slot = slot;
    slot.follow = registration;
    slot.remainingMs = Number.POSITIVE_INFINITY;
    slot.light.setColor(registration.color);
    slot.light.z = (registration.target.radius || registration.radius) * LIGHT_HEIGHT;
    this.syncFollower(slot.light, registration);
  }

  private syncFollower(light: Phaser.GameObjects.Light, { target, offsetY, intensity, radius }: FollowerRegistration) {
    const active = target.visible !== false && intensity > 0;
    const strength = active ? intensity * (target.strength ?? 1) : 0;
    const size = target.radius || radius;
    if (light.radius !== size) {
      light.setRadius(size);
      light.z = size * LIGHT_HEIGHT;
    }
    const y = target.y + offsetY;
    if (light.x !== target.x || light.y !== y) light.setPosition(target.x, y);
    if (light.intensity !== strength) light.setIntensity(strength);
    if (light.visible !== active) light.setVisible(active);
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
    let oldest: PooledLight | null = null;
    for (const slot of this.pool) {
      if (!slot.follow && (!oldest || slot.startedAt < oldest.startedAt)) oldest = slot;
    }
    return oldest ? this.stamp(oldest) : null;
  }

  private stamp(slot: PooledLight): PooledLight {
    slot.startedAt = ++this.sequence;
    return slot;
  }

  private release(slot: PooledLight): void {
    slot.follow = null;
    slot.remainingMs = 0;
    slot.light.setIntensity(0);
    slot.light.setVisible(false);
  }
}
