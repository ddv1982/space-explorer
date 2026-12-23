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
    plan: { beat, encounter },
  } = tools.journey;
  const { world } = rover;
  const { moments } = frontier;
  const aquatic = world.vehicle === 'Skimming';
  const pod = world.event === 'leviathan';
  const pools = new Map<string, Phaser.GameObjects.Image[]>();
  // Mirror the first four shooting stars in the skimmer's water band.
  // Use the existing soft flare atlas so the reflection has no hard seam.
  const echoes: Phaser.GameObjects.Image[] = [];
  let shown: Phaser.GameObjects.Image[] | undefined;
  let nextFamily = 0,
    visiting = false;
  let rest = 0,
    perch = 0,
    cover = 0,
    flush = 0;
  return (
    light: Light,
    hidden: boolean,
    dt: number,
    left: number,
    base: number,
    z: number,
    reveal: number,
    rainbow: number,
    studied: boolean
  ) => {
    const { time: t, detail } = light;
    const { kind } = frontier;
    const { journey } = tools;
    const blocked = hidden || reveal < 14 || light.ice[1] > 0;
    // Radio contacts stay on the radio. Keep the horizon open.
    moments.step(dt, tools, light, rainbow, blocked || light.aura.gaze, kind);
    const { age, launch, anchor } = moments;
    // Keep the pad, the habitat and the scripted route clear. One family
    // settles per stop. The last youngster takes flight after its parent.
    const clear =
      t &&
      !blocked &&
      !kind &&
      !journey.inWonder &&
      !journey.riding &&
      tools.awake &&
      !tools.companion &&
      !tools.sweep &&
      Math.abs(journey.home) > 500 &&
      Math.abs(offsetTo(rover.x, journey.habitat)) > (studied ? 1350 : 640);
    const before = rest;
    const waiting = rest <= 5 || (rest >= 16 && rest <= 48);
    if (!clear) rest = 0;
    // No family lands and no migration sets off while the aurora is here. One that is on its way goes on.
    else if (light.aura.gaze && waiting) rest = Math.abs(rover.speed) < 1 ? Math.min(rest, 47) : 0;
    else if ((Math.abs(rover.speed) < 1 && !flush) || (rest > 48 && rest < 61)) {
      if (rest <= 5) perch = rover.x + (studied || encounter === 'curious' ? 112 : encounter === 'timid' ? 177 : 140);
      rest += dt;
    } else if (visiting && rest > 5 && rest < 16 && flush < 1) {
      flush += dt;
      rest += dt;
    } else rest = 0;
    if (!rest) flush = 0;
    // Let the young follow a parent into the lee of the vehicle. Bound the
    // approach so an abrupt storm change cannot move a perched sprite.
    cover = Math.max(0, Math.min(1.6, cover + dt * (light.storm > 0.32 ? 1 : -1)));
    // Keep a quiet stretch after takeoff, including when a short drive
    // interrupts the visit. A cooldown must not start a family mid-pose.
    if (before <= 5 && rest > 5) {
      visiting = !moments.kind && t >= nextFamily;
      if (visiting) nextFamily = t + 80;
    }
    const family = visiting && rest > 5 && rest < 16;
    const migration = !moments.kind && rest > 48 && rest < 61;
    light.aura.busy = migration;
    const p = migration ? (rest - 48) / 13 : frontier.progress;
    const event = kind === 'flock' || kind === 'shower' || kind === 'signal' ? kind : moments.kind;
    const next = !hidden && t ? (migration ? 'flock' : family ? 'family' : event) : undefined;
    let actors = next ? pools.get(next) : undefined;
    if (shown && actors !== shown) for (const sprite of shown) sprite.setVisible(false);
    shown = actors;
    for (const echo of echoes) echo.setVisible(false);
    if (!next) return;
    const flock = next === 'flock',
      prints = next === 'prints',
      shower = next === 'shower';
    if (!actors) {
      const animals = pod ? 2 : family ? 3 : 7;
      const count = family || flock ? animals : shower ? 12 : prints ? 10 : next === 'meteor' ? 5 : 1;
      actors = Array.from({ length: count }, () =>
        family || flock || next === 'visitor'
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
        a = migration ? Math.sin(Math.PI * p) ** 2 : frontier.strength;
      if (family || next === 'visitor') {
        // Fold the wing at frame two. Hold contact in world space even if
        // the driver sets off in the opposite direction during lift-off.
        const local = family ? rest - 5 - i * 0.54 : age;
        const lift = family ? Math.max(flush, rest - 14.3 - i * 0.35) : launch;
        if (local <= 0 || lift >= 1) {
          actor.setVisible(false);
          continue;
        }
        const glide = Math.max(0, 1.5 - local);
        const land = ease(glide / 1.5);
        const shelter = ease(cover - i * 0.3);
        const hop = 4 * shelter * (1 - shelter);
        const active = encounter === 'nocturnal' ? 1 - light.day : light.day;
        const forage = active * (1 - shelter) * (1 - land) * ease(1 - lift);
        const peck = forage * Math.max(0, Math.sin(local * (4 + k) + i)) ** 6;
        const patrol = encounter === 'nocturnal' || rover.spec.lift;
        const sway = patrol ? Math.sin(local * 1.8) * forage : 0;
        const spot = family ? perch + i * (pod ? 147 : 65) : anchor;
        const dx = 175 * land - 220 * lift * lift + 32 * sway - (48 + i * 9) * shelter;
        const hover = patrol ? 36 * forage + 24 * sway : 28 * hop;
        const width = pod ? (i ? (light.returning ? 112 : 76) : 162) : i ? 56 - 6 * i : 85;
        size = (family ? width : 70) * z;
        animateWing(actor, 5.18 + (patrol ? local * 0.67 : lift - glide) * beat * (1 + 0.16 * i));
        const px = (offsetTo(left, spot) + dx) * z;
        // They look up at the light too, until they leave.
        actor.setFlipX(!light.aura.gaze || lift > 0 || light.aura.x * w < px);
        actor
          .setVisible(true)
          .setAngle(19 * lift - 17 * land - 16 * peck - 7 * sway)
          .setPosition(px, base - (rover.surface(spot + dx) + hover + 136 * land + 166 * lift) * z - 0.08 * size)
          .setDisplaySize(size, size * 0.625)
          .setAlpha(ease(2 * local) * ease(2 - 2 * lift));
        if (aquatic)
          submerge(actor, light, 0.14 + 0.5 * (shelter + land + lift) + 0.24 * peck + i * 0.1, rover, left, base, z);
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
        x = p * 1.3 - 0.07 - 0.058 * Math.ceil(i / 2);
        y = 0.27 + (i % 2 ? 1 : -1) * i * 0.022 + 0.045 * Math.sin(t * 0.85 - i * 0.35);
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
      if (aquatic && detail && (shower || next === 'meteor') && i < 4) {
        const echo = (echoes[i] ??= scene.add.image(0, 0, PARTICLE_ATLAS, PARTICLE.glow).setBlendMode(1).setDepth(2.6));
        const water = base - rover.surface(left + actor.x / z) * z;
        echo
          .setPosition(actor.x, water + scale * (0.15 - 0.2 * y))
          .setDisplaySize(scale * 0.08, scale * 0.036)
          .setTint(actor.tintTopLeft)
          .setVisible(true)
          .setAlpha(a * 0.31);
      }
      if (flock && aquatic) {
        if (pod) actor.setAlpha(actor.alpha * (1 - light.ice[1]));
        submerge(actor, light, 0.16 + 0.55 * k + 0.1 * Math.sin(t + i), rover, left, base, z);
      }
    }
  };
}
