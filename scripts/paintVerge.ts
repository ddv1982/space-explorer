import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { VERGE_CELL, VERGE_FEET, VERGE_VARIANTS } from '../src/config/verges';
import type { Surface } from '../src/config/surfaces';

/**
 * Paints what grows beside each road: soft clumps of leaves in three depths, dark at the root and lit from above.
 * Each sheet holds four clumps, then what glows on each of them.
 *
 *   bun scripts/paintVerge.ts [event…]
 */
interface Growth {
  /** Leaf colours in full light. The root sinks towards `soil`. */
  leaves: string[];
  soil: string;
  /** Leaves per clump, their height range and width at the root, in cell pixels. */
  count: number;
  tall: [number, number];
  wide: number;
  /** How far a leaf arches, and which way the whole clump leans. */
  arch: number;
  lean: number;
  head?: 'seed' | 'ember' | 'cattail' | 'bell' | 'lily' | 'thistle' | 'daisy' | 'plume';
  heads?: number;
  /** Colours of the heads, then of the light they give at night. */
  bloom?: string[];
  glow?: string;
  /** Mineral growth in place of leaves. */
  crystal?: boolean;
}

const GROWTH: Partial<Record<Surface['event'], Growth>> = {
  shoal: {
    leaves: ['#5f9f7c', '#86bd93', '#3f7f6d', '#a9cfa2'],
    soil: '#1d3b35',
    count: 78,
    tall: [70, 190],
    wide: 8,
    arch: 0.5,
    lean: 0.12,
    head: 'seed',
    heads: 9,
    bloom: ['#cfeccb', '#9fd8c0'],
    glow: '#7dffd0',
  },
  embers: {
    leaves: ['#5a3434', '#7a4238', '#3d2529', '#8f5140'],
    soil: '#22141a',
    count: 56,
    tall: [50, 165],
    wide: 7,
    arch: 0.42,
    lean: -0.08,
    head: 'ember',
    heads: 12,
    bloom: ['#ff9a4a', '#ffc27a'],
    glow: '#ff7a2e',
  },
  clock: {
    leaves: ['#8c7a45', '#a8915a', '#6d6a48', '#c0a066'],
    soil: '#3b2d22',
    count: 62,
    tall: [80, 205],
    wide: 8,
    arch: 0.34,
    lean: 0.06,
    head: 'cattail',
    heads: 7,
    bloom: ['#8a5530', '#a86c3c'],
  },
  beacon: {
    leaves: ['#c39a5c', '#dbb877', '#9c7343', '#e6cb92'],
    soil: '#54361f',
    count: 84,
    tall: [60, 165],
    wide: 6,
    arch: 0.8,
    lean: 0.34,
    head: 'plume',
    heads: 9,
    bloom: ['#ecd3a0', '#d6ad6e'],
  },
  choir: {
    leaves: ['#8f7fc4', '#b3a2dc', '#6a5ca6', '#cdbfe9'],
    soil: '#2f2850',
    count: 15,
    tall: [40, 150],
    wide: 25,
    arch: 0,
    lean: 0,
    crystal: true,
    glow: '#c79cff',
  },
  windows: {
    leaves: ['#45486f', '#5c5d8c', '#34365a', '#7473a4'],
    soil: '#191a30',
    count: 46,
    tall: [50, 135],
    wide: 11,
    arch: 0.62,
    lean: 0.04,
    head: 'lily',
    heads: 6,
    bloom: ['#8f83d8', '#aba0ea'],
    glow: '#8a78ff',
  },
  sails: {
    leaves: ['#a8803f', '#c49b55', '#7f6236', '#d8b46c'],
    soil: '#4a3220',
    count: 58,
    tall: [60, 175],
    wide: 7,
    arch: 0.45,
    lean: 0.16,
    head: 'thistle',
    heads: 7,
    bloom: ['#e9b75a', '#f3cf83'],
    glow: '#ffc04a',
  },
  garden: {
    leaves: ['#6f8f45', '#92a957', '#4f7040', '#b4bf6d'],
    soil: '#2a3520',
    count: 72,
    tall: [50, 150],
    wide: 9,
    arch: 0.55,
    lean: 0.05,
    head: 'daisy',
    heads: 9,
    bloom: ['#f0a24c', '#f6c777', '#e8804a'],
    glow: '#9cf2e2',
  },
  migration: {
    leaves: ['#7fb5aa', '#a6d2c4', '#5c9490', '#c6e4d6'],
    soil: '#3b5f60',
    count: 42,
    tall: [50, 150],
    wide: 9,
    arch: 0.95,
    lean: 0,
    head: 'bell',
    heads: 9,
    bloom: ['#d9f2e6', '#f1ddd8'],
    glow: '#7dffdc',
  },
  dawn: {
    leaves: ['#8a7a3e', '#a8954f', '#66603a', '#c4ad62'],
    soil: '#46331f',
    count: 56,
    tall: [50, 155],
    wide: 8,
    arch: 0.5,
    lean: 0.1,
    head: 'daisy',
    heads: 9,
    bloom: ['#f0c25c', '#f7da94', '#dd9d45'],
    glow: '#ffc45a',
  },
};

