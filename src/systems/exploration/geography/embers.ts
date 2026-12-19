import { ventPositions } from '@/config/vents';
import { ease } from '../../flight/passage';
import type { LocalForces } from '../forces';

// From either pad, open over 205 units before the first valley landmark.
export function canyon(x: number) {
  return x < 3200 ? ease((x - 620) / 260) * ease((2095 - x) / 205) : ease((5860 - x) / 260) * ease((x - 4395) / 205);
}

export function channel(x: number) {
  return ease(
    (178 - Math.min(Math.abs(x - ventPositions[0]), Math.abs(x - ventPositions[1]), Math.abs(x - ventPositions[2]))) /
      135
  );
}

export function thermal(
  field: LocalForces,
  x: number,
  speed: number,
  coasting: boolean,
  brake: boolean,
  clearance: number,
  vertical: number
) {
  if (brake || !speed) return;
  const heat = channel(x) * ease(Math.abs(speed) / 80);
  if (!heat) return;
  // The column spreads as it climbs. Drag against rising tracks limits
  // their ascent, and catches a descending chassis without pinning it.
  const push = (coasting ? 2.1 : 1.26) - Math.max(0, clearance) * 0.016 - vertical * 0.008;
  field.weight -= heat * Math.max(0, Math.min(2.2, push));
  if (coasting) field.drag -= 0.94 * ease(heat * 2.8);
}
