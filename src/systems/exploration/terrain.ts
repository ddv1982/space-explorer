import { trails } from '@/config/trails';
import { createSeededRandom } from '@/utils/seededRandom';
import { surfaces, type Surface } from '@/config/surfaces';
import { circumference, landings, longitude, offsetTo, route } from './survey';

export const siteSizes = [150, 183, 220, 82, 80, 113, 102];
const profiles = new WeakMap<Surface, ReturnType<typeof profile>>();
function profile(world: Surface) {
  const level = surfaces.indexOf(world) + 1;
  const scale = (world.vehicle === 'Skimming' ? 0.28 : 1) * world.relief;
  const phase = level * 3.13;
  // Integer harmonics meet with a common slope at the date line.
  function natural(x: number) {
    const a = x * ((2 * Math.PI) / circumference);
    return (
      scale *
      (39 * Math.sin(a * 19 + phase) +
        15 * Math.sin(a * 40 + world.gravity) +
        6 * Math.cos(a * 66 + phase) +
        23 * Math.sin(a * 5 - phase))
    );
  }
  const pads = route(level).map((x, i) => ({ x, r: siteSizes[i] * 0.56, y: natural(x) }));
  for (const landing of landings) pads.push({ x: landing - 91, r: 190, y: natural(landing) });
  // The positions are independent of camera size and rendering quality.
  const rand = createSeededRandom(world.title),
    plants = [];
  for (let x = -2900; x < 17280; x += 280 + rand() * 570) {
    if (pads.every((p) => Math.abs(offsetTo(x, p.x)) > p.r + 250)) {
      const size = 56 + rand() ** 2 * 137;
      plants.push({ x, size });
      pads.push({ x, r: size * 0.43, y: natural(x) });
    }
  }
  function sample(x: number) {
    let y = natural(x);
    for (const p of pads) {
      const t = (Math.abs(offsetTo(x, p.x)) - p.r) / 175;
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
  return getProfile(world).sample(longitude(x));
}
// The viaduct eases into the main road at both ends. Physics and
// the visible road sample the same raised profile.
export function deckHeight(world: Surface, x: number) {
  const [a, b] = trails[world.event].forks;
  const u = Math.min(1, Math.max(0, Math.min(x - a, b - x) / 650));
  return u * u * (3 - 2 * u) * (88 + 12 * Math.sin((x - a) * 0.008));
}
export function scenery(world: Surface) {
  return getProfile(world).plants;
}
