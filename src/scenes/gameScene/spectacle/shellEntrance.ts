import type Phaser from 'phaser';
import type { Boss } from '@/entities/enemies/Boss';
import type { EffectsManager } from '@/systems/EffectsManager';
import { ease } from '@/systems/flight/passage';
import { mixColor } from '@/utils/colorUtils';
import { combatWidth } from '@/utils/flightFrame';
import { entranceHull, onHull } from './entranceHull';
import type { LowPass } from './lowPass';

/** How far the shell stands open in each phase, before the last one breaks it. */
const OPEN = [0.1, 0.36, 0.66] as const;
const FALL_MS = 3200;

/**
 * Two halves of a golden yard close over the star, and the Architect unfolds between them. The yard is
 * scenery: it opens with every phase and breaks away in the last, when the light comes in.
 */
export function createShellEntrance(scene: Phaser.Scene, boss: Boss, ground: LowPass, effects: EffectsManager) {
  const hull = entranceHull(scene, boss);
  const { steady } = hull;
  const halves = [-1, 1].map((side) => ({
    side,
    image: scene.add
      .image(0, 0, 'boss-architect-shell')
      .setFlipX(side > 0)
      .setDepth(-5.02)
      .setVisible(false),
  }));
  let clock = 0;
  let open = 2.6;
  let falling = 0;
  let beat = 0;
  return {
    destroy: hull.destroy,
    draw(t: number, homeY: number) {
      const size = boss.hullScale;
      const wake = steady ? 1 : ease((t - 0.34) / 0.34);
      const bloom = steady ? 1 : ease((t - 0.52) / 0.36);
      const pose = {
        x: boss.x,
        y: homeY + (1 - wake) * size * 9,
        scale: size * (0.5 + 0.5 * wake),
        rotation: steady ? 0 : (1 - bloom) * 0.5,
      };
      const tint = mixColor(0xffc05a, 0xffffff, bloom);
      hull.pose(
        pose,
        [1.25 * (1 - bloom), 1.25 * (1 - bloom)],
        tint,
        ease((t - (steady ? 0 : 0.3)) / (steady ? 0.5 : 0.1))
      );
      if (steady || t < 0.3 || (t - 0.3) * 12 < beat) return;
      beat++;
      const a = beat * 2.4;
      ground.flash(...onHull(pose, Math.cos(a) * 12, Math.sin(a) * 12), 0xffd27a, size * 90, 1.6);
    },
    update(delta: number) {
      const { width, height } = scene.scale;
      const centre = combatWidth(scene.scale) / 2;
      const home = boss.homeY;
      clock += delta;
      const last = boss.phase > OPEN.length || !boss.active;
      const goal = OPEN[Math.min(boss.phase, OPEN.length) - 1];
      open += (goal - open) * (steady ? 1 : 1 - Math.exp(-delta / 520));
      if (last && !falling) {
        // The sun gets in.
        if (!steady) {
          ground.flash(centre, height * 0.4, 0xffe0a0, width, 3.4);
          for (const { side } of halves)
            effects.createExplosion(centre + side * width * 0.36, home + height * 0.1, 2.4);
        }
      }
      if (last) falling = Math.min(FALL_MS, falling + delta);
      const fall = falling / FALL_MS;
      // Wide enough that the rim leaves the view on both sides.
      const scale = (width * 0.54) / 112;
      const breathe = steady ? 0 : Math.sin(clock / 2600) * 0.012;
      for (const { side, image } of halves) {
        const away = open * 34 + (steady ? 0 : fall * 46);
        const cool = mixColor(0x94827c, 0x3a1c10, fall);
        image
          .setVisible(fall < 1)
          .setPosition(centre + side * (54 + away) * scale, home + height * 0.1 + fall * fall * height * 0.42)
          .setRotation(side * (open * 0.2 + breathe + (steady ? 0 : fall * 0.55)))
          .setScale(scale * (1 - 0.5 * fall * fall))
          .setTint(cool)
          .setAlpha(steady && last ? 1 - fall : 1 - ease((fall - 0.72) / 0.28));
        if (steady || !falling || fall >= 1 || clock < beat * 90) continue;
        beat = Math.ceil(clock / 90) + 1;
        effects.trailDamagedHull(
          image.x - side * width * 0.1,
          image.y + (((beat * 37) % 100) / 100 - 0.5) * height * 0.5
        );
      }
    },
  };
}
