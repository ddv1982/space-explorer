import Phaser from 'phaser';
import { hullTint } from '@/config/mastery';
import type { ShipHullId } from '@/config/shipHulls';
import { ease } from '@/systems/flight/passage';
import { PARTICLE, PARTICLE_ATLAS, generateEffectsParticleTextures } from '@/systems/effects/particleTextureFactory';
import type { Rover } from '@/systems/exploration/rover';
import { surfaces } from '@/config/surfaces';
import { terrain, siteSizes } from '@/systems/exploration/terrain';
import { climate } from './climate';
import type { Weather } from './navigation';
import { approachShip } from '../passage/vista';
import { ambient } from './ambient';
import { phenomena } from './phenomena';
import { ground } from './ground';
import { daylight } from './light';
import { vehicle } from './vehicle';

export function surfaceVista(
  scene: Phaser.Scene,
  rover: Rover,
  points: number[],
  hull: ShipHullId,
  paint: number,
  bay: boolean,
  weather: Weather
) {
  generateEffectsParticleTextures(scene);
  const { world } = rover;
  const sky = daylight(
    scene,
    world.vehicle === 'Skimming' || world.event === 'shoal' || world.event === 'garden',
    surfaces.indexOf(world) + 1
  );
  const weatherLayer = climate(scene, world, weather);
  const land = ground(scene, rover, points);
  const pilot = approachShip(scene, hull);
  if (!bay) pilot.image.setTint(hullTint(hull));
  const drive = vehicle(scene, rover, hull, rover.spec.lift ? pilot.image.tintTopLeft : paint);
  const life = ambient(scene, world);
  const skyEvent = phenomena(scene, world);
  const relics = {
    shoal: [1, 5, 0],
    leviathan: [3, 1, 6],
    embers: [0, 1, 7],
    clock: [7, 1, 8],
    nursery: [3, 10, 11],
    beacon: [5, 1, 0],
    choir: [3, 5, 6],
    windows: [2, 1, 5],
    sails: [7, 1, 9],
    gravity: [8, 1, 2],
    garden: [5, 10, 5],
    suns: [8, 1, 6],
    migration: [0, 5, 11],
    dawn: [5, 8, 2],
  };
  const sites = points.map((x, i) => {
    const frame = i < 3 ? relics[world.event][i] : i === 5 ? 1 : i === 6 ? 2 : i;
    const platform =
      i < 3 || i > 4 ? scene.add.rectangle(0, 0, 1, 1, 0x263e50).setStrokeStyle(1, 0xb7bfaf).setDepth(2.2) : null;
    const art = scene.add
      .image(0, 0, frame < 6 ? 'surface-relics' : 'surface-monuments', frame % 6)
      .setOrigin(0.5, [0.924, 0.889, 0.91, 0.933, 0.903, 0.922, 0.93, 0.93, 0.92, 0.94, 0.96, 0.93][frame])
      .setDepth(2.1);
    const glow = scene.add.image(0, 0, PARTICLE_ATLAS, PARTICLE.glow).setDepth(4).setBlendMode(Phaser.BlendModes.ADD);
    return { art, glow, platform, x, y: terrain(world, x), size: siteSizes[i] };
  });
  const pulse = scene.add
    .image(0, 0, PARTICLE_ATLAS, PARTICLE.ring)
    .setDepth(9)
    .setBlendMode(Phaser.BlendModes.ADD)
    .setTint(world.colour);
  const veil = scene.add.rectangle(0, 0, 1, 1, 0x030916).setOrigin(0).setDepth(12);
  return (
    time: number,
    hour: number,
    eventTime: number,
    scanTime: number,
    mask: number,
    arrival: number,
    leaving: boolean,
    boost: boolean
  ) => {
    const { width: w, height: h } = scene.scale;
    const descent = ease(arrival / 0.76);
    const deploy = ease((arrival - 0.71) / 0.29);
    let z = Math.max(w / 3900, Math.min(w / 560, h / 640)) * (0.78 + 0.22 * descent);
    let left = rover.x - (w * 0.46) / z;
    const hill = terrain(world, rover.x);
    let base = h * (1.22 - 0.5 * descent) + (hill * 0.66 + Math.max(0, rover.y - hill - 110) * 0.87) * z;
    const light = sky(hour, rover.x, 1.12 - 0.1 * descent, time);
    ({ left, base, z } = land(left, base, z, light, deploy, mask));
    weatherLayer(rover.x, time, light.detail, !!(mask & 32), arrival);
    life(time, light, rover.x * z, eventTime < 14 || time === 0);
    skyEvent(time, eventTime, rover.x * z);
    sites.forEach(({ art, glow, platform, x, y, size }, i) => {
      const px = (x - left) * z;
      const py = base - y * z;
      const visible = px > -size * z && px < w + size * z;
      platform?.setVisible(visible);
      art.setVisible(visible);
      glow.setVisible(visible);
      if (!visible) return;
      const done = !!(mask & (1 << i));
      platform
        ?.setPosition(px, py - 2 * z)
        .setDisplaySize(size * 0.94 * z, 6 * z)
        .setFillStyle(done ? 0x276d68 : 0x263e50);
      art
        .setPosition(px, py - (platform ? 4 : 0) * z)
        .setDisplaySize(size * z, size * z)
        .setTint(done ? 0xcaffef : 0xffffff);
      glow
        .setPosition(px, py - size * z * 0.43)
        .setTint(done ? 0x64ffb7 : world.colour)
        .setDisplaySize(size * z, size * z)
        .setAlpha(done ? 0.53 : 0.65 + 0.25 * Math.sin(time * 2.8));
    });
    // The carrier meets the pilot wherever recall was requested.
    const flying = !!rover.spec.lift;
    const site = (leaving ? rover.x : rover.landing) - 165;
    const shipX = (site - left) * z;
    const shipSize = (250 - 65 * descent) * z;
    const shipY = base - (terrain(world, site) + rover.spec.lift) * z - shipSize * (flying ? 0.07 : 0.23);
    const distance = Math.abs(rover.x - rover.landing) * z;
    const visible =
      leaving && distance > w * 0.25 ? ease((1 - arrival) * 7) : 1 - ease((distance - w * 0.25) / (w * 0.25));
    pilot.place(
      shipX + (1 - descent) * w * 0.36,
      Phaser.Math.Linear(h * 0.16, shipY, descent),
      shipSize,
      0.72 * (1 - descent),
      0.86 * (1 - descent),
      flying ? 1 - Math.min(1, deploy * 3) : visible
    );
    drive(left, base, z, time, deploy, boost, light);
    pulse.setVisible(scanTime < 1);
    if (pulse.visible)
      pulse
        .setPosition(w * 0.46, base - rover.y * z)
        .setDisplaySize(scanTime * 850 * z, scanTime * 850 * z)
        .setAlpha(1 - scanTime);
    veil.setDisplaySize(w, h).setAlpha(1 - ease(arrival * 4));
  };
}
