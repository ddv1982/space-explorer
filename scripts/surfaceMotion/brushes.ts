import { clamp, smooth } from '../worldBake';

// Each world travels with a single lossless atlas. Rows are in landing order.
// Left RGB = velocity and signed radiance (negative for water). Right RGB =
// stream coverage, distance along the channel, spray. Paint in 500×250 units.
export const width = 512;
export const height = width / 2;
const scale = 500 / width;

export function brushes() {
  const shore = new Float32Array(width);
  const values = new Float32Array(width * height * 6);
  function ellipse(
    x: number,
    y: number,
    w: number,
    h: number,
    paint: (i: number, a: number, u: number, v: number) => void
  ) {
    for (let j = Math.max(0, Math.floor((y - h) / scale)); j < Math.min(height, (y + h) / scale); j++) {
      const v = ((j + 0.5) * scale - y) / h;
      for (let k = Math.max(0, Math.floor((x - w) / scale)); k < Math.min(width, (x + w) / scale); k++) {
        const u = ((k + 0.5) * scale - x) / w;
        const a = 1 - u * u - v * v;
        if (a > 0) paint((j * width + k) * 6, smooth(a), u, v);
      }
    }
  }
  function wind(x: number, y: number, w: number, h: number, vx: number, vy: number, light = 0) {
    ellipse(x, y, w, h, (i, a) => {
      values[i] += vx * a;
      values[i + 1] += vy * a;
      values[i + 2] += light * a;
    });
  }
  function glow(x: number, y: number, w: number, h: number, power = 1) {
    wind(x, y, w, h, 0, 0, power);
  }
  function vortex(x: number, y: number, w: number, h: number) {
    ellipse(x, y, w, h, (i, a, u, v) => {
      values[i] += v * a * 3;
      values[i + 1] -= u * a * 1.6;
      values[i + 2] += a * 0.58;
    });
  }
  function mist(x: number, y: number, w: number, h: number, opacity = 1) {
    ellipse(x, y, w, h, (i, a) => {
      values[i + 5] += a * opacity;
    });
  }
  function sea(y: number, strength = 1, slope = 0) {
    for (let k = 0; k < width; k++) {
      const edge = y + slope * Math.max(0, 150 - k * scale);
      shore[k] = edge / 250;
      for (let j = 0; j < height; j++)
        values[(j * width + k) * 6 + 2] -= strength * smooth(clamp((j * scale - edge) / 9));
    }
  }
  // Stroke paths with overlapping soft discs. Store distance separately
  // of intensity so highlights travel through bends and down successive ledges.
  function channel(radius: number, ...points: [number, number][]) {
    stroke(radius, points, 0);
  }
  function stroke(radius: number, points: [number, number][], fallScale: number) {
    let distance = 0;
    for (let j = 1; j < points.length; j++) {
      const [x, y] = points[j - 1],
        dx = points[j][0] - x,
        dy = points[j][1] - y;
      const length = Math.hypot(dx, dy);
      for (let s = 0; s < length; s += 0.5) {
        ellipse(x + (dx * s) / length, y + (dy * s) / length, radius, radius, (i, a) => {
          if (a <= values[i + 3]) return;
          values[i + 3] = a;
          // Premultiply for interpolation at narrow channel edges.
          // Equal time intervals spread apart as falling water accelerates.
          const phase = fallScale ? fallScale * Math.sqrt(55 * (distance + s)) : distance + s;
          values[i + 4] = (a * phase) / 255;
        });
      }
      distance += length;
    }
  }
  function falls(...ledges: [x: number, top: number, bottom: number, width: number, offset?: number][]) {
    for (const [x, y, end, w, dx = 0] of ledges) {
      const lanes = Math.ceil(w / 4);
      for (let j = 0; j < lanes; j++) {
        const u = x + w * ((j + 0.5) / lanes - 0.5);
        stroke(
          Math.max(1.7, w / lanes),
          [
            [u, y],
            [u + dx * 0.7, y + (end - y) * 0.4],
            [u + dx, end],
          ],
          // Vary travel time across the lip without shearing lanes over time.
          1 + 0.09 * Math.sin(u * 1.7 + y)
        );
      }
      // Spread spray along the surface only where a cascade lands in a pool.
      const pool = shore[Math.floor((x + dx) / scale)] * 250;
      if (pool && Math.abs(pool - end) < 9) mist(x + dx, pool + 3, w * 1.6 + 7, 9, 0.75);
      mist(x + dx, end, w * 1.25 + 4, Math.min(11, 2 + (end - y) * 0.15));
    }
  }
  return { values, shore, wind, glow, vortex, sea, falls, channel, mist };
}