/** Runs in the page. */
function draw(growth: Growth, cell: number, feet: number, variants: number, seed: number) {
  let state = seed;
  const random = () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
  const between = (a: number, b: number) => a + (b - a) * random();
  const pick = <T>(list: T[]) => list[Math.floor(random() * list.length)]!;
  const sheet = document.createElement('canvas');
  sheet.width = cell * variants * 2;
  sheet.height = cell;
  const out = sheet.getContext('2d')!;
  const layer = () => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = cell;
    return canvas.getContext('2d')!;
  };
  const blend = (a: string, b: string, t: number) => {
    const at = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
    return `rgb(${[0, 1, 2].map((i) => Math.round(at(a, i) + (at(b, i) - at(a, i)) * t)).join()})`;
  };
  const floor = cell * feet;

  const leaf = (g: CanvasRenderingContext2D, x: number, tall: number, bend: number, wide: number, skin: string) => {
    const tipX = x + bend * tall,
      tipY = floor - tall * (1 - 0.3 * Math.abs(bend));
    const midX = x + bend * tall * 0.16,
      midY = floor - tall * 0.66;
    const paint = g.createLinearGradient(0, floor, 0, tipY);
    paint.addColorStop(0, growth.soil);
    paint.addColorStop(0.35, blend(growth.soil, skin.startsWith('#') ? skin : '#888888', 0.62));
    paint.addColorStop(1, skin);
    g.fillStyle = paint;
    g.beginPath();
    g.moveTo(x - wide / 2, floor + 8);
    g.quadraticCurveTo(midX - wide * 0.55, midY, tipX, tipY);
    g.quadraticCurveTo(midX + wide * 0.55, midY, x + wide / 2, floor + 8);
    g.fill();
    return [tipX, tipY] as const;
  };
  const dab = (g: CanvasRenderingContext2D, x: number, y: number, a: number, b: number, turn: number, skin: string) => {
    g.fillStyle = skin;
    g.beginPath();
    g.ellipse(x, y, a, b, turn, 0, Math.PI * 2);
    g.fill();
  };
  const light = (g: CanvasRenderingContext2D, x: number, y: number, size: number, strength: number) => {
    const shine = g.createRadialGradient(x, y, 0, x, y, size);
    const [r, gr, b] = [1, 3, 5].map((i) => parseInt(growth.glow!.slice(i, i + 2), 16));
    shine.addColorStop(0, `rgba(${r},${gr},${b},${strength})`);
    shine.addColorStop(0.3, `rgba(${r},${gr},${b},${strength * 0.34})`);
    shine.addColorStop(1, `rgba(${r},${gr},${b},0)`);
    g.fillStyle = shine;
    g.fillRect(x - size, y - size, size * 2, size * 2);
  };

  const flower = (
    g: CanvasRenderingContext2D,
    lamp: CanvasRenderingContext2D,
    x: number,
    y: number,
    turn: number,
    size: number
  ) => {
    const skin = pick(growth.bloom!);
    const shade = blend(skin, growth.soil, 0.45);
    if (growth.head === 'seed' || growth.head === 'plume') {
      const n = growth.head === 'plume' ? 16 : 9;
      for (let i = 0; i < n; i++) {
        const back = (i / n) * 34 * size;
        const side = (i % 2 ? 1 : -1) * (1 - i / n + 0.3) * 4 * size;
        dab(
          g,
          x - Math.sin(turn) * back + side,
          y + back,
          2.1 * size,
          5 * size,
          turn + side * 0.08,
          i % 3 ? skin : shade
        );
      }
    } else if (growth.head === 'cattail') {
      dab(g, x, y + 13 * size, 4.6 * size, 15 * size, turn * 0.6, shade);
      dab(g, x - 1.3 * size, y + 12 * size, 2.2 * size, 12 * size, turn * 0.6, skin);
    } else if (growth.head === 'ember') {
      dab(g, x, y, 3.4 * size, 5.4 * size, turn, shade);
      dab(g, x, y - size, 2 * size, 3.4 * size, turn, skin);
    } else if (growth.head === 'bell') {
      dab(g, x, y, 5.4 * size, 7 * size, turn, shade);
      dab(g, x - size, y - 1.4 * size, 3.8 * size, 5 * size, turn, skin);
    } else if (growth.head === 'lily') {
      // Cupped petals, seen from the side.
      for (const k of [-2, 2, -1, 1, 0])
        dab(
          g,
          x + k * 4.6 * size,
          y - (9 - Math.abs(k) * 1.6) * size,
          4.4 * size,
          (13 - Math.abs(k)) * size,
          k * 0.36 + turn * 0.4,
          k ? blend(skin, growth.soil, 0.12 + 0.13 * Math.abs(k)) : skin
        );
    } else if (growth.head === 'thistle') {
      for (let i = 0; i < 26; i++) {
        const a = -Math.PI * (0.06 + 0.88 * random()) + turn * 0.5,
          far = between(6, 15) * size;
        g.strokeStyle = i % 3 ? skin : shade;
        g.lineWidth = 1.7 * size;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + Math.cos(a) * far * 0.8, y + Math.sin(a) * far);
        g.stroke();
      }
      dab(g, x, y + 2 * size, 5.4 * size, 5 * size, 0, blend(growth.leaves[0]!, growth.soil, 0.35));
    } else if (growth.head === 'daisy') {
      // Every flower faces its own way, so each is squashed differently.
      const flat = between(0.38, 0.95),
        spin = turn + between(-0.7, 0.7),
        petals = 7 + Math.floor(random() * 4);
      for (let i = 0; i < petals; i++) {
        const a = (i / petals) * Math.PI * 2 + between(-0.16, 0.16),
          far = between(6, 8.4) * size;
        const px = Math.cos(a) * far,
          py = Math.sin(a) * far * flat;
        dab(
          g,
          x + px * Math.cos(spin) - py * Math.sin(spin),
          y + px * Math.sin(spin) + py * Math.cos(spin),
          5.6 * size,
          2.7 * size,
          Math.atan2(py, px) + spin,
          Math.sin(a) > 0.2 ? blend(skin, growth.soil, 0.28) : skin
        );
      }
      dab(g, x, y, 3.8 * size, 3.8 * flat * size, spin, blend(skin, '#5a3418', 0.62));
    }
    if (growth.glow)
      light(lamp, x, y, (growth.head === 'lily' ? 34 : 22) * size, growth.head === 'ember' ? 0.95 : 0.55);
  };

  const shard = (
    g: CanvasRenderingContext2D,
    lamp: CanvasRenderingContext2D,
    x: number,
    tall: number,
    tilt: number,
    wide: number
  ) => {
    const skin = pick(growth.leaves);
    g.save();
    g.translate(x, floor + 6);
    g.rotate(tilt);
    const cut = tall * between(0.76, 0.88),
      ridge = wide * between(-0.16, 0.1);
    const face = (points: [number, number][], tone: number) => {
      const paint = g.createLinearGradient(0, 0, 0, -tall);
      paint.addColorStop(0, blend(growth.soil, skin, 0.1));
      paint.addColorStop(0.5, blend(growth.soil, skin, 0.5 + tone * 0.3));
      paint.addColorStop(1, blend(growth.soil, skin, 0.7 + tone * 0.3));
      g.fillStyle = paint;
      g.beginPath();
      points.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py)));
      g.fill();
    };
    face(
      [
        [-wide / 2, 0],
        [-wide * 0.42, -cut],
        [ridge * 0.4, -tall],
        [ridge, -cut * 0.93],
        [ridge, 0],
      ],
      1
    );
    face(
      [
        [ridge, 0],
        [ridge, -cut * 0.93],
        [ridge * 0.4, -tall],
        [wide * 0.42, -cut * 0.96],
        [wide / 2, 0],
      ],
      0
    );
    g.restore();
    light(lamp, x + Math.sin(tilt) * tall * 0.5, floor - tall * 0.45, tall * 0.42, 0.2);
  };

  for (let v = 0; v < variants; v++) {
    const whole = layer(),
      lamps = layer();
    for (let depth = 0; depth < 3; depth++) {
      const g = layer(),
        lamp = layer();
      const share = [0.42, 0.34, 0.24][depth]!;
      const count = Math.max(2, Math.round(growth.count * share));
      const reach = cell * [0.33, 0.3, 0.24][depth]!;
      const heads = Math.round((growth.heads ?? 0) * share);
      // A clump is several tufts, never an even row.
      const tufts = Array.from({ length: 3 + (v % 2) }, () => between(-1, 1));
      for (let i = 0; i < count; i++) {
        const from = pick(tufts) * reach + between(-24, 24);
        const middle = 1 - 0.62 * Math.min(1, Math.abs(from) / (cell * 0.36));
        const crowned = i < heads;
        const tall = between(...growth.tall) * middle * [1, 0.86, 0.6][depth]! * (crowned ? 1.12 : 1);
        const x = cell / 2 + from;
        const skin = pick(growth.leaves);
        if (growth.crystal) {
          shard(
            g,
            lamp,
            x,
            tall,
            (from / cell) * 1.5 + between(-0.12, 0.12),
            growth.wide * between(0.5, 1) * (0.5 + tall / 220)
          );
          continue;
        }
        const bend = growth.lean + (from / cell) * 0.6 + between(-1, 1) * growth.arch * (crowned ? 0.3 : 0.7);
        const [tipX, tipY] = leaf(g, x, tall, bend, growth.wide * between(0.6, 1.1) * (crowned ? 0.6 : 1), skin);
        if (crowned) flower(g, lamp, tipX, tipY, bend, between(0.75, 1.15) * [0.82, 1, 0.95][depth]!);
      }
      // The back of the clump is hazy, the front is crisp but dim at the foot.
      const veil = g.globalCompositeOperation;
      g.globalCompositeOperation = 'source-atop';
      g.globalAlpha = [0.36, 0.12, 0][depth]!;
      g.fillStyle = growth.soil;
      g.fillRect(0, 0, cell, cell);
      g.globalAlpha = 1;
      g.globalCompositeOperation = veil;
      whole.filter = `blur(${[1.5, 0.8, 0.5][depth]}px)`;
      whole.drawImage(g.canvas, 0, 0);
      lamps.drawImage(lamp.canvas, 0, 0);
    }
    // The foot thins out into the soil instead of ending on a line.
    whole.filter = 'none';
    whole.globalCompositeOperation = 'destination-out';
    for (let x = -10; x < cell + 10; x += 5) {
      const fade = whole.createRadialGradient(x, floor + 9, 0, x, floor + 9, between(12, 27));
      fade.addColorStop(0, 'rgba(0,0,0,.8)');
      fade.addColorStop(1, 'rgba(0,0,0,0)');
      whole.fillStyle = fade;
      whole.fillRect(x - 30, floor - 24, 60, 60);
    }
    out.drawImage(whole.canvas, v * cell, 0);
    out.drawImage(lamps.canvas, (v + variants) * cell, 0);
  }
  return sheet.toDataURL('image/png');
}

const selected = process.argv.slice(2);
const folder = mkdtempSync(join(tmpdir(), 'verge-'));
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.evaluate('globalThis.__name = (value) => value');
  for (const [index, [event, growth]] of Object.entries(GROWTH).entries()) {
    if (selected.length && !selected.includes(event)) continue;
    const image: string = await page.evaluate(
      `(${draw.toString()})(${JSON.stringify(growth)}, ${VERGE_CELL}, ${VERGE_FEET}, ${VERGE_VARIANTS}, ${index * 977 + 31})`
    );
    const png = join(folder, event + '.png');
    writeFileSync(png, Buffer.from(image.split(',')[1]!, 'base64'));
    const { status, stderr, error } = spawnSync('cwebp', [
      '-quiet',
      '-q',
      '88',
      '-m',
      '6',
      png,
      '-o',
      `public/assets/verge/${event}-painted.webp`,
    ]);
    if (status !== 0) throw error ?? new Error(stderr.toString());
  }
} finally {
  await browser.close();
  rmSync(folder, { recursive: true });
}
