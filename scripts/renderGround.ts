import { spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { GROUND_TILES, LIP, sheetDepth } from '../src/config/groundLayout';
import type { Surface } from '../src/config/surfaces';
import { circumference } from '../src/systems/exploration/survey';
import { createSeededRandom } from '../src/utils/seededRandom';
import { clamp, mix, smooth } from './worldBake';

/** Width of one sheet in game pixels. */
const WIDE = circumference / GROUND_TILES;

interface Bed {
  color: number;
  /** Thickness in game pixels. */
  deep: number;
  /** 1 breaks into proud blocks, 0 crumbles back into a shaded hollow. */
  hard: number;
}
interface Ground {
  road: number;
  /** Soil of the shoulders on both sides of the road. */
  soil: number;
  /** Mother of pearl: a second colour that drifts over the road. */
  sheen?: number;
  /** What hangs over the lip: grass blades, or nothing but broken stone. */
  grass?: [root: number, tip: number];
  beds: Bed[];
  /** Mean width of a block. */
  block: number;
  /** How far the beds bend. */
  fold: number;
  /** 0 keeps sharp corners. 1 wears every edge round. */
  worn: number;
  /** 0 breaks at random, 1 is laid by masons. */
  laid?: number;
  /** Depth of the scallops that water or cloud wore into the shelves. Such rock has no joints. */
  scallop?: number;
  /** Loose stones on the road and in the soft beds. */
  stones: number;
}
const bed = (color: number, deep: number, hard: number): Bed => ({ color, deep, hard });

type Road = Exclude<Surface['event'], 'leviathan' | 'nursery' | 'suns'>;
const grounds: Record<Road, Ground> = {
  // Wet slate under the moss of the cliffs across the bay, with a track of pale sand worn through it.
  // The rock keeps the blue of the bay, so the sky stays the brightest thing in view.
  shoal: {
    road: 0xb3aa8c,
    soil: 0x55804e,
    grass: [0x1c4a34, 0x9fca6c],
    beds: [
      bed(0x3f6a74, 34, 0.9),
      bed(0x1f3c48, 13, 0.1),
      bed(0x5a8a8f, 24, 1),
      bed(0x345f72, 40, 0.8),
      bed(0x1a3446, 16, 0),
      bed(0x3b687a, 30, 0.9),
    ],
    block: 46,
    fold: 12,
    worn: 0.45,
    stones: 0.6,
  },
  // Cooled lava in thick plates over rust.
  embers: {
    road: 0x70504e,
    soil: 0x523436,
    beds: [
      bed(0x4a343b, 40, 1),
      bed(0x7a2f22, 9, 0),
      bed(0x3d2a33, 46, 0.9),
      bed(0x8c3a22, 8, 0),
      bed(0x432c33, 34, 1),
      bed(0x2e2028, 22, 0.3),
    ],
    block: 58,
    fold: 16,
    worn: 0.15,
    stones: 0.8,
  },
  // Quarried courses with green oxide seeping through.
  clock: {
    road: 0xb39a66,
    soil: 0x7a6242,
    beds: [
      bed(0x7d5b3b, 30, 1),
      bed(0x4a3a30, 9, 0),
      bed(0x3d5f55, 9, 0.7),
      bed(0x6a4a33, 34, 1),
      bed(0x3b2f2c, 12, 0),
      bed(0x59402f, 36, 0.9),
    ],
    block: 40,
    fold: 3,
    worn: 0.2,
    laid: 0.95,
    stones: 0.5,
  },
  // Wind-cut sandstone.
  beacon: {
    road: 0xcf9860,
    soil: 0xb5753f,
    beds: [
      bed(0xc0703f, 30, 0.6),
      bed(0x9a5033, 18, 0.1),
      bed(0xd08a4e, 14, 0.7),
      bed(0x8a4632, 32, 0.3),
      bed(0xb06238, 22, 0.7),
      bed(0x6d3831, 30, 0.2),
    ],
    block: 120,
    fold: 18,
    worn: 0.95,
    stones: 0.25,
  },
  // Crystal ground: tall facets.
  choir: {
    road: 0xa997d2,
    soil: 0x6d5a9c,
    beds: [
      bed(0x6f59ab, 44, 1),
      bed(0x43366f, 12, 0),
      bed(0x7a68ba, 18, 1),
      bed(0x53438a, 46, 1),
      bed(0x33285a, 14, 0),
      bed(0x5f4d9a, 34, 1),
    ],
    block: 26,
    fold: 15,
    worn: 0,
    stones: 0.7,
  },
  // Blue slate in long, broken slabs.
  windows: {
    road: 0x747c9c,
    soil: 0x434a69,
    beds: [
      bed(0x4a5275, 34, 1),
      bed(0x23263f, 10, 0),
      bed(0x505880, 16, 1),
      bed(0x3b4161, 44, 0.9),
      bed(0x1f2239, 14, 0),
      bed(0x434a6b, 30, 1),
    ],
    block: 74,
    fold: 14,
    worn: 0.15,
    stones: 0.5,
  },
  sails: {
    road: 0xc39a57,
    soil: 0x7d5832,
    beds: [
      bed(0x7f5532, 32, 0.95),
      bed(0x44302b, 12, 0),
      bed(0x8f6438, 15, 0.9),
      bed(0x5f4030, 42, 0.8),
      bed(0x33272a, 14, 0),
      bed(0x6a452e, 30, 0.9),
    ],
    block: 40,
    fold: 14,
    worn: 0.3,
    stones: 0.8,
  },
  gravity: {
    road: 0x9484c2,
    soil: 0x574a86,
    beds: [
      bed(0x5a4a8c, 42, 1),
      bed(0x2b2150, 12, 0),
      bed(0x67579e, 18, 1),
      bed(0x473b78, 50, 0.9),
      bed(0x221a44, 14, 0),
      bed(0x504283, 34, 1),
    ],
    block: 64,
    fold: 20,
    worn: 0.1,
    stones: 0.6,
  },
  garden: {
    road: 0xbcab6e,
    soil: 0x7a7d48,
    grass: [0x47562c, 0xa9a65a],
    beds: [
      bed(0x737a50, 24, 0.9),
      bed(0x2b4a43, 16, 0.1),
      bed(0x8f9062, 22, 1),
      bed(0x466450, 38, 0.8),
      bed(0x1e3d41, 16, 0),
      bed(0x5a6e50, 30, 0.9),
    ],
    block: 50,
    fold: 10,
    worn: 0.5,
    laid: 0.4,
    stones: 0.4,
  },
  // Pearl shelves, worn by cloud.
  migration: {
    road: 0xb0c4c2,
    sheen: 0xd2adc4,
    soil: 0x86b9b9,
    beds: [
      bed(0x57a5b2, 26, 0.7),
      bed(0x1f5872, 14, 0.1),
      bed(0x62aebb, 16, 0.8),
      bed(0x347a93, 40, 0.5),
      bed(0x174963, 16, 0),
      bed(0x4089a0, 30, 0.7),
    ],
    block: 130,
    fold: 14,
    worn: 1,
    scallop: 26,
    stones: 0.1,
  },
  dawn: {
    road: 0xb98f62,
    soil: 0x9c6c48,
    beds: [
      bed(0xa36c46, 30, 0.95),
      bed(0x603d3c, 13, 0.1),
      bed(0xc99058, 16, 0.9),
      bed(0x7f4f40, 42, 0.8),
      bed(0x442c3a, 15, 0),
      bed(0x8a573f, 32, 0.9),
    ],
    block: 56,
    fold: 13,
    worn: 0.4,
    stones: 0.5,
  },
};
export const ROADS = Object.keys(grounds) as Road[];

const bytes = (color: number) => [(color >> 16) & 255, (color >> 8) & 255, color & 255] as const;
const step = (a: number, b: number, x: number) => smooth(clamp((x - a) / (b - a)));

/** Colour and height of one spot. `x` runs along the road and closes on itself, `d` runs from the road to the lens. */
export function groundField(event: Road) {
  const spec = grounds[event];
  const random = createSeededRandom(event + ' ground');
  const table = Float32Array.from({ length: 65536 }, random);
  const at = (i: number, j: number, wide: number, salt: number) =>
    table[(Math.imul(((i % wide) + wide) % wide, 173) + Math.imul(j, 3571) + salt * 977) & 65535]!;
  /** Smooth noise around zero with features of `sx` by `sy` game pixels. */
  function noise(x: number, y: number, sx: number, sy: number, salt: number) {
    const wide = Math.max(1, Math.round(WIDE / sx));
    const u = (x / WIDE) * wide,
      v = y / sy;
    const i = Math.floor(u),
      j = Math.floor(v),
      a = smooth(u - i),
      b = smooth(v - j);
    return (
      mix(
        mix(at(i, j, wide, salt), at(i + 1, j, wide, salt), a),
        mix(at(i, j + 1, wide, salt), at(i + 1, j + 1, wide, salt), a),
        b
      ) - 0.5
    );
  }
  const rough = (x: number, y: number, sx: number, sy: number, salt: number, octaves: number) => {
    let sum = 0,
      gain = 1;
    for (let k = 0; k < octaves; k++) {
      sum += gain * noise(x, y, sx / 2 ** k, sy / 2 ** k, salt + k);
      gain *= 0.55;
    }
    return sum;
  };
  /** Scattered stones: how much of a dome lies here, and which stone it is. */
  function stone(x: number, y: number, sx: number, sy: number, share: number, salt: number) {
    const wide = Math.round(WIDE / sx);
    // Broken outlines, not ovals.
    const u = (x / WIDE) * wide + 0.34 * noise(x, y, sx * 0.3, sy * 0.3, salt + 5),
      v = y / sy + 0.34 * noise(x, y, sx * 0.3, sy * 0.3, salt + 6);
    let dome = 0,
      which = 0;
    for (let j = Math.floor(v) - 1; j <= Math.floor(v) + 1; j++)
      for (let i = Math.floor(u) - 1; i <= Math.floor(u) + 1; i++) {
        if (at(i, j, wide, salt) > share) continue;
        const size = 0.16 + 0.3 * at(i, j, wide, salt + 1) ** 2;
        const dx = i + 0.25 + 0.5 * at(i, j, wide, salt + 2) - u;
        const dy = j + 0.25 + 0.5 * at(i, j, wide, salt + 3) - v;
        const h = 1 - (dx * dx + dy * dy * 1.5) / (size * size);
        if (h > dome) {
          dome = h;
          which = at(i, j, wide, salt + 4);
        }
      }
    return [Math.sqrt(dome), which] as const;
  }
  const total = spec.beds.reduce((sum, { deep }) => sum + deep, 0);
  const colors = spec.beds.map(({ color }) => bytes(color));
  const road = bytes(spec.road),
    soil = bytes(spec.soil);
  const blades = spec.grass?.map(bytes);
  const sheen = spec.sheen === undefined ? undefined : bytes(spec.sheen);
  const out = { r: 0, g: 0, b: 0, h: 0 };
  function paint(c: readonly number[], shade: number, h: number) {
    out.r = c[0]! * shade;
    out.g = c[1]! * shade;
    out.b = c[2]! * shade;
    out.h = h;
  }
  function blend(c: readonly number[], shade: number, t: number) {
    out.r = mix(out.r, c[0]! * shade, t);
    out.g = mix(out.g, c[1]! * shade, t);
    out.b = mix(out.b, c[2]! * shade, t);
  }

  function bank(x: number, below: number) {
    // Beds bend slowly together. Each one also swells and pinches on its own.
    const bend = spec.fold * (1.6 * noise(x, 0, 420, 1, 40) + 0.5 * noise(x, 0, 130, 1, 41));
    const natural = 1 - 0.7 * (spec.laid ?? 0);
    const wave = spec.scallop
      ? spec.scallop * Math.sqrt(0.03 + Math.sin((x / WIDE) * Math.PI * 9 + 3 * noise(x, 0, 240, 1, 44)) ** 2)
      : 0;
    const y = below + bend - wave + 16 * natural * noise(x, below, 120, 46, 43) + 5 * noise(x, below, 30, 26, 42);
    const wrapped = ((y % total) + total) % total;
    const lap = Math.floor(y / total);
    let k = 0,
      top = 0;
    while (k < spec.beds.length - 1 && wrapped >= top + spec.beds[k]!.deep) top += spec.beds[k++]!.deep;
    const { deep, hard } = spec.beds[k]!;
    const id = k + lap * spec.beds.length + 64;
    const down = wrapped - top;
    const c = colors[k]!;
    const grain = rough(x, below, 26, 15, 50, 5);
    const fine = rough(x, below, 6, 4.5, 60, 3);
    // The block this spot belongs to.
    const size = spec.block * (0.8 + 0.5 * at(id, 7, 997, 11));
    const wide = Math.max(3, Math.round(WIDE / size));
    const slant = (1 - (spec.laid ?? 0)) * (at(id, 9, 997, 12) - 0.5) * 0.9;
    const u =
      (((x + down * slant + 5 * (1 - (spec.laid ?? 0)) * noise(x, below, 18, 14, 13)) / WIDE) * wide +
        0.5 * (id & 1) +
        wide) %
      wide;
    const cell = Math.floor(u);
    const joint = (i: number) => i + (1 - 0.85 * (spec.laid ?? 0)) * 0.72 * (at(i, id, wide, 14) - 0.5);
    const i = u < joint(cell) ? cell - 1 : u >= joint(cell + 1) ? cell + 1 : cell;
    const left = ((u - joint(i)) * WIDE) / wide,
      right = ((joint(i + 1) - u) * WIDE) / wide;
    const tone = 0.5 + 0.55 * (at(i, id, wide, 15) - 0.5) * (spec.laid ?? 0) + 0.8 * noise(x, 40 * id, 70, 1, 15);
    // Half the joints have closed up again, so no two blocks match.
    const open = (n: number) =>
      spec.scallop ? 0 : step(0.25, 0.75, at((n + wide) % wide, id, wide, 17) + 0.5 * (spec.laid ?? 0));
    const closed = (n: number) => 9 * (1 - open(n));
    const soften = 2.2 + 7 * spec.worn;
    // A block may have broken off short, so ledges never run dead straight.
    const short = hard * (1.4 + 7 * natural * Math.max(0, noise(x, 37 * id, 34, 1, 16)));
    const side = Math.min(left + closed(i), right + closed(i + 1));
    const rim = Math.min(side * (1.1 - 0.5 * spec.worn), down + 0.4, deep - short - down);
    const face = smooth(clamp(rim / soften));
    // Hairline fractures run through the face, and thin layers show in its grain.
    const vein =
      Math.exp(-((rough(x, below, 46, 34, 54, 4) / 0.014) ** 2)) * hard * (0.4 + 0.6 * step(-0.1, 0.3, grain));
    const layers = noise(x, y, 80, 3.4, 58) + 0.6 * noise(x, y, 34, 1.5, 59);
    const proud = hard * (0.45 + 0.35 * tone);
    // The crumbling beds sit back in the shade of the ledge above.
    const shade = 1 - (1 - hard) * 0.42 * Math.exp(-down / 7) - 0.34 * hard * (1 - face);
    const crest = hard * Math.exp(-((down - 1.6) ** 2) / 3.4) * (side > 2 ? 1 : 0.3);
    const lit =
      shade *
      (0.84 + 0.3 * (tone - 0.5) * hard + 0.42 * grain + 0.3 * fine + 0.2 * layers + 0.36 * crest - 0.34 * vein);
    paint(c, lit, 0.3 + proud * face + 0.16 * grain + 0.1 * fine + 0.08 * layers - 0.22 * vein);
    if (hard < 0.35) {
      const [dome, which] = stone(x, below, 15, 11, 0.34 * spec.stones, 20);
      if (dome > 0) {
        blend(colors[(k + 1) % colors.length]!, 0.42 + 0.5 * dome + 0.2 * which + 0.5 * grain, 0.9);
        out.h += 0.28 * dome;
      }
    }
    // Further down, less light gets in.
    const gloom = 1 - 0.74 * step(4, 190, below);
    out.r *= gloom * (1 - 0.1 * step(60, 250, below));
    out.g *= gloom;
    out.b *= gloom * (1 + 0.12 * step(60, 250, below));
  }

  function top(x: number, d: number) {
    // Bend the noise, or its lattice shows as a weave on the open road.
    const sway = 34 * noise(x, d, 71, 63, 71) + 12 * noise(x, d, 23, 29, 72),
      drift = 46 * noise(x, d, 83, 57, 73) + 16 * noise(x, d, 27, 21, 74);
    const grain = rough(x + sway, d + drift, 31, 37, 70, 5);
    const patch = noise(x + 2 * sway, d + drift, 130, 90, 76);
    // Two worn tracks. The crown between them keeps more of the loose ground.
    const track = Math.exp(-(((Math.abs(d + 6 * noise(x, 0, 300, 1, 77)) - 17) / 8) ** 2));
    const verge = step(26, 46, Math.abs(d) + 34 * grain + 10 * patch);
    paint(road, 0.65 + 0.3 * grain + 0.14 * patch - 0.1 * track, 0.5 + 0.18 * grain - 0.12 * track);
    if (sheen) blend(sheen, 0.74 + 0.3 * grain, clamp(0.3 + 2.4 * patch + 0.8 * noise(x, d, 61, 48, 75)) * 0.6);
    blend(soil, 0.68 + 0.62 * grain + 0.28 * patch, verge * 0.9);
    // Gravel, pressed flat where the wheels go.
    const [grit, speck] = stone(x, d, 5.5, 7, 0.75 * (1 - 0.6 * track), 90);
    const press = grit > 0 ? 0.8 + 0.26 * grit + 0.3 * (speck - 0.5) : 0.93;
    out.r *= press;
    out.g *= press;
    out.b *= press;
    out.h += 0.1 * grit;
    const [dome, which] = stone(x, d, 21, 24, (0.1 + 0.26 * verge) * spec.stones * (1 - track), 80);
    if (dome > 0) {
      // The rim lies in its own shade, so a stone sits in the ground and not on the picture.
      blend(colors[Math.floor(which * 1.99)]!, 0.36 + 0.6 * dome + 0.2 * which + 0.4 * grain, 0.92);
      out.h += 0.3 * dome;
    }
    if (d < -48) {
      // The far shoulder turns away from the light.
      const away = 1 - 0.34 * step(-48, -170, d);
      out.r *= away;
      out.g *= away;
      out.b *= away;
    }
  }

  return (x: number, d: number) => {
    const broken = spec.grass ? 0.6 : 1 - 0.6 * spec.worn;
    const lip =
      LIP + 7 * noise(x, 0, 150, 1, 1) + 6 * broken * noise(x, 0, 31, 1, 2) + 3 * broken * noise(x, 0, 9, 1, 3);
    if (d < lip) {
      top(x, d);
      // Light catches the last edge before the drop.
      const edge = Math.exp(-(((d - lip) / 5) ** 2));
      out.r *= 1 + 0.2 * edge;
      out.g *= 1 + 0.2 * edge;
      out.b *= 1 + 0.2 * edge;
      out.h += 0.2 * edge;
    } else {
      bank(x, d - lip);
      const under = 1 - 0.55 * Math.exp(-(d - lip) / 6);
      out.r *= under;
      out.g *= under;
      out.b *= under;
      out.h -= 0.25 * Math.exp(-(d - lip) / 5);
    }
    if (blades) {
      // Tufts root on the edge and hang over it, each blade with its own length.
      const clump = clamp(0.62 + 1.3 * noise(x, 0, 74, 1, 30) + 0.7 * noise(x, 0, 23, 1, 31));
      for (let layer = 0; layer < 3; layer++) {
        const wide = Math.round(WIDE / 3.3);
        const lean = (d - lip) * (0.24 * noise(x, 0, 60, 1, 33) + 0.12 * (layer - 1));
        const u = ((x + lean) / WIDE) * wide + layer * 0.37;
        const i = Math.floor(u);
        const long = clump * (6 + 12 * at(i, layer, wide, 34));
        const root = lip - 15 + 5 * layer + 6 * at(i, layer, wide, 35);
        const along = (d - root) / Math.max(1, long);
        if (along < 0 || along > 1) continue;
        const across = Math.abs(u - i - 0.5) * 2;
        if (across > 1 - along * 0.86) continue;
        const tint = at(i, layer, wide, 36);
        paint(
          blades[0]!.map((c, n) => mix(c, blades[1]![n]!, clamp(along * 0.75 + 0.4 * tint))),
          0.8 + 0.3 * tint,
          0.6 + 0.24 * (1 - across)
        );
      }
    }
    return out;
  };
}

export function groundSheet(event: Road, width: number, height: number) {
  const field = groundField(event);
  const albedo = new Uint8ClampedArray(width * height * 3);
  const heights = new Float32Array(width * height);
  for (let y = 0; y < height; y++) {
    const d = sheetDepth((y + 0.5) / height);
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const { r, g, b, h } = field(((x + 0.5) / width) * WIDE, d);
      albedo[i * 3] = r;
      albedo[i * 3 + 1] = g;
      albedo[i * 3 + 2] = b;
      heights[i] = h;
    }
  }
  return { albedo, heights };
}

