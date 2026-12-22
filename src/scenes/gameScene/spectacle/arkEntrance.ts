import Phaser from 'phaser';
import type { Boss } from '@/entities/enemies/Boss';
import { PARTICLE, PARTICLE_ATLAS } from '@/systems/effects/particleTextureFactory';
import type { EffectsManager } from '@/systems/EffectsManager';
import { ease } from '@/systems/flight/passage';
import { mixColor } from '@/utils/colorUtils';
import { entranceHull, onHull } from './entranceHull';
import type { LowPass } from './lowPass';

/** Lamps along both edges of both decks, bow first, in model units. */
const ROWS = 7;
const EDGES = [-38, -28.6, 28.6, 38] as const;
/** The great lamp lights last. */
const LAMP = 0.7;

/** A piece of the night moves. Then its running lights come on, row by row, and show how long it is. */
export function createArkEntrance(scene: Phaser.Scene, boss: Boss, ground: LowPass, effects: EffectsManager) {
  const hull = entranceHull(scene, boss);
  const { steady } = hull;
  const lamps = Array.from({ length: steady ? 0 : ROWS * EDGES.length }, () =>
    scene.add
      .image(0, 0, PARTICLE_ATLAS, PARTICLE.glow)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(0xffc468)
      .setDepth(-4.9)
      .setVisible(false)
  );
  let lit = 0;
  return {
    destroy() {
      hull.destroy();
      for (const lamp of lamps) lamp.destroy();
    },
    draw(t: number, homeY: number) {
      const size = boss.hullScale;
      const glide = steady ? 1 : ease(t / 0.74);
      const reveal = steady ? 1 : ease((t - LAMP) / 0.16);
      const pose = { x: boss.x, y: homeY - (1 - glide) * size * 78, scale: size * (1.14 - 0.14 * glide), rotation: 0 };
      hull.pose(pose, [0, 0], mixColor(0x0a0d1c, 0xffffff, reveal), steady ? ease(t * 2) : ease(t / 0.1));
      if (steady) return;
      const rows = Math.floor(ease((t - 0.2) / 0.48) * ROWS + 0.001);
      for (const [i, lamp] of lamps.entries()) {
        const row = Math.floor(i / EDGES.length);
        const [x, y] = onHull(pose, EDGES[i % EDGES.length], 23 - row * 6);
        lamp
          .setVisible(row < rows)
          .setPosition(x, y)
          .setDisplaySize(size * 9, size * 9)
          .setAlpha(0.9 * (1 - 0.75 * reveal));
      }
      if (rows > lit) {
        lit = rows;
        for (const side of [-1, 1]) ground.flash(...onHull(pose, side * 33, 29 - rows * 6), 0xffb85c, size * 34, 0.9);
      }
      if (lit > ROWS || t < LAMP) return;
      lit = ROWS + 1;
      ground.flash(pose.x, pose.y, 0xffe0a0, size * 150, 2.2);
      for (const side of [-1, 1]) effects.createSparkBurst(...onHull(pose, side * 20, 4));
    },
  };
}
