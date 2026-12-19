import type Phaser from 'phaser';
import type { Surface } from '@/config/surfaces';
import { trails } from '@/config/trails';
import type { Frontier } from '@/systems/exploration/frontier';
import { PARTICLE, PARTICLE_ATLAS } from '@/systems/effects/particleTextureFactory';
import type { Light } from './light';
import { creature, animateWing, submerge } from './wildlife';

// Camera-space actors pass in front of both regional paintings. Allocate
// each little flock only on its first appearance and keep it for this visit.
export function skyTraffic(scene: Phaser.Scene, frontier: Frontier, world: Surface) {
  const aquatic = world.vehicle === 'Skimming';
  const pod = world.event === 'leviathan';
  const beat = trails[world.event].beat;
  const pools = new Map<string, Phaser.GameObjects.Image[]>();
  let shown: Phaser.GameObjects.Image[] | undefined;
  return (light: Light, hidden: boolean, travel: number) => {
    const { time: t, detail } = light;
    const { kind, strength, progress: p } = frontier;
    // Radio contacts stay on the radio. Keep the horizon open.
    const next = !hidden && t && (kind === 'flock' || kind === 'shower' || kind === 'signal') ? kind : undefined;
    let actors = next ? pools.get(next) : undefined;
    if (shown && actors !== shown) for (const sprite of shown) sprite.setVisible(false);
    shown = actors;
    if (!next) return;
    const flock = next === 'flock',
      meteor = next === 'shower';
    if (!actors) {
      const count = flock ? (pod ? 2 : 7) : meteor ? 12 : 1;
      actors = Array.from({ length: count }, () =>
        flock
          ? creature(scene, -2)
          : scene.add
              .image(0, 0, PARTICLE_ATLAS, meteor ? PARTICLE.flare : PARTICLE.glow)
              .setDepth(-2)
              .setBlendMode(1)
              .setTint(meteor ? 0xffbe88 : 0xffdb94)
      );
      pools.set(next, actors);
      shown = actors;
    }
    const { width: w, height: h } = scene.scale,
      scale = Math.min(w, h);
    const shift = 0.033 * Math.sin(travel * 0.001);
    for (let i = 0; i < actors.length; i++) {
      const actor = actors[i];
      if (!detail && i > 3) {
        actor.setVisible(false);
        continue;
      }
      const k = (i * 0.618) % 1;
      let x,
        y,
        size,
        angle = 0,
        ratio: number,
        a = strength;
      if (flock) {
        x = p * 1.3 - 0.16 + 0.26 * (k - 0.5);
        y = 0.27 + 0.08 * k + 0.05 * Math.sin(t * 0.85 + i);
        size = pod ? (i ? 0.21 : 0.12) : i ? 0.03 + 0.04 * k : 0.09;
        ratio = 0.625;
        animateWing(actor, t * beat * (0.9 + 0.22 * k) + i);
      } else if (meteor) {
        const u = (p * 2.7 + k) % 1;
        x = 0.18 + k - 0.45 * u;
        y = u * 0.48;
        size = 0.18;
        ratio = 0.024;
        angle = (-Math.atan2(0.48 * h, 0.45 * w) * 180) / Math.PI;
        a *= Math.sin(u * Math.PI) ** 2;
      } else {
        x = 0.63;
        y = 0.47 + 0.02 * Math.sin(i * 17);
        size = 0.038;
        ratio = 0.45;
        a *= 0.3 + 0.65 * Math.sin(t * 2) ** 4;
      }
      actor
        .setVisible(true)
        .setAngle(angle)
        .setAlpha(a * 0.8)
        .setPosition((x + shift) * w, y * h)
        .setDisplaySize(scale * size, scale * size * ratio);
      if (flock && aquatic) submerge(actor, light, 0.16 + 0.55 * k + 0.1 * Math.sin(t + i));
    }
  };
}
