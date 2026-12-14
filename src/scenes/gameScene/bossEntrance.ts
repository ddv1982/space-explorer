import { flightInset } from '@/utils/flightFrame';
import type { BossEntranceConfig } from '@/config/LevelsConfig';
import Phaser from 'phaser';
import type { Boss } from '@/entities/enemies/Boss';
import { getBackgroundMotion } from '@/config/motionSettings';
import { prefersReducedMotion } from '@/utils/device';
import { ease, type projectPassage } from '@/systems/flight/passage';
import { PARTICLE, PARTICLE_ATLAS } from '@/systems/effects/particleTextureFactory';

export function createBossEntrance(
  scene: Phaser.Scene,
  { kind, bank, bow, count }: BossEntranceConfig,
  sky: () => ReturnType<typeof projectPassage>,
  boss: Boss,
  wing: -1 | 0 | 1,
  weatherTint: number
) {
  const belt = kind === 'ice' || kind === 'belt' || kind === 'wreck' || kind === 'spiral';
  const quiet = () => getBackgroundMotion() === 'still' || prefersReducedMotion();
  let still = quiet();
  const hull = scene.add.image(0, 0, boss.texture.key);
  const colour = kind === 'glare' || kind === 'array' ? 0xffab5a : 0x88daff;
  const light = (frame: string) =>
    scene.add.image(0, 0, PARTICLE_ATLAS, frame).setBlendMode(Phaser.BlendModes.ADD).setTint(colour);
  const flare = light(PARTICLE.flare).setTint(weatherTint);
  const fleet = Array.from({ length: still ? 0 : count }, (_, i) => {
    if (kind === 'migration')
      return scene.textures.exists('passage')
        ? scene.add.image(0, 0, 'passage', '3')
        : scene.add.image(0, 0, 'transit', '0');
    if (kind === 'choir') return scene.add.image(0, 0, 'fighter-texture');
    if (kind === 'array') return scene.add.image(0, 0, 'mechanisms', '3').setTint(0xffcf73);
    if (kind === 'wreck' && i < 2) return scene.add.image(0, 0, 'frontier', '1').setTint(0x958a86);
    if (kind === 'ice') return scene.add.image(0, 0, 'transit', '3').setTint(0x99deff);
    return scene.add.image(0, 0, 'asteroid-texture', String(i % 4)).setTint(0x958a86);
  });
  const jets = [-1, 1].map(() => light(PARTICLE.glow).setOrigin(0.5, 0.8));
  const objects = [hull, flare, ...jets, ...fleet];
  for (const image of objects) image.setVisible(false);
  return {
    destroy() {
      for (const image of objects) image.destroy();
    },
    draw(t: number, homeY: number) {
      still ||= quiet();
      const { x, y, diameter, span, side } = sky();
      const { width: w, height: h } = scene.scale;
      const origin = -flightInset(scene.scale);
      const r = diameter / 2;
      // Start inside the opaque disc. Move tangent to its visible shoulder, then clear the front rings.
      const shoulder = Phaser.Math.Clamp(y - r * 0.61, h * 0.29, h * 0.6);
      const lipY = Math.max(y - r * 0.9, shoulder + wing * Math.min(42, r * 0.18));
      const lipX = x - side * Math.sqrt(Math.max(0, r * r - (lipY - y) ** 2));
      const launch = ease(t / 0.47);
      const coast = ease((t - 0.23) / 0.77);
      const arc = Math.sin(coast * Math.PI);
      const startX = belt ? origin + w * (0.5 + 0.24 * side) : lipX + side * (42 - launch * Math.min(148, span * 0.36));
      const startY = belt ? h * 0.34 : lipY;
      const dx = (wing * 0.18 + (kind === 'slingshot' ? side * 0.26 : 0)) * arc * span;
      const px = still
        ? boss.x
        : Phaser.Math.Clamp(Phaser.Math.Linear(startX, boss.x, coast) - dx, origin + 32, origin + w - 32);
      const py = still
        ? homeY
        : Math.max(homeY, Phaser.Math.Linear(startY, homeY, coast) + bow * (wing || 1) * span * arc);
      const depth = !belt && !still && t < 0.39 ? -19 : -5;
      // Crossing the limb changes depth only once. Avoid sorting the scene on every frame.
      if (hull.depth !== depth) {
        hull.setDepth(depth);
        flare.setDepth(depth + 0.01);
        for (const jet of jets) jet.setDepth(depth - 0.01);
        for (const prop of fleet) prop.setDepth(depth + 0.02);
      }
      const size =
        boss.hullScale * (still ? 1 : 0.35 + 0.65 * ease((t - 0.06) / 0.94) + 0.16 * Math.sin(ease(t) * Math.PI));
      const shade = Math.round(54 + 201 * ease((t - (kind === 'eclipse' ? 0.42 : 0)) / 0.58));
      hull
        .setVisible(true)
        .setPosition(px, py)
        .setScale(size)
        .setRotation(still ? 0 : bank * (wing || side) * (1 - ease(t)))
        .setTint(shade * 0x010101)
        .setAlpha(ease(t / 0.18));
      const flash = still ? 0 : Math.sin(Math.PI * ease((t - 0.15) / 0.56));
      flare
        .setVisible(flash > 0)
        .setPosition(px, py - 10 * size)
        .setDisplaySize((158 + 300 * flash) * size, 72 * size)
        .setAlpha(0.82 * flash);
      // Twin exhaust follows the bank, then tapers into the live rig's braking glow.
      const angle = hull.rotation;
      for (const [i, jet] of jets.entries()) {
        const u = (i ? 1 : -1) * 15 * size,
          v = -14 * size;
        jet
          .setVisible(!still)
          .setRotation(angle)
          .setPosition(px + u * Math.cos(angle) - v * Math.sin(angle), py + u * Math.sin(angle) + v * Math.cos(angle))
          .setDisplaySize(36 * size, (40 + 100 * arc) * size)
          .setAlpha(0.82 * ease(t * 5) * ease((1 - t) * 5));
      }
      const alpha = ease(t * 7) * ease((0.92 - t) * 3);
      for (const [i, prop] of fleet.entries()) {
        prop.setVisible(!still).setAlpha(alpha);
        const sign = i % 2 ? 1 : -1;
        if (kind === 'array') {
          const angle = (i * Math.PI) / 4 + coast * 1.6;
          const radius = (24 + arc * 48) * size;
          prop
            .setPosition(px + radius * Math.cos(angle), py + radius * Math.sin(angle))
            .setRotation(angle + Math.PI / 2)
            .setScale(size * 0.82);
          continue;
        }
        if (kind === 'choir' || kind === 'migration') {
          const spanX = sign * (i + 2) * (12 + coast * span * 0.12);
          prop
            .setPosition(px + spanX, py + size * 24 + i * 12)
            .setRotation(sign * coast)
            .setDisplaySize(kind === 'choir' ? 22 : 96, kind === 'choir' ? 22 : 96);
          continue;
        }
        const a = i * 2.4 + (kind === 'spiral' ? 3 : 0.36) * launch;
        const spread = (0.06 + (i % 4) * 0.034 + ease((t - 0.18) / 0.77) * 0.51) * span;
        prop
          .setPosition(startX + Math.cos(a) * spread, startY + Math.sin(a) * spread * 0.65)
          .setRotation(a + t * (i % 2 ? 2 : -2))
          .setScale((0.28 + (i % 5) * 0.21) * (1 + launch));
      }
    },
  };
}
