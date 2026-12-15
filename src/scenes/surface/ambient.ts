import Phaser from 'phaser';
import type { Surface } from '@/config/surfaces';
import { PARTICLE, PARTICLE_ATLAS } from '@/systems/effects/particleTextureFactory';
import { filmImage } from '@/systems/flight/filmSprites';
import type { Light } from './light';

// Keep passing silhouettes behind the survey route. Fixed features (the vent,
// wheel and falling rock) use the painting's own coordinates, even in portrait.
export function ambient(scene: Phaser.Scene, { event, colour }: Surface) {
  const flock = ['migration', 'nursery', 'shoal', 'leviathan'].includes(event);
  const traffic = ['windows', 'clock', 'sails', 'beacon', 'dawn', 'garden'].includes(event);
  const wheel = event === 'clock' ? scene.add.graphics().setDepth(-4) : undefined;
  if (wheel) {
    wheel.lineStyle(0.013, 0xffcb76, 0.78).strokeCircle(0, 0, 0.43);
    for (let i = 0; i < 24; i++) {
      const a = (i * Math.PI) / 12;
      wheel.lineBetween(0.38 * Math.sin(a), 0.38 * Math.cos(a), 0.48 * Math.sin(a), 0.48 * Math.cos(a));
    }
  }
  const count = event === 'embers' ? 24 : flock ? 5 : 3;
  const actors = Array.from({ length: count }, (_, i) => {
    if (flock) return filmImage(scene, 3, -3).setTint(colour);
    if (traffic) return filmImage(scene, 1, -3).setAngle(i % 2 ? -87 : 87);
    if (event === 'gravity') return scene.add.image(0, 0, 'surface-relics', 4).setDepth(-3);
    return scene.add
      .image(0, 0, PARTICLE_ATLAS, PARTICLE.flare)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(colour)
      .setDepth(-3);
  });
  return (time: number, lighting: Light, travel: number, quiet: boolean) => {
    const { width: w, height: h } = scene.scale;
    const [sx, sy, ox, oy] = lighting.view;
    const width = w / sx,
      height = h / sy;
    const span = Math.min(w, h);
    if (wheel) {
      wheel
        .setPosition((0.516 - ox) * width, (0.38 - oy) * height)
        .setScale(0.178 * height)
        .setRotation(time * 0.12)
        .setAlpha(0.32 + lighting.day * 0.23);
    }
    actors.forEach((sprite, i) => {
      sprite.setVisible(!quiet && (lighting.detail || i < count * 0.44));
      if (!sprite.visible) return;
      const seed = i * 0.618;
      const cycle = (time * 0.044 + seed) % 1;
      let x: number, y: number, size: number;
      if (flock) {
        const ice = event === 'leviathan';
        x = Phaser.Math.Wrap(
          w * (1.12 - time * 0.037) + i * span * 0.073 - travel * 0.095,
          -span * 0.16,
          w + span * 0.16
        );
        y = ((ice ? 0.595 : 0.34) - oy) * height + span * (0.039 * Math.sin(0.63 * time + i) + i * 0.012);
        size = (span * (ice ? 0.19 : event === 'migration' ? 0.13 : 0.056)) / (1 + i * 0.36);
        sprite.setAngle(-82 + 8 * Math.sin(time + i)).setAlpha(ice ? 0.32 : 0.69);
      } else if (traffic) {
        x = (i % 2 ? 1 - cycle : cycle) * (w + 100) - 50;
        y = (0.27 + 0.078 * i - oy) * height + span * 0.017 * Math.sin(time * 0.6 + i);
        size = span * (0.026 + i * 0.011);
        sprite.setAlpha(0.64);
      } else if (event === 'embers') {
        const t = (time * 0.61 + seed) % 1;
        x = (0.505 - ox + t * 0.106 * Math.sin(17 * i)) * width;
        y = (0.367 - oy - t * (1 - t) * (0.26 + 0.53 * (seed % 1))) * height;
        size = span * (0.009 + 0.01 * (seed % 1));
        sprite.setAlpha(1 - t);
      } else if (event === 'gravity') {
        const a = time * 0.18 + i * 2.094;
        x = (0.5 - ox + 0.31 * Math.cos(a)) * width;
        y = (0.4 - oy + 0.072 * Math.sin(a)) * height;
        size = span * (0.037 + 0.021 * Math.sin(a));
        sprite.setRotation(a * 2).setAlpha(0.68);
      } else {
        const t = (time * 0.102 + seed) % 1;
        x = t * w * 2;
        y = (0.09 + i * 0.075 + t * 0.36) * h;
        size = span * 0.047;
        sprite.setAlpha(Math.max(0, Math.sin(t * 6.28))).setRotation(0.22);
      }
      sprite.setPosition(x, y).setDisplaySize(size, size);
    });
  };
}
