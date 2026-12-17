import Phaser from 'phaser';
import type { Surface } from '@/config/surfaces';
import type { Light } from './light';
import { animateWing, creature, submerge } from './wildlife';
import { trails } from '@/config/trails';
import { PARTICLE, PARTICLE_ATLAS } from '@/systems/effects/particleTextureFactory';
import { createSeededRandom } from '@/utils/seededRandom';
import { getVisualQualityProfile } from '@/config/visualQuality';
import { shouldRenderRuntimeSecondaryEffects } from '@/systems/RuntimePerformanceBudget';

const skyCounts: Partial<Record<Surface['event'], number>> = {
  suns: 2,
  clock: 0,
  windows: 0,
  dawn: 14,
  sails: 6,
  gravity: 12,
};
export function phenomena(scene: Phaser.Scene, world: Surface) {
  const { event, colour } = world;
  const random = createSeededRandom(event);
  const low = getVisualQualityProfile().tier === 'low';
  const mote = (frame: string) =>
    scene.add.image(0, 0, PARTICLE_ATLAS, frame).setTint(colour).setBlendMode(Phaser.BlendModes.ADD);
  const dust = Array.from({ length: low ? 30 : 82 }, () => ({
    light: mote(PARTICLE.glow).setDepth(5),
    x: random(),
    y: random(),
    size: 3 + random() ** 3 * 16,
  }));
  const rays =
    event === 'migration' ? 8 : event === 'leviathan' ? 2 : event === 'nursery' ? 6 : event === 'shoal' ? 14 : 0;
  const count = rays || (skyCounts[event] ?? 42);
  const lights = Array.from({ length: count }, (_, i) => {
    const image = rays
      ? creature(scene, -2).setFlipX(true)
      : event === 'gravity'
        ? scene.add.image(0, 0, 'surface-stone')
        : event === 'sails'
          ? scene.add.image(0, 0, 'surface-monuments', 3).setCrop(0, 0, 320, 250)
          : mote(event === 'choir' || event === 'beacon' ? PARTICLE.flare : PARTICLE.glow);
    return { image: image.setDepth(-2).setVisible(false), a: random(), b: random(), offset: i / count };
  });
  const surfacing =
    event === 'leviathan' ? mote(PARTICLE.ring).setDepth(3.15).setTint(0xbdefff).setVisible(false) : undefined;
  let visible = false;
  return (light: Light, elapsed: number, travel: number, branch = 0) => {
    const time = light.time;
    const { width: w, height: h } = scene.scale;
    const span = Math.min(w, h);
    const extra = shouldRenderRuntimeSecondaryEffects();
    dust.forEach(({ light, x, y, size }, i) => {
      light.setVisible(extra || i < 24);
      if (!light.visible) return;
      const rain = event === 'garden';
      const rise = rain ? -10 : event === 'leviathan' ? -2 : event === 'beacon' ? 0.18 : 1;
      light
        .setPosition(
          Phaser.Math.Wrap(
            x * w - travel * ((i % 4) + 1) * 0.14 + time * size * (event === 'beacon' ? 8 : 1),
            -15,
            w + 15
          ),
          Phaser.Math.Wrap(y * h - time * size * rise, -12, h + 12)
        )
        .setDisplaySize(rain ? 2 : size, rain ? size * 2 : size)
        .setAlpha(0.38 + 0.26 * Math.sin(i + time));
    });
    const k = Phaser.Math.Clamp(Math.min(elapsed, 14 - elapsed) * 0.7, 0, 1);
    if (visible !== k > 0) {
      visible = k > 0;
      for (const { image } of lights) image.setVisible(visible);
    }
    surfacing?.setVisible(false);
    if (!visible) return 0;
    const t = elapsed / 14;
    lights.forEach(({ image, a, b, offset }, i) => {
      let x = a * w,
        y = b * h * 0.65,
        size = 12,
        alpha = k;
      let ratio = 1;
      switch (event) {
        case 'leviathan':
        case 'migration':
        case 'nursery':
        case 'shoal': {
          const large = event === 'migration' || event === 'leviathan';
          size = span * (large ? (i > 1 ? 0.07 + 0.12 * a : i ? 0.23 : 0.68) : event === 'shoal' ? 0.067 : 0.18);
          x = w * (1.3 - 1.6 * t + (large ? (i > 1 ? a * 0.48 - 0.24 : i * 0.14) : offset * 0.32));
          y =
            h *
            ((event === 'leviathan' ? 0.46 : event === 'shoal' ? 0.4 : 0.26) +
              (large ? (i > 1 ? b * 0.4 - 0.17 : i * 0.14) : b * 0.18) +
              0.049 * Math.sin(i + 6 * t));
          if (event === 'nursery' && i === lights.length - 1) x += w * 0.13 * Math.sin(t * Math.PI * 2);
          animateWing(image, time * trails[event].beat + offset);
          image.setAngle(9 * Math.sin(5 * t + i));
          alpha *= (event === 'leviathan' ? 0.62 : 1) * (1 - branch);
          break;
        }
        case 'gravity':
          size = span * (0.024 + a * 0.082);
          y = h * (0.75 - b * 0.6 * Math.sin(t * Math.PI));
          image.setAngle(i * 30 + elapsed * 15).setTint(0x8879ae);
          break;
        case 'sails':
          size = span * (0.035 + b * 0.055);
          y = h * (0.8 - t * 0.95 + a * 0.29);
          image.setAngle(22).setTint(0xffefb4);
          break;
        case 'beacon':
          x = w * (0.5 + 0.43 * Math.sin(i) + 0.012 * Math.sin(elapsed + i));
          y = h * (0.65 - t * 0.49 - b * 0.17);
          size = 42;
          ratio = 0.34;
          break;
        case 'suns':
          x = w * (i ? 0.62 : 0.38);
          y = h * (0.24 + 0.32 * t);
          size = span * 0.43;
          image.setTint(i ? 0xffbe94 : 0xff7cba);
          break;
        case 'choir':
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
        case 'dawn':
          // Each keeper answers from a different bearing, in sequence.
          x = w * (0.065 + 0.87 * offset);
          y = h * (0.46 + 0.12 * b);
          size = span * (0.04 + 0.035 * a);
          ratio = 0.65;
          image.setAngle((offset - 0.5) * 34);
          alpha *= Phaser.Math.SmoothStep(t - offset * 0.55, 0, 0.15) * 0.8;
          break;
      }
      image
        .setPosition(x, y)
        .setDisplaySize(size * ratio, rays ? size * 0.625 : size)
        .setAlpha(alpha);
      if (rays && world.vehicle === 'Skimming') {
        const breach = Math.max(0, 1 - Math.abs(t - 0.52) * 5);
        submerge(image, light, i ? 0.42 + 0.28 * Math.sin(i + time * 0.8) : 0.46 * (1 - breach));
        if (!i && surfacing && breach && time && !branch) {
          const lift = breach * image.displayHeight * 0.28;
          image.y -= lift;
          const y = image.y + lift - image.displayHeight * 0.27;
          surfacing
            .setVisible(true)
            .setPosition(x, y)
            .setDisplaySize(size * (0.53 + t), size * 0.077)
            .setAlpha(0.68 * breach);
          // Borrow a few already animated spray motes for this crest.
          for (let j = 0; j < 16; j++) {
            const drop = dust[j];
            const phase = (time * 1.6 + drop.y) % 1;
            const dx = (drop.x - 0.5) * size * (0.6 + 0.25 * phase);
            drop.light
              .setPosition(x + dx, y - 4 * lift * phase * (1 - phase) * drop.y)
              .setAlpha(breach * 0.85 * (1 - phase))
              .setDisplaySize(6, 13);
          }
        }
      }
    });
    return k;
  };
}
