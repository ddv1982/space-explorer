import type Phaser from 'phaser';
import type { SurveyTools } from '@/systems/exploration/surveyTools';
import { ease } from '@/systems/flight/passage';
import { offsetTo } from '@/systems/exploration/survey';
import type { Frontier } from '@/systems/exploration/frontier';
import { PARTICLE, PARTICLE_ATLAS } from '@/systems/effects/particleTextureFactory';
import type { Light } from './light';
import { creature, animateWing, submerge } from './wildlife';

// Camera-space actors pass in front of both regional paintings. Allocate
// each little flock only on its first appearance and keep it for this visit.
export function skyTraffic(scene: Phaser.Scene, frontier: Frontier, tools: SurveyTools) {
  const {
    rover,
    plan: { beat },
  } = tools.journey;
  const { world } = rover;
  const { moments } = frontier;
  const aquatic = world.vehicle === 'Skimming';
  const pod = world.event === 'leviathan';
  const pools = new Map<string, Phaser.GameObjects.Image[]>();
  let shown: Phaser.GameObjects.Image[] | undefined;
  return (
    light: Light,
    hidden: boolean,
    dt: number,
    left: number,
    base: number,
    z: number,
    reveal: number,
    rainbow: number
  ) => {
    const { time: t, detail } = light;
    const { kind, strength, progress: p } = frontier;
    // Radio contacts stay on the radio. Keep the horizon open.
    moments.step(dt, tools, light, rainbow, hidden || reveal < 14 || light.ice[1] > 0, kind);
    const { age, launch, anchor } = moments;
    const next =
      !hidden && t ? (kind === 'flock' || kind === 'shower' || kind === 'signal' ? kind : moments.kind) : undefined;
    let actors = next ? pools.get(next) : undefined;
    if (shown && actors !== shown) for (const sprite of shown) sprite.setVisible(false);
    shown = actors;
    if (!next) return;
    const flock = next === 'flock',
      prints = next === 'prints',
      shower = next === 'shower';
    if (!actors) {
      const count = flock ? (pod ? 2 : 7) : shower ? 12 : prints ? 10 : next === 'meteor' ? 5 : 1;
      actors = Array.from({ length: count }, () =>
        flock || next === 'visitor'
          ? creature(scene, flock ? -2 : 5).setFlipX(!flock)
          : scene.add
              .image(0, 0, PARTICLE_ATLAS, shower ? PARTICLE.flare : next === 'meteor' ? PARTICLE.spark : PARTICLE.glow)
              .setDepth(prints ? 3 : -2)
              .setBlendMode(1)
              .setTint(shower ? 0xffbe88 : prints || next === 'meteor' ? 0x9beaff : 0xffdb94)
      );
      pools.set(next, actors);
      shown = actors;
    }
    const { width: w, height: h } = scene.scale,
      scale = Math.min(w, h);
    const shift = 0.033 * Math.sin(rover.travel * 0.001);
    for (let i = 0; i < actors.length; i++) {
      const actor = actors[i];
      if (!detail && i > 3 && !prints) {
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
      if (next === 'visitor') {
        // Fold the wing at frame two. Hold contact in world space even if
        // the driver sets off in the opposite direction during lift-off.
        const glide = Math.max(0, 1.3 - age);
        const land = ease(glide / 1.3);
        const hover = rover.spec.lift;
        animateWing(actor, 4.18 + (hover ? age * 0.6 : launch - glide) * beat);
        actor
          .setVisible(true)
          .setPosition(
            (offsetTo(left, anchor) + 145 * land - 165 * launch * launch) * z,
            base - (rover.surface(anchor) + 5 + hover + 96 * land + 135 * launch) * z
          )
          .setDisplaySize(70 * z, 44 * z)
          .setAlpha(ease(2 * age) * ease(2 - 2 * launch));
        if (aquatic) submerge(actor, light, 0.12 + 0.35 * land + 0.48 * launch, rover, left, base, z);
        continue;
      } else if (prints) {
        const foot = anchor + (i - 5) * 17;
        actor
          .setVisible(true)
          .setPosition(offsetTo(left, foot) * z, base + (9 + i * 2 + (i % 2) * 6 - rover.surface(foot)) * z)
          .setDisplaySize(21 * z, 12 * z)
          .setAlpha(0.52 * ease(age * 3) * ease((6 - age) / 4));
        continue;
      } else if (next === 'meteor') {
        const u = ease(age - k * 6);
        x = 0.2 + k * 0.75 - u * 0.26;
        y = 0.05 + u * 0.32;
        size = 0.15;
        ratio = 0.042;
        angle = 180 - (Math.atan2(0.32 * h, 0.26 * w) * 180) / Math.PI;
        a = Math.sin(Math.PI * u);
      } else if (next === 'clearing') {
        x = light.sun;
        y = 0.5;
        size = w / scale;
        ratio = (0.16 * h) / w;
        a = 0.35 * Math.sin((Math.PI * age) / 16) ** 2;
      } else if (flock) {
        x = p * 1.3 - 0.16 + 0.26 * (k - 0.5);
        y = 0.27 + 0.08 * k + 0.05 * Math.sin(t * 0.85 + i);
        size = pod ? (i ? 0.21 : 0.12) : i ? 0.03 + 0.04 * k : 0.09;
        ratio = 0.625;
        animateWing(actor, t * beat * (0.9 + 0.22 * k) + i);
      } else if (shower) {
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
      if (flock && aquatic) {
        if (pod) actor.setAlpha(actor.alpha * (1 - light.ice[1]));
        submerge(actor, light, 0.16 + 0.55 * k + 0.1 * Math.sin(t + i), rover, left, base, z);
      }
    }
  };
}
