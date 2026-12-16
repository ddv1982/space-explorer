import Phaser from 'phaser';
import type { Surface } from '@/config/surfaces';
import { PARTICLE, PARTICLE_ATLAS } from '@/systems/effects/particleTextureFactory';
import { filmImage } from '@/systems/flight/filmSprites';
import type { Light } from './light';

const vents = [
  [251, 94],
  [246, 74],
  [248, 121],
];

// Keep passing silhouettes behind the survey route. Fixed features (the vent,
// wheel and falling rock) use the painting's own coordinates, even in portrait.
export function ambient(scene: Phaser.Scene, { event, colour }: Surface) {
  const flock = ['migration', 'nursery', 'shoal', 'leviathan'].includes(event);
  const traffic = ['windows', 'clock', 'sails', 'dawn', 'garden'].includes(event);
  // The anchors use the same 500 × 250 reference as the atlas authoring tools.
  const wheels =
    event === 'clock'
      ? [
          [0, 260, 94, 44],
          [1, 257, 105, 14],
          [1, 54, 80, 20],
          [1, 426, 88, 14],
          [2, 251, 65, 21],
        ].map(([region, x, y, r]) => {
          const wheel = scene.add.graphics().setDepth(-4);
          wheel.lineStyle(0.055, 0xffcb76, 0.83);
          for (let i = 0; i < 24; i++) {
            const a = (i * Math.PI) / 12;
            wheel.lineBetween(0.84 * Math.sin(a), 0.84 * Math.cos(a), Math.sin(a), Math.cos(a));
          }
          // Counterweight and inner spokes rotate against the stationary rim.
          wheel.lineStyle(0.022, 0xffdb94, 0.6);
          for (let i = 0; i < 8; i++) {
            const a = (i * Math.PI) / 4;
            wheel.lineBetween(0.24 * Math.sin(a), 0.24 * Math.cos(a), 0.84 * Math.sin(a), 0.84 * Math.cos(a));
          }
          const halo = scene.add
            .image(0, 0, PARTICLE_ATLAS, PARTICLE.ring)
            .setDepth(-3)
            .setBlendMode(Phaser.BlendModes.ADD)
            .setTint(colour);
          return { wheel, halo, region, x: x / 500, y: y / 250, r: r / 250 };
        })
      : [];

  const dust = event === 'beacon';
  const count = event === 'embers' ? 45 : dust ? 19 : flock ? 5 : 3;
  const actors = Array.from({ length: count }, (_, i) => {
    if (dust) return scene.add.image(0, 0, PARTICLE_ATLAS, PARTICLE.smoke).setDepth(-3).setTint(0xffcb98);
    if (flock) return filmImage(scene, 3, -3).setTint(colour);
    if (traffic) return filmImage(scene, 1, -3).setAngle(i % 2 ? -87 : 87);
    if (event === 'gravity') return scene.add.image(0, 0, 'surface-relics', 4).setDepth(-3);
    return scene.add
      .image(0, 0, PARTICLE_ATLAS, PARTICLE.flare)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(colour)
      .setDepth(-3);
  });
  return (lighting: Light, travel: number, resonance: number, inside: boolean) => {
    const { time } = lighting;
    const quiet = inside || resonance > 0 || time === 0;
    const { width: w, height: h } = scene.scale;
    const [sx, sy, ox, oy] = lighting.view;
    const width = w / sx,
      height = h / sy;
    const span = Math.min(w, h);
    for (const { wheel, halo, region, x, y, r } of wheels) {
      const opacity = inside ? 0 : lighting.weight(region, x);
      const radius = r * height;
      const diameter = radius * (2.5 + 0.45 * Math.sin(time * 3));
      wheel
        .setVisible(opacity > 0)
        .setPosition((x - ox) * width, (y - oy) * height)
        .setScale(radius)
        .setRotation(time * (region === 1 ? -0.21 : 0.12))
        .setAlpha(opacity * (0.33 + 0.21 * lighting.day + 0.44 * resonance));
      halo
        .setVisible(resonance * opacity > 0)
        .setPosition(wheel.x, wheel.y)
        .setDisplaySize(diameter, diameter)
        .setAlpha(resonance * opacity * 0.55);
    }
    actors.forEach((sprite, i) => {
      sprite.setVisible(!quiet && (lighting.detail || i < count * 0.44));
      if (!sprite.visible) return;
      const seed = i * 0.618;
      let x: number, y: number, size: number;
      if (flock) {
        const ice = event === 'leviathan';
        const bank = Math.sin(0.72 * time + seed * 1.5);
        const shelter = lighting.storm * (ice ? -0.06 : 0.12);
        x = Phaser.Math.Wrap(
          w * (1.12 - time * 0.037 + bank * 0.027) + i * span * 0.073 - travel * 0.095,
          -span * 0.16,
          w + span * 0.16
        );
        y = ((ice ? 0.595 : 0.34) + shelter - oy) * height + span * (0.039 * Math.sin(0.63 * time + i) + i * 0.012);
        size = (span * (ice ? 0.19 : event === 'migration' ? 0.13 : 0.056)) / (1 + i * 0.36);
        sprite.setAngle(-82 + 13 * bank).setAlpha((ice ? 0.32 : 0.69) * (1 - 0.48 * lighting.storm));
      } else if (dust) {
        // A narrow moving foot widening into a wind-blown plume.
        const rise = (time * 0.24 + seed) % 1;
        const base = (time * 0.026) % 1;
        x = w * (base + 0.055 * rise + 0.025 * rise * Math.sin(16 * rise + time * 3));
        y = (0.61 - oy - rise * 0.18) * height;
        size = height * (0.028 + 0.115 * rise);
        sprite.setRotation(time * 1.1 + seed).setAlpha(0.46 * Math.sin(Math.PI * rise) * Math.sin(Math.PI * base));
      } else if (traffic) {
        const cycle = (time * (i === 1 ? 0.027 : 0.044) + seed) % 1;
        x = (i % 2 ? 1 - cycle : cycle) * (w + 100) - 50;
        y = (0.27 + 0.078 * i - oy) * height + span * 0.017 * Math.sin(time * 0.6 + i);
        size = span * (0.026 + i * 0.011);
        sprite.setAlpha((0.58 + 0.22 * (1 - lighting.day)) * (1 - 0.65 * lighting.storm));
      } else if (event === 'embers') {
        const region = i % 3;
        const [u, v] = vents[region];
        const strength = lighting.weight(region, u / 500);
        if (!strength) {
          sprite.setVisible(false);
          return;
        }
        const t = (time * (0.54 + 0.18 * (seed % 1)) + seed) % 1;
        const heightScale = region === 2 ? 0.18 : 0.41 + 0.56 * lighting.surge;
        x = (u / 500 - ox + t * 0.105 * Math.sin(17 * i)) * width;
        y = (v / 250 - oy - t * (1 - t) * heightScale * (0.42 + 0.59 * (seed % 1))) * height;
        size = height * (0.004 + 0.008 * (seed % 1));
        sprite.setAlpha((1 - t) * strength);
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
