import { type Mineral, type Surface, surfaces } from '@/config/surfaces';
import { createSeededRandom } from '@/utils/seededRandom';

export const extent = 16800;
export function route(level: number) {
  const random = createSeededRandom('expedition-' + level);
  // Landing, two survey stations and a final instrument. Samples lie off the direct route.
  const west = -1650 - Math.round(random() * 1050);
  return [
    720 + Math.round(random() * 430),
    6250 + Math.round(random() * 1650),
    12200 + Math.round(random() * 1550),
    west,
    3100 + Math.round(random() * 1500),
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
  return i < 3 ? world.names[i] : world.samples[i - 3];
}

/** Select the closest unvisited point. The relay needs the other two observations. */
export function target(points: number[], x: number, mask: number) {
  let nearest = -1;
  for (let i = 0; i < points.length; i++) {
    if (mask & (1 << i) || (i === 2 && (mask & 3) !== 3)) continue;
    if (nearest < 0 || Math.abs(x - points[i]) < Math.abs(x - points[nearest])) nearest = i;
  }
  return nearest;
}

export function sequence(level: number) {
  const random = createSeededRandom('song-' + level);
  const first = Math.floor(random() * 3);
  const second = (first + 1 + Math.floor(random() * 2)) % 3;
  return [first, second, 3 - first - second, level % 3];
}
