import Phaser from 'phaser';
import type { Surface } from '@/config/surfaces';
import { PARTICLE, PARTICLE_ATLAS } from '@/systems/effects/particleTextureFactory';
import { animateWing, creature, submerge } from './wildlife';
import { trails } from '@/config/trails';
import { filmImage } from '@/systems/flight/filmSprites';
import type { Light } from './light';

// A single small pool per visit. Near actors use camera space so they can
// cross a panorama seam without teleporting when the back plate changes.
export function regionalLife(scene: Phaser.Scene, world: Surface) {
  const { event, colour } = world;
  const ice = event === 'leviathan';
  const garden = event === 'garden';
  const bloom = event === 'nursery' || garden || event === 'shoal';
  const drifting = event === 'migration' || ice;
  const city = event === 'clock' || event === 'windows' || event === 'sails';
  const stone = event === 'gravity';
  const ash = event === 'embers';
  const dust = event === 'beacon';
  const count = drifting ? 3 : city ? 8 : stone || ash ? 10 : 24;
  const particles = Array.from({ length: count }, (_, i) => {
    if (drifting)
      return creature(scene, -2)
        .setFlipX(true)
        .setTint(ice ? 0x082746 : 0xb6fff2);
    if (city)
      return filmImage(scene, 1, -2)
        .setAngle(i % 2 ? -87 : 87)
        .setTint(0xffcc89);
    if (stone) return scene.add.image(0, 0, 'surface-stone').setDepth(-2).setTint(0x9b85cd);
    if (ash)
      return scene.add
        .image(0, 0, PARTICLE_ATLAS, PARTICLE.glow)
        .setBlendMode(1)
        .setDepth(-2)
        .setTint(i % 2 ? 0xffab47 : 0xff5523);
    if (garden && i % 3 === 0)
      return scene.add
        .image(0, 0, PARTICLE_ATLAS, PARTICLE.fire)
        .setDepth(5)
        .setTint(i % 2 ? 0xe5ac51 : 0xa7c773);
    return scene.add
      .image(0, 0, PARTICLE_ATLAS, dust ? PARTICLE.smoke : bloom ? PARTICLE.flare : PARTICLE.glow)
      .setDepth(bloom ? 5 : -2)
      .setBlendMode(dust ? 0 : 1)
      .setTint(dust ? 0xeac098 : bloom && i % 2 ? 0xffba8b : colour);
  });
  return (light: Light, travel: number, away: boolean) => {
    const { time: t, restored, storm, day, surge } = light;
    const { width: w, height: h } = scene.scale;
    const span = Math.min(w, h);
    particles.forEach((s, i) => {
      const visible =
        !away &&
        t > 0 &&
        i < count * (light.detail ? 1 : 0.5) * (city || bloom || drifting ? 0.43 + 0.57 * restored : 1);
      s.setVisible(visible);
      if (!visible) return;
      const seed = i * 0.618;
      const rate = drifting ? 0.023 : dust ? 0.063 : stone || ash ? 0.098 : 0.051;
      const p = Phaser.Math.Wrap(t * rate + seed + travel * (0.00004 + 0.000009 * (i % 3)), 0, 1);
      const envelope = Math.sin(Math.PI * p);
      let x = p,
        y: number,
        size: number,
        ratio = 1,
        opacity = envelope;
      if (drifting) {
        animateWing(s, t * trails[event].beat + seed);
        x = 1 - p;
        y = (ice ? 0.61 : 0.3) + 0.038 * Math.sin(t * 0.7 + i) + i * 0.041;
        size = (i ? 0.15 : 0.37) * (1 + 0.1 * Math.sin(t * 0.81));
        // Tint the submerged pod with the water column. Deeper calves
        // disappear gently into refraction instead of hitting the wave edge.
        opacity *= ice ? (0.25 + day * 0.22) * (1 - Phaser.Math.SmoothStep(y, 0.63, 0.735)) : 0.72;
        ratio = 0.625;
      } else if (city) {
        x = (i % 2 ? 0.27 : 0.76) + 0.09 * Math.sin(i * 17);
        y = 0.63 - 0.48 * p;
        if (event === 'windows') {
          x = p;
          y = 0.55 + i * 0.009;
          s.setAngle(83);
        }
        size = 0.025 + 0.01 * (i % 4);
        opacity *= 0.84;
      } else if (stone) {
        x = Phaser.Math.Wrap(0.128 + i * 0.233 + 0.06 * Math.sin(t * 0.29 + i), 0, 1);
        if (restored === 1) {
          x = 0.5 + 0.36 * Math.cos(t * 0.17 + i * 2.4);
          y = 0.46 + 0.11 * Math.sin(t * 0.17 + i * 2.4);
        } else y = 0.62 - p * 0.53;
        size = 0.025 + 0.026 * (seed % 1);
        s.setRotation(i + t * 0.48);
        opacity *= 0.56 + 0.2 * day;
      } else if (ash) {
        x = Phaser.Math.Wrap(seed + 0.06 * Math.sin(i + 3 * p) + p * (0.12 + storm * 0.16), 0, 1);
        y = 0.72 - p * (0.25 + 0.3 * (seed % 1));
        size = 0.005 + 0.008 * (seed % 1);
        opacity *= 0.34 + 0.59 * surge;
      } else if (garden && i % 3 === 0) {
        x = Phaser.Math.Wrap(seed + 0.06 * Math.sin(10 * p + i) + p * (0.18 + storm * 0.19), 0, 1);
        y = p * 0.8;
        size = 0.014 + 0.01 * (seed % 1);
        ratio = 0.14 + 0.36 * Math.abs(Math.sin(t * 1.94 + i));
        s.setRotation(Math.sin(10 * p + i) * 1.1);
        opacity *= 0.3 + 0.46 * day * light.shade;
      } else if (dust) {
        y = 0.61 + 0.052 * Math.sin(seed * 39 + t * 0.7);
        size = 0.26 + 0.12 * Math.sin(seed * 45);
        ratio = 0.36;
        opacity *= (0.18 + 0.5 * storm) * (1 - restored * 0.84);
      } else if (bloom) {
        x = Phaser.Math.Wrap(seed - p * 0.21 + Math.sin(t * 0.87 + i) * 0.04, 0, 1);
        y = p;
        size = 0.005 + 0.009 * (seed % 1);
        ratio = 0.26 + 0.4 * Math.abs(Math.sin(t * 2.7 + i));
        s.setRotation(i + t * 2);
        opacity *= 0.81;
      } else {
        // Falling stars, shards of solar frost and rising coronal loops.
        const rising = event === 'dawn';
        y = rising ? 0.47 - 0.24 * envelope : 0.14 + p * 0.49;
        x = rising ? 0.5 + Math.cos(Math.PI * p) * 0.15 : Phaser.Math.Wrap(seed + p * 0.2, 0, 1);
        size = rising ? 0.044 : 0.006;
        ratio = event === 'choir' ? 12 : 1;
        s.setRotation(-0.56);
        opacity *= rising ? 0.48 : 1 - 0.56 * day;
      }
      s.setPosition(x * w, y * h)
        .setDisplaySize(size * span, size * span * ratio)
        .setAlpha(opacity);
      if (ice) submerge(s, light, 0.25 + 0.22 * i + 0.12 * Math.sin(t * 0.7 + i));
    });
  };
}
