import { randomFromState } from '../../utils/seededRandom';

/**
 * Fire and smoke with structure. Every puff is painted once, pixel by pixel, so an explosion shows torn
 * filaments, dark folds and a lit side instead of a stack of soft discs.
 */
type Pixel = (u: number, v: number) => readonly [light: number, alpha: number];

function turbulence(seed: number) {
  const random = randomFromState(seed);
  const lattice = Float32Array.from({ length: 1024 }, random);
  const at = (i: number, j: number) => lattice[(Math.imul(i, 57) + Math.imul(j, 131)) & 1023];
  const noise = (x: number, y: number) => {
    const i = Math.floor(x),
      j = Math.floor(y);
    let s = x - i,
      t = y - j;
    s *= s * (3 - 2 * s);
    t *= t * (3 - 2 * t);
    const top = at(i, j) + (at(i + 1, j) - at(i, j)) * s;
    const bottom = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * s;
    return top + (bottom - top) * t;
  };
  /** Cauliflower folds: rounded lobes that meet in sharp creases. */
  return (x: number, y: number) => {
    let sum = 0,
      gain = 0.54;
    for (let octave = 0; octave < 4; octave++) {
      sum += gain * (1 - Math.abs(2 * noise(x, y) - 1));
      // Turn each octave, or the lattice shows as a weave.
      const turned = 1.62 * x - 1.22 * y + 7.1;
      y = 1.22 * x + 1.62 * y + 3.7;
      x = turned;
      gain *= 0.5;
    }
    return sum;
  };
}

const clamp = (value: number) => Math.min(1, Math.max(0, value));

function plot(context: CanvasRenderingContext2D, size: number, pixel: Pixel) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const target = canvas.getContext('2d');
  if (!target) return;
  const image = target.createImageData(size, size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const [light, alpha] = pixel(((x + 0.5) / size) * 2 - 1, ((y + 0.5) / size) * 2 - 1);
      const i = (y * size + x) * 4;
      image.data[i] = image.data[i + 1] = image.data[i + 2] = 255 * clamp(light);
      image.data[i + 3] = 255 * clamp(alpha);
    }
  target.putImageData(image, 0, 0);
  context.drawImage(canvas, 0, 0);
}

/** A ragged mass: 1 deep inside, 0 past an edge that the folds push in and out. */
function mass(fold: ReturnType<typeof turbulence>, u: number, v: number) {
  const r = Math.hypot(u, v);
  const lobes = fold(u * 1.5 + 5, v * 1.5 + 9);
  return clamp((0.34 + 0.86 * lobes - r) * 2.1) * clamp((1 - r) * 5);
}

export function paintBlast(seed: number) {
  const fold = turbulence(seed);
  return (context: CanvasRenderingContext2D, size: number) =>
    plot(context, size, (u, v) => {
      const body = mass(fold, u, v);
      // Hot gas glows in the creases and cools on the lobes.
      const heat = fold(u * 3.1 + 1.3 * body, v * 3.1 - 0.7 * body);
      const core = Math.exp(-3.4 * (u * u + v * v));
      return [1, body * clamp((heat - 0.42) * 2.3 + 0.5 * core)];
    });
}

export function paintBillow(seed: number) {
  const fold = turbulence(seed);
  const height = (u: number, v: number) =>
    0.3 * fold(u * 1.35 + 11, v * 1.35) + 0.62 * Math.sqrt(Math.max(0, 1 - u * u - v * v));
  return (context: CanvasRenderingContext2D, size: number) =>
    plot(context, size, (u, v) => {
      const body = mass(fold, u, v);
      if (!body) return [0, 0];
      // The key light sits at the upper left, as it does for the hulls.
      const slope = height(u - 0.05, v - 0.05) - height(u + 0.05, v + 0.05);
      return [0.56 - 1.5 * slope + 0.3 * (height(u, v) - 0.7), body * body * 0.8];
    });
}

/** A shock front is thin, uneven and brightest where it is still pushing. */
export function paintShock(context: CanvasRenderingContext2D, size: number) {
  const fold = turbulence(41);
  plot(context, size, (u, v) => {
    const r = Math.hypot(u, v) || 1;
    const tear = fold((u / r) * 2.2 + 4, (v / r) * 2.2 + 8);
    const front = 0.86 + 0.09 * (tear - 0.5);
    const outside = r > front ? 34 : 9;
    const strength = clamp((tear - 0.22) * 1.9);
    return [1, strength * Math.exp(-outside * Math.abs(r - front)) * clamp((1 - r) * 16)];
  });
}

/** Torn plating: a bright rim where it catches the key light, dark in the middle, one hot edge. */
export function paintShard(points: readonly (readonly [number, number])[]) {
  return (context: CanvasRenderingContext2D, size: number) => {
    const trace = (from: number, to: number) => {
      context.beginPath();
      for (let i = from; i <= to; i++) {
        const [x, y] = points[i % points.length];
        if (i === from) context.moveTo(x * size, y * size);
        else context.lineTo(x * size, y * size);
      }
    };
    const metal = context.createLinearGradient(0, 0, size, size);
    metal.addColorStop(0, '#f1ede6');
    metal.addColorStop(0.35, '#8b8a94');
    metal.addColorStop(1, '#33313c');
    trace(0, points.length);
    context.fillStyle = metal;
    context.fill();
    context.lineWidth = size * 0.09;
    trace(0, 2);
    context.strokeStyle = '#ffffff';
    context.stroke();
    trace(2, 3);
    context.strokeStyle = '#ff8a35';
    context.stroke();
  };
}