export function normals(heights: Float32Array, width: number, height: number) {
  const out = new Uint8ClampedArray(heights.length * 3);
  const slope = width / 1024;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const h = (u: number, v: number) =>
        heights[Math.max(0, Math.min(height - 1, v)) * width + ((u + width) % width)]!;
      const dx = (h(x - 1, y) - h(x + 1, y)) * slope,
        dy = (h(x, y + 1) - h(x, y - 1)) * slope;
      const scale = 127.5 / Math.hypot(dx, dy, 1);
      out.set([127.5 + scale * dx, 127.5 + scale * dy, 127.5 + scale], 3 * (y * width + x));
    }
  return out;
}

if (import.meta.main) {
  const hd = process.argv.includes('--hd');
  const selected = process.argv.slice(2).filter((arg) => arg !== '--hd');
  for (const name of selected) if (!ROADS.includes(name as Road)) throw new Error(`Unknown ground: ${name}`);
  const directory = hd ? 'public/assets/hd/ground' : 'public/assets/ground';
  mkdirSync(directory, { recursive: true });
  const width = hd ? 4096 : 2048,
    height = width / 4;
  const save = (path: string, pixels: Uint8ClampedArray, w: number, h: number, quality: string, resize: string[]) => {
    const input = Buffer.concat([Buffer.from(`P6\n${w} ${h}\n255\n`), new Uint8Array(pixels.buffer)]);
    const result = spawnSync('cwebp', ['-quiet', '-q', quality, '-m', '6', ...resize, '-o', path, '--', '-'], {
      input,
    });
    if (result.status !== 0) throw new Error(result.stderr.toString());
  };
  for (const event of ROADS) {
    if (selected.length && !selected.includes(event)) continue;
    const { albedo, heights } = groundSheet(event, width, height);
    save(`${directory}/${event}.webp`, albedo, width, height, '80', []);
    // Relief needs half the detail of the colour above it.
    const half = ['-resize', String(width / 2), String(height / 2)];
    save(`${directory}/${event}-normal.webp`, normals(heights, width, height), width, height, '80', half);
  }
}
