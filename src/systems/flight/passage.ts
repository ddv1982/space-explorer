import { fleetCatalog } from '@/config/fleetCatalog';
import { CROSSINGS } from '@/config/crossings';
import { createSeededRandom } from '@/utils/seededRandom';
import type { FlightPath } from '../../config/flightPaths';

const clamp = (t: number) => Math.min(1, Math.max(0, t));
export function ease(t: number) {
  const x = clamp(t);
  return x * x * (3 - 2 * x);
}

// Project a point moving toward the viewer at a uniform rate along the depth axis.
export function projectedSize(start: number, end: number, t: number) {
  return 1 / ((1 - t) / start + t / end);
}

export function planetOnLeft(path: FlightPath, mirrored: boolean) {
  return (path.track === 'rings') !== mirrored;
}

export function projectPassage(path: FlightPath, progress: number, mirrored: boolean, width: number, height: number) {
  const track = fleetCatalog.orbit.tracks[path.track];
  const p = clamp(progress);
  const approach = ease(p / path.closest),
    departure = ease((p - path.closest) / (1 - path.closest));
  const span = Math.min(width, height);
  const [start, near, end] = track.sizes;
  const diameter =
    span * (p < path.closest ? projectedSize(start, near, approach) : projectedSize(near, end, departure));
  const left = planetOnLeft(path, mirrored);
  const side = left ? -1 : 1;
  const inset = Math.min(width * 0.46, span * track.inset) * (0.88 + 0.12 * approach);
  const x = (left ? 0 : width) + side * (diameter * 0.5 - inset);
  const y = height * (track.y + track.travel * ease(p));
  const eclipse = path.track === 'eclipse' ? ease(p / 0.4) * (1 - ease((p - 0.55) / 0.4)) : 0;
  const shade = path.track === 'rings' ? Math.sin(p * Math.PI * 3) ** 4 * 0.38 : 0;
  const strength = (0.76 + 0.34 * approach - 0.21 * departure) * (1 - 0.82 * eclipse) * (1 - shade);
  return { x, y, diameter, side, eclipse, strength, span };
}

export const HORIZON_DIAMETER = 3072;
export function horizonKey(level: number) {
  return `horizon-${level}`;
}
export function needsHorizon(path: FlightPath, width: number, height: number, limit: number) {
  return (
    path.track === 'horizon' &&
    limit >= HORIZON_DIAMETER &&
    Math.min(width, height) * fleetCatalog.orbit.tracks.horizon.sizes[1] > 1024
  );
}

export const FLIGHT_SECONDS = 42;
export const ANOMALY_SECONDS = 18;
export function crossingPlan(seed: number, level: number) {
  const random = createSeededRandom(`uncharted-${seed}-${level}`);
  const side = random() < 0.5 ? 1 : -1;
  return [
    { start: 3, x: 0.5 + side * (0.21 + random() * 0.08), y: 0.39 + random() * 0.16 },
    { start: 16, x: 0.5 - side * (0.21 + random() * 0.08), y: 0.42 + random() * 0.14 },
    // The fold off the reef is always accessible. Other expeditions can find it early or late.
    ...(level === 5 || (level > 1 && level < CROSSINGS.length && random() < 0.18)
      ? [{ start: 28, x: 0.5 + side * 0.26, y: 0.48 }]
      : []),
  ];
}
