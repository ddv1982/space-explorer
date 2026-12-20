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
  const travel = ease(p);
  const portrait = path.track === 'horizon' ? ease((1.45 - width / height) / 0.8) : 0;
  const [start, end] = track.sizes;
  const maxInset = Math.min(width * 0.46, span * track.inset);
  // Brake into orbit. Pure perspective saves almost all the growth for the
  // very end. Let the planet gain scale sooner as the camera clears the belt.
  const approachZoom = 0.46 * (start + (end - start) * travel) + 0.54 * projectedSize(start, end, travel);
  let diameter = span * approachZoom;
  let inset = maxInset * (1 - (1 - track.entry + portrait * 0.1) * (1 - travel));
  let y = height * (track.y + track.travel * travel - portrait * (0.22 - 0.05 * travel));
  // Even switching from Still (0.49) to Glide at launch cannot pass 0.82
  // before the last cover window ends at 61 of 97 travel seconds.
  if (path.cover) {
    const [far, near, exit, top, dy] = path.cover;
    const hold = 1 - ease((p - 0.82) / 0.18);
    const size = p < path.closest ? projectedSize(far, near, approach) : projectedSize(near, exit, departure);
    diameter = hold * span * size + (1 - hold) * diameter;
    inset = hold * maxInset * (0.88 + 0.12 * approach) + (1 - hold) * inset;
    y = hold * height * (top + dy * travel) + (1 - hold) * y;
  } else {
    // Let the larger opening frame dissolve into the unmodified orbital
    // approach. A narrow display needs more of the planet at first sight.
    const opening = track.opening;
    const weight = (0.7 + 0.15 * ease((1 - width / height) * 2)) * (1 - ease((p - 0.27) / 0.69));
    const size = projectedSize(opening.sizes[0], opening.sizes[1], travel);
    diameter += weight * (span * size - diameter);
    inset += weight * maxInset * (opening.entry - track.entry) * (1 - travel);
    y += weight * height * (opening.y - track.y + (opening.travel - track.travel) * travel);
  }
  const left = planetOnLeft(path, mirrored);
  const side = left ? -1 : 1;
  const x = (left ? 0 : width) + side * (diameter * 0.5 - inset);
  // Keep the grazing sun on the planetary limb. It rounds the shoulder at
  // closest approach, then settles on the exact bearing used by the crossing.
  const sweep = path.cover ? 0 : 0.23 * (1 - approach) - 0.31 * (approach - departure);
  const c = Math.cos(sweep),
    s = Math.sin(sweep);
  const sunX = 0.432 * c - 0.25 * s;
  const sunY = 0.25 * c + 0.432 * s;
  const eclipse = path.track === 'eclipse' ? ease(p / 0.4) * (1 - ease((p - 0.55) / 0.4)) : 0;
  const shade = path.track === 'rings' ? Math.sin(p * Math.PI * 3) ** 4 * 0.38 : 0;
  const strength = (0.76 + 0.34 * approach - 0.21 * departure) * (1 - 0.82 * eclipse) * (1 - shade);
  return { x, y, diameter, side, eclipse, strength, span, sunX, sunY };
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
