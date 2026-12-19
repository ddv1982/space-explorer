import type { Trail } from '@/config/trails';
import { ease } from '../../flight/passage';

// Gradual approaches meet both the adjoining road and the flat tops
// with zero slope. Overlap the shelves to build stairs and terraces.
export function elevation(shelves: Trail['shelves'], x: number, hills: number) {
  let total = 0;
  for (const [a, b, c, d, height, damping = 0] of shelves) {
    if (x <= a || x >= d) continue;
    const weight = ease(Math.min((x - a) / (b - a), (d - x) / (d - c)));
    hills *= 1 - damping * weight;
    total += height * weight;
  }
  return hills + total;
}
