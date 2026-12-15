import { createSeededRandom } from '@/utils/seededRandom';
import { landings } from '@/config/regions';
import { surfaces, type Surface } from '@/config/surfaces';
import { route } from './survey';

export const siteSizes = [150, 183, 220, 82, 80, 113, 102];
const profiles = new WeakMap<Surface, ReturnType<typeof profile>>();
function profile(world: Surface) {
  const level = surfaces.indexOf(world) + 1;
  const scale = (world.vehicle === 'Skimming' ? 0.28 : 1) * world.relief;
  const phase = level * 3.13;
  function natural(x: number) {
    return (
      scale *
      (39 * Math.sin(x * 0.0057 + phase) +
        15 * Math.sin(x * 0.01212 + world.gravity) +
        6 * Math.cos(x * 0.0203 + phase) +
        23 * Math.sin(x * 0.0014 - phase))
    );
  }
  const pads = route(level).map((x, i) => ({ x, r: siteSizes[i] * 0.56, y: natural(x) }));
  for (const landing of landings) pads.push({ x: landing - 91, r: 190, y: natural(landing) });
  // The positions are independent of camera size and rendering quality.
  const rand = createSeededRandom(world.title),
    plants = [];
  for (let x = -2900; x < 17400; x += 280 + rand() * 570) {
    if (pads.every((p) => Math.abs(p.x - x) > p.r + 250)) {
      const size = 56 + rand() ** 2 * 137;
      plants.push({ x, size });
      pads.push({ x, r: size * 0.43, y: natural(x) });
    }
  }
  function sample(x: number) {
    let y = natural(x);
    for (const p of pads) {
      const t = (Math.abs(x - p.x) - p.r) / 175;
      if (t <= 0) return p.y;
      if (t < 1) y = p.y + (y - p.y) * t * t * (3 - 2 * t);
    }
    return y;
  }
  return { sample, plants };
}

/** The mesh, fallback, foundations and suspension sample this same continuous profile. */
function getProfile(world: Surface) {
  let height = profiles.get(world);
  if (!height) {
    height = profile(world);
    profiles.set(world, height);
  }
  return height;
}

export function terrain(world: Surface, x: number) {
  return getProfile(world).sample(x);
}
export function scenery(world: Surface) {
  return getProfile(world).plants;
}
