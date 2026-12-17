import { trails } from '@/config/trails';
import { createSeededRandom } from '@/utils/seededRandom';
import { surfaces, type Surface } from '@/config/surfaces';
import { westEdge, circumference, landings, longitude, offsetTo, route } from './survey';

export const siteSizes = [150, 183, 220, 82, 80, 113, 102];
const profiles = new WeakMap<Surface, ReturnType<typeof profile>>();
function profile(world: Surface) {
  const level = surfaces.indexOf(world) + 1;
  const scale = (world.vehicle === 'Skimming' ? 0.28 : 1) * world.relief;
  const phase = level * 3.13;
  const { crests, verge } = trails[world.event];
  // Integer harmonics meet with a common slope at the date line.
  function natural(x: number) {
    const a = x * ((2 * Math.PI) / circumference);
    let rise = 0;
    for (let i = 0; i < crests.length; i++) {
      const crest = crests[i];
      const u = (x - crest[0]) / crest[2];
      if (Math.abs(u) < 1) rise += crest[1] * (0.5 + 0.5 * Math.cos(Math.PI * u));
    }
    return (
      rise +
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
    plants: { x: number; size: number; tile: number }[] = [];
  for (let x = -2900; x < 17280; x += 280 + rand() * 570) {
    if (
      crests.every(([centre, , span]) => Math.abs(x - centre) > span + 155) &&
      pads.every((p) => Math.abs(offsetTo(x, p.x)) > p.r + 250)
    ) {
      const size = 56 + rand() ** 2 * 137;
      // Keep every original foundation and random draw so both vehicle
      // physics and the terrain silhouette stay identical across saves.
      if (verge !== undefined && (!plants.length || x - plants[plants.length - 1].x > 2700))
        plants.push({ x, size: Math.min(size, world.vehicle === 'Skimming' ? 105 : 152), tile: verge });
      pads.push({ x, r: size * 0.43, y: natural(x) });
    }
  }
  // Include the complete blend skirt in every overlapping band, even
  // across the date line. Preserve pad order for overlapping foundations.
  const span = circumference / 32;
  const bands = Array.from({ length: 32 }, (_, i) => {
    const centre = westEdge + (i + 0.5) * span;
    return pads.filter((p) => Math.abs(offsetTo(centre, p.x)) < span / 2 + p.r + 175);
  });
  function sample(x: number) {
    let y = natural(x);
    for (const p of bands[Math.floor((x - westEdge) / span)]) {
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

// Three counterweights rise out of the Gearhaven viaduct. Smooth ramps
// join the moving tops to the fixed road at either end of each platform.
export const counterweights = [-600, 0, 600];
export function platformWeight(dx: number) {
  const t = Math.max(0, Math.min(1, (255 - Math.abs(dx)) / 156));
  return t * t * (3 - 2 * t);
}
export function platformHeight(x: number, time: number, wheels?: number) {
  const [a, b] = trails.clock.forks;
  const offset = x - (a + b) * 0.5;
  for (const centre of counterweights) {
    const distance = Math.abs(offset - centre);
    if (distance >= 255) continue;
    const load = wheels === undefined ? 0 : platformWeight(wheels - (a + b) * 0.5 - centre);
    return (31 + 28 * Math.sin(time * 1.6 + centre * 0.004)) * (1 - 0.24 * load) * platformWeight(distance);
  }
  return 0;
}
