import Phaser from 'phaser';
import type { Surface } from '@/config/surfaces';
import { filmImage } from '@/systems/flight/filmSprites';
import { PARTICLE, PARTICLE_ATLAS } from '@/systems/effects/particleTextureFactory';
import { createSeededRandom } from '@/utils/seededRandom';
import { getVisualQualityProfile } from '@/config/visualQuality';
import { shouldRenderRuntimeSecondaryEffects } from '@/systems/RuntimePerformanceBudget';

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
    event === 'migration' ? 2 : event === 'leviathan' ? 1 : event === 'nursery' ? 6 : event === 'shoal' ? 14 : 0;
  const count = rays || (event === 'suns' ? 2 : event === 'clock' ? 3 : 42);
  const lights = Array.from({ length: count }, (_, i) => {
    const image = rays
      ? filmImage(scene, 3, -2)
      : event === 'gravity'
        ? scene.add.image(0, 0, 'surface-relics', 4)
        : event === 'sails'
          ? scene.add.image(0, 0, 'surface-monuments', 3)
          : mote(
              event === 'clock'
                ? PARTICLE.ring
                : event === 'choir' || event === 'beacon' || event === 'dawn'
                  ? PARTICLE.flare
                  : PARTICLE.glow
            );
    return { image: image.setDepth(-2).setVisible(false), a: random(), b: random(), offset: i / count };
  });
  const wheel = event === 'clock' ? scene.add.graphics().setDepth(-1) : undefined;
  return (time: number, elapsed: number, travel: number) => {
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
    lights.forEach(({ image, a, b, offset }, i) => {
      image.setVisible(k > 0);
      if (!k) return;
      const t = elapsed / 14;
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
          size = span * (large ? (i ? 0.23 : 0.77) : event === 'shoal' ? 0.067 : 0.18);
          x = w * (1.3 - 1.6 * t + (large ? i * 0.12 : offset * 0.32));
          y =
            h *
            ((event === 'leviathan' ? 0.49 : event === 'shoal' ? 0.58 : 0.26) +
              (large ? i * 0.14 : b * 0.18) +
              0.049 * Math.sin(i + 6 * t));
          image.setAngle(-72 + 9 * Math.sin(5 * t + i)).setTint(colour);
          alpha *= event === 'leviathan' ? 0.62 : 1;
          break;
        }
        case 'clock': {
          x = w * 0.5;
          y = h * 0.38;
          size = span * (0.32 + i * 0.12);
          image.setAngle(elapsed * 13 * (i % 2 ? 1 : -1));
          break;
        }
        case 'gravity':
          size = span * (0.024 + a * 0.082);
          y = h * (0.75 - b * 0.6 * Math.sin(t * Math.PI));
          image.setAngle(i * 30 + elapsed * 15).setTint(0x8879ae);
          break;
        case 'sails':
          size = span * (0.035 + b * 0.105);
          y = h * (0.8 - t * 0.95 + a * 0.29);
          image.setAngle(22).setTint(0xffefb4);
          break;
        case 'beacon':
          x = w * (0.5 + 0.32 * Math.sin(i));
          y = h * (0.68 - ((t * 2 + offset) % 1) * 0.65);
          size = 42;
          ratio = 0.34;
          break;
        case 'suns':
          x = w * (i ? 0.62 : 0.38);
          y = h * (0.24 + 0.32 * t);
          size = span * 0.43;
          image.setTint(i ? 0xffbe94 : 0xff7cba);
          break;
        case 'windows':
          x = w * (0.08 + (i % 14) * 0.064);
          y = h * (0.45 + 0.054 * Math.floor(i / 14));
          size = 27;
          alpha *= Math.min(1, Math.max(0, elapsed - offset * 6));
          image.setTint(0xffdd85);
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
          y = h * (0.78 - ((b + t * 2) % 1) * 0.82);
          size = 42;
          ratio = 0.32;
          image.setAngle(25);
          break;
        case 'dawn':
          x = w * 0.5;
          y = h * 0.44;
          size = span * (0.8 + b);
          ratio = 0.06;
          image.setAngle((i * 180) / count + elapsed * 2);
          alpha *= 0.5;
          break;
      }
      image
        .setPosition(x, y)
        .setDisplaySize(size * ratio, size)
        .setAlpha(alpha);
    });
    if (wheel) {
      wheel.clear().lineStyle(2, colour, k * 0.85);
      for (let i = 0; i < 60; i++) {
        const angle = (i * Math.PI) / 30 + elapsed * 0.19;
        const x = span * Math.cos(angle),
          y = span * Math.sin(angle);
        wheel.lineBetween(w * 0.5 + 0.22 * x, h * 0.38 + 0.22 * y, w * 0.5 + 0.27 * x, h * 0.38 + 0.27 * y);
      }
    }
  };
}
