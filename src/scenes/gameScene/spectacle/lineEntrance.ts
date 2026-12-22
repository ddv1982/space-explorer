import type Phaser from 'phaser';
import type { Boss } from '@/entities/enemies/Boss';
import type { EffectsManager } from '@/systems/EffectsManager';
import { ease } from '@/systems/flight/passage';
import { createSeededRandom } from '@/utils/seededRandom';
import { entranceHull, onHull } from './entranceHull';
import type { LowPass } from './lowPass';

/** The four reels, in model units. */
const REELS = [
  [-19, -14.7],
  [19, -14.7],
  [-29.4, 2],
  [29.4, 2],
] as const;
const FLIGHT_MS = 300;

/**
 * Four harpoon lines cross the sky and bite into the animal below. The hull winds itself down them, and
 * keeps them out for the whole fight.
 */
export function createLineEntrance(scene: Phaser.Scene, boss: Boss, ground: LowPass, effects: EffectsManager) {
  const hull = entranceHull(scene, boss);
  const { steady } = hull;
  const random = createSeededRandom('lines');
  const ink = scene.add.graphics().setDepth(-5.01);
  const lines = REELS.map((reel, i) => ({ reel, x: 0, y: 0, age: -180 * i, struck: false, aimed: false }));
  let pose = { x: boss.x, y: -400, scale: boss.hullScale, rotation: 0 };
  let arriving = true;
  let travel = ground.travel;
  let slack = 0;

  function aim(line: (typeof lines)[number], delay = 0) {
    const { width, height } = scene.scale;
    const side = Math.sign(line.reel[0]);
    line.x = boss.x + side * Math.min(width * 0.3, boss.hullScale * 30) * (0.35 + 0.9 * random());
    line.y = height * (0.5 + 0.22 * random());
    line.age = -delay;
    line.struck = false;
    line.aimed = true;
  }

  return {
    destroy() {
      hull.destroy();
      arriving = false;
    },
    draw(t: number, homeY: number) {
      const size = boss.hullScale;
      const down = steady ? 1 : ease((t - 0.3) / 0.54);
      const open = steady ? 1 : ease((t - 0.66) / 0.28);
      const sway = steady ? 0 : Math.sin(t * 11) * (1 - down) * 0.05;
      pose = { x: boss.x + sway * size * 60, y: homeY - (1 - down) * size * 74, scale: size, rotation: sway };
      hull.pose(pose, [0.62 * (1 - open), 0.62 * (1 - open)], 0xffffff, steady ? ease(t * 2) : 1);
    },
    /** Runs until the scene ends. The lines scroll with what they hold, then let go and are fired again. */
    update(delta: number) {
      ink.clear();
      const step = ground.travel - travel;
      travel = ground.travel;
      if (steady) return;
      if (!arriving) pose = { x: boss.x, y: boss.y, scale: boss.hullScale, rotation: boss.rotation };
      if (!boss.active) slack += delta / 700;
      if (slack >= 1) return;
      const wide = arriving ? 2.8 : 1.4;
      for (const line of lines) {
        const wing = line.reel[0] < 0 ? boss.driveLost : boss.batteryLost;
        if (!line.aimed) aim(line, -line.age);
        line.age += delta;
        line.y += step;
        if (line.age < 0 || (wing && !arriving)) continue;
        const [x, y] = onHull(pose, line.reel[0], line.reel[1]);
        const out = Math.min(1, line.age / FLIGHT_MS);
        const tipX = x + (line.x - x) * out;
        const tipY = y + (line.y - y) * out;
        if (out === 1 && !line.struck) {
          line.struck = true;
          ground.flash(line.x, line.y, 0x7dffd6, boss.hullScale * 26, 1.2);
          if (arriving) effects.createSparkBurst(line.x, line.y);
        }
        const alpha = (arriving ? 0.9 : 0.36) * (1 - slack);
        ink.lineStyle(wide + 2, 0x06201c, alpha).lineBetween(x + 1, y + 2, tipX + 1, tipY + 2);
        ink.lineStyle(wide, 0x9fd8c4, alpha).lineBetween(x, y, tipX, tipY);
        ink.fillStyle(0xd8fff0, alpha).fillCircle(tipX, tipY, wide + 1.4);
        if (line.y > scene.scale.height * 0.86) aim(line, 500 + 900 * random());
      }
    },
  };
}
