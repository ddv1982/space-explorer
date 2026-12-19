import type { Trail } from '@/config/trails';
import { type Mineral, type Surface, surfaces } from '@/config/surfaces';
import { regions, type Region } from '@/config/regions';
import { createSeededRandom } from '@/utils/seededRandom';

export const landings = [0, 6100, 11800] as const;

// Ten terrain strips close the route. Positions stay bounded even on long drives.
export const circumference = 20480;
export const westEdge = -3072;
export const extent = westEdge + circumference;
export const crossings = [5100, 10800, extent] as const;
export const regionAt = (x: number): Region => (x < crossings[0] ? 0 : x < crossings[1] ? 1 : 2);
export function longitude(x: number) {
  const wrapped = x - circumference * Math.floor((x - westEdge) / circumference);
  // A tiny step west can round up to the exclusive end of the last terrain strip.
  return wrapped >= extent ? westEdge : wrapped;
}
export function offsetTo(from: number, to: number) {
  const d = to - from;
  return d - circumference * Math.round(d / circumference);
}

// Camera framing follows the closest pad, even across a region boundary.
// At the midpoint both pads are well outside the framing radius.
export function nearestLanding(x: number) {
  let nearest = 0;
  for (let i = 1; i < landings.length; i++)
    if (Math.abs(offsetTo(x, landings[i])) < Math.abs(offsetTo(x, landings[nearest]))) nearest = i;
  return nearest;
}

// Atlas previews use the first landing. Live visits remember which edge
// the pilot entered, even when a step involves turning back.
export function stepPosition(plan: Trail, centre: number, index: number, from: number, approach = 0) {
  const [offset, action] = plan.steps[index];
  const direction = approach || Math.sign(offsetTo(from, centre)) || 1;
  return centre + (action === 'note' ? offset : direction * offset);
}

export const onDeck = (plan: Trail, x: number) => plan.path === 'bridge' && x >= plan.span[0] && x <= plan.span[1];
export const arrivalHour = (level: number) => 10 + (level % 5);
export function habitat(plan: Trail, hour: number) {
  return plan.encounter === 'nocturnal' ? plan.habitat : plan.habitat + Math.sin(((hour - 6) * Math.PI) / 12) * 195;
}

export function route(level: number) {
  const random = createSeededRandom('expedition-' + level);
  // Three histories, two mineral seams, the weather front and a hidden place.
  const west = -1650 - Math.round(random() * 1050);
  return [
    720 + Math.round(random() * 430),
    6900 + Math.round(random() * 810),
    12200 + Math.round(random() * 1550),
    west,
    3100 + Math.round(random() * 1500),
    8450 + Math.round(random() * 560),
    14900 + Math.round(random() * 740),
  ];
}

export function cargo(book: number[]) {
  const counts: Record<Mineral, number> = { Cryonite: 0, Solarite: 0, Titanium: 0, Resonance: 0, Circuits: 0 };
  surfaces.forEach((world, i) =>
    world.samples.forEach((sample, j) => {
      if (book[i] & (8 << j)) counts[sample]++;
    })
  );
  return counts;
}

export function siteName(world: Surface, i: number) {
  if (i >= 5) return regions[world.event][i - 2];
  return i < 3 ? world.names[i] : world.samples[i - 3];
}

/** Optional sweeps point to the nearest unvisited place in either direction. */
export function target(points: number[], x: number, mask: number) {
  let nearest = -1;
  for (let i = 0; i < points.length; i++) {
    if (mask & (1 << i)) continue;
    if (nearest < 0 || Math.abs(offsetTo(x, points[i])) < Math.abs(offsetTo(x, points[nearest]))) nearest = i;
  }
  return nearest;
}

export function sequence(level: number) {
  const random = createSeededRandom('song-' + level);
  const first = Math.floor(random() * 3);
  const second = (first + 1 + Math.floor(random() * 2)) % 3;
  return [first, second, 3 - first - second, level % 3];
}
