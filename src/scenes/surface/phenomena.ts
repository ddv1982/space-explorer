import { Clamp, SmoothStep, Wrap } from './math';
import Phaser from 'phaser';
import type { Surface } from '@/config/surfaces';
import type { Rover } from '@/systems/exploration/rover';
import { depth } from '@/systems/exploration/forces';
import type { Light } from './light';
import { animateWing, creature, submerge, underwater } from './wildlife';
import { trails, skyCounts } from '@/config/trails';
import { PARTICLE, PARTICLE_ATLAS } from '@/systems/effects/particleTextureFactory';
import { createSeededRandom } from '@/utils/seededRandom';
import { getVisualQualityProfile } from '@/config/visualQuality';
import { shouldRenderRuntimeSecondaryEffects } from '@/systems/RuntimePerformanceBudget';
import { spectra } from '@/config/surfaceLighting';

export function phenomena(scene: Phaser.Scene, world: Surface, rover?: Rover) {
  const { event, colour } = world;
  const random = createSeededRandom(event);
  const low = getVisualQualityProfile().tier === 'low';
  const mote = (frame: string) =>
    scene.add.image(0, 0, PARTICLE_ATLAS, frame).setTint(colour).setBlendMode(Phaser.BlendModes.ADD);
  const dust = Array.from({ length: low ? 30 : 82 }, () => ({
    light: mote(PARTICLE.glow).setTint(spectra[event][1]).setDepth(5.1),
    x: random(),
    y: random(),
    size: 3 + random() ** 3 * 16,
  }));
  const rays =
    event === 'migration' ? 5 : event === 'leviathan' ? 2 : event === 'nursery' ? 6 : event === 'shoal' ? 14 : 0;
  const count = rays || (skyCounts[event] ?? 42);
  const lights = Array.from({ length: count }, (_, i) => {
    const image = rays
      ? creature(scene, -2).setFlipX(true)
      : event === 'gravity'
        ? scene.add.image(0, 0, 'surface-stone')
        : mote(event === 'choir' || event === 'beacon' ? PARTICLE.flare : PARTICLE.glow);
    return {
      image: image.setDepth(event === 'leviathan' ? underwater : -2).setVisible(false),
      a: random(),
      b: random(),
      offset: i / count,
    };
  });
  // Reserve contact highlights for the visit so ambient motes never teleport.
  const glints = event === 'leviathan' ? 12 : 0;
  let visible = false;
  return (light: Light, elapsed: number, travel: number, branch = 0, pull = 0, left = 0, base = 0, z = 1) => {
    const time = light.time;
    const { width: w, height: h } = scene.scale;
    const span = Math.min(w, h);
    const extra = shouldRenderRuntimeSecondaryEffects();
    const visibility = (1 - 0.5 * light.day + 0.14 * light.dusk) * (1 - 0.65 * light.storm);
    dust.forEach(({ light, x, y, size }, i) => {
      light.setVisible(i >= glints && (extra || i < 24));
      if (!light.visible) return;
      const rain = event === 'garden';
      const rise = rain ? -10 : event === 'leviathan' ? -2 : event === 'beacon' ? 0.18 : 1;
      const free = Wrap(y * h - time * size * rise, -12, h + 12);
      light
        .setPosition(
          Wrap(x * w - travel * ((i % 4) + 1) * 0.14 + time * size * (event === 'beacon' ? 8 : 1), -15, w + 15),
          event === 'gravity' && branch
            ? free + branch * (h * (0.57 + y * 0.2 - 0.36 * pull + 0.035 * Math.sin(i + time)) - free)
            : free
        )
        .setDisplaySize(rain ? 2 : size, rain ? size * 2 : size)
        .setAlpha(visibility * (0.38 + 0.26 * Math.sin(i + time)));
    });
    // Finish the flyby before the wave escort appears. Crossfading two
    // different paths here would briefly show two mothers and two calves.
    const channel =
      rover && (event === 'leviathan' || event === 'nursery' || event === 'migration')
        ? SmoothStep(-depth(world, rover.x), 0, 230)
        : 1;
    const k = Clamp(Math.min(elapsed, 14 - elapsed) * 0.7, 0, 1) * channel;
    if (visible !== k > 0) {
      visible = k > 0;
      for (const { image } of lights) image.setVisible(visible);
    }
    light.breach = 0;
    if (!visible) return 0;
    const t = elapsed / 14;
    lights.forEach(({ image, a, b, offset }, i) => {
      let x = a * w,
        y = b * h * 0.65,
        size = 12,
        alpha = k;
      let ratio = 1;
      switch (event) {
        case 'leviathan': {
          // Cross beneath the hull. Come up on its far side, the calf one beat later.
          // On returning to the shelf the older calf slows beside the
          // skimmer before racing to catch the mother's wake.
          const known = i && light.returning;
          let lane = (time ? 1.3 - 1.6 * t : 0.22) + i * 0.19;
          if (known && time) lane += (0.48 - lane) * SmoothStep(t, 0.46, 0.64) * (1 - SmoothStep(t, 0.73, 0.93));
          const rise = SmoothStep(lane, 0.03, 0.2) * (1 - SmoothStep(lane, 0.22, 0.46));
          size = Math.min(world.speciesFrame.frameWidth, span * (known ? 0.29 : i ? 0.21 : 0.46));
          alpha *= 1 - branch;
          animateWing(image, time * (i ? 0.58 : trails[event].beat) + offset);
          // Keep the belly in contact even when the camera is high on the
          // ridge. The Atlas film only has the painted waterline.
          const waterline = rover ? base - rover.surface(left + (w * lane) / z) * z : 0;
          const dive = h * (0.835 - 0.17 * rise) + i * size * 0.14;
          image
            .setAngle(-9 * Math.sin((lane - 0.2) * 9))
            .setPosition(w * lane, Math.max(dive, waterline + size * (0.25 - 0.22 * rise)))
            .setDisplaySize(size, size * 0.625)
            .setTint(0xb4faff, 0xb4faff, 0x356fac, 0x356fac)
            .setAlpha(alpha * (0.25 + 0.16 * light.day + 0.36 * rise));
          if (!time || !rise || !alpha) return;
          light.breach = Math.max(light.breach, rise * alpha * (i ? 0.54 : 1));
          // Keep each glint close to the moving crest as it spreads and fades.
          for (let j = i; j < glints; j += 2) {
            const drop = dust[j];
            const age = (time * 0.8 + drop.y) % 1;
            const dx = (drop.x - 0.5) * size * (0.6 + age * 0.38);
            drop.light
              .setVisible(true)
              .setPosition(image.x + dx, image.y - size * (0.09 + 0.045 * drop.y))
              .setAlpha(alpha * rise * rise * 0.87 * Math.sin(age * Math.PI))
              .setDisplaySize(size * (0.06 + drop.y * 0.13), 2 + drop.x * 2);
          }
          return;
        }
        case 'migration':
        case 'nursery':
        case 'shoal': {
          const large = event === 'migration';
          size = span * (large ? (i > 1 ? 0.05 + 0.065 * a : i ? 0.14 : 0.28) : event === 'shoal' ? 0.067 : 0.18);
          if (large) size = Math.min(world.speciesFrame.frameWidth, size);
          x = w * (1.3 - 1.6 * t + (large ? (i > 1 ? a * 0.48 - 0.24 : i * 0.14) : offset * 0.32));
          y =
            h *
            ((event === 'shoal' ? 0.4 : 0.26) +
              (large ? (i > 1 ? b * 0.4 - 0.17 : i * 0.14) : b * 0.18) +
              0.049 * Math.sin(i + 6 * t));
          const hatchling = event === 'nursery' && light.returning && i % 3;
          if (hatchling) {
            size *= 0.42 + a * 0.2;
            x += w * (0.05 * hatchling + 0.018 * Math.sin(time + i));
          } else if (event === 'nursery' && i === lights.length - 1) x += w * 0.13 * Math.sin(t * Math.PI * 2);
          animateWing(image, time * trails[event].beat * (hatchling ? 1.34 : 1) + offset);
          image.setAngle(9 * Math.sin(5 * t + i));
          alpha *= 1 - branch;
          break;
        }
        case 'gravity':
          alpha *= 1 - branch;
          size = span * (0.024 + a * 0.082);
          y = h * (0.75 - b * 0.6 * Math.sin(t * Math.PI));
          image.setAngle(i * 30 + elapsed * 15).setTint(0x8879ae);
          break;
        case 'beacon':
          x = w * (0.5 + 0.43 * Math.sin(i) + 0.012 * Math.sin(elapsed + i));
          y = h * (0.65 - t * 0.49 - b * 0.17);
          size = 42;
          ratio = 0.34;
          break;
        case 'choir':
          alpha *= 1 - branch;
          x = w * offset;
          y = h * (0.5 + 0.1 * Math.sin(offset * 15));
          size = span * 0.22;
          ratio = 0.22;
          alpha *= Math.pow(0.5 + 0.5 * Math.cos(elapsed * 2 - offset * 14), 3);
          break;
        case 'garden':
          x += Math.sin(t * 18 + i) * 26;
          y = h * ((b + t * 1.25) % 1);
          size = 22;
          image.setTint(i % 2 ? 0xffa4cc : 0x78ffaf);
          break;
        case 'embers':
          x += Math.sin(t * 8 + i) * span * 0.11;
          y = h * (0.78 - ((b + t * 0.88) % 1) * 0.82);
          size = 42;
          ratio = 0.32;
          image.setAngle(25);
          break;
      }
      image
        .setPosition(x, y)
        .setDisplaySize(size * ratio, rays ? size * 0.625 : size)
        .setAlpha(alpha);
      if (rays && world.vehicle === 'Skimming') {
        const breach = Math.max(0, 1 - Math.abs(t - 0.52) * 5);
        submerge(image, light, i ? 0.42 + 0.28 * Math.sin(i + time * 0.8) : 0.46 * (1 - breach), rover, left, base, z);
      }
    });
    return k;
  };
}
