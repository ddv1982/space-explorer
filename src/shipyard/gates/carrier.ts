import * as THREE from 'three';
import { craftMaterials } from '../craft';
import { box, ellipsoid, slab } from '../kit';
import { strip } from '../lightCraftParts';
import { createSeededRandom } from '../../utils/seededRandom';
import { lancet, stand, type GateModel } from './kit';

export const wreck = () =>
  craftMaterials({
    shell: '#a98f78',
    coat: '#5c4a48',
    accent: '#c4582c',
    glow: '#ffb45c',
    hot: '#fff0c4',
    wear: 1,
    metalness: 0.28,
    calm: 0.1,
  });

/** Half-hoop frame of a hull standing out of the sand. `u` runs 0 to 1 over the arch. */
const along = (u: number, wide: number, tall: number, lean: number) => {
  const a = Math.PI * u;
  const y = Math.sin(a) ** 0.8 * tall;
  return [Math.cos(a) * wide + y * lean, -12 + y] as const;
};

function rib(
  wide: number,
  tall: number,
  lean: number,
  z: number,
  thick: number,
  from: number,
  to: number,
  m: ReturnType<typeof wreck>
) {
  const parts: THREE.Object3D[] = [];
  const steps = 40;
  for (let i = 0; i < steps; i++) {
    const u = i / steps,
      v = (i + 1.12) / steps;
    if (u < from || v > to + 0.03) continue;
    const [x0, y0] = along(u, wide, tall, lean),
      [x1, y1] = along(Math.min(1, v), wide, tall, lean);
    parts.push(
      strip(x0, y0, x1, y1, thick, z, m.shell, thick * 0.7),
      strip(x0, y0, x1, y1, thick * 0.34, z + thick * 0.44, m.coat, 0.5)
    );
    if (i % 3 === 0) parts.push(ellipsoid(x0, y0, z + thick * 0.7, 0.42, 0.42, 0.3, m.edge));
  }
  return parts;
}

/** Bastion Fall: the last evacuation carrier lies across the road, and the survey crew strung lamps through it. */
function far() {
  const m = wreck();
  const random = createSeededRandom('carrier');
  const parts: THREE.Object3D[] = [
    ...rib(33.4, 47.6, 0.02, -8, 2.2, 0, 1, m),
    ...rib(46.4, 62.6, 0.02, -12, 1.5, 0, 0.36, m),
    ...rib(46.4, 62.6, 0.02, -12, 1.5, 0.5, 1, m),
  ];
  // The double hull is cut open here: armour outside, a lit crew passage inside, then the inner skin.
  const band = (u0: number, u1: number, r0: number, r1: number, z: number, skin: THREE.Material, deep = 1.2) => {
    const at = (u: number, r: number) => along(u, 34 + r * 12, 48.5 + r * 14, 0.02);
    return slab([at(u0, r0), at(u0, r1), at(u1, r1), at(u1, r0)], deep, 0.14, skin, z);
  };
  const cells = 34;
  for (let i = 0; i < cells; i++) {
    const u = i / cells,
      v = (i + 0.96) / cells;
    // Whole on the left where it dug in, torn open over the road.
    const left = u > 0.5;
    const torn = Math.exp(-(((u - 0.42) / 0.13) ** 2));
    for (const [r0, r1, z, skin, chance] of [
      [0.62, 1.06, -13, i % 7 === 3 ? m.accent : m.shell, 1.05 - torn],
      [0.3, 0.66, -15, m.dark, 1.2 - torn * 0.9],
      [0, 0.34, -11.5, m.coat, 1.08 - torn * 0.9],
    ] as const) {
      if (random() > chance) continue;
      const bite = torn > 0.3 ? random() * 0.16 : 0;
      parts.push(band(u, v, r0 + bite, r1 - bite * 1.4, z + random() * 0.8, skin));
    }
    if (torn < 0.55 && i % 2) {
      const [x, y] = along((u + v) / 2, 39.8, 55.2, 0.02);
      parts.push(ellipsoid(x, y, -13.4, 0.9, 1.3, 0.5, random() < (left ? 0.75 : 0.3) ? m.lamp : m.glass));
    }
    parts.push(band(u, u + 0.007, 0, 1.08, -10.6, m.steel, 1));
  }
  // Decks end where the hull was torn. Portholes on the left still have power.
  for (const [y, from, to] of [
    [8, -33, -20],
    [20, -30, -13],
    [15, 22, 32],
  ] as const) {
    parts.push(
      box((from + to) / 2, y, -8, to - from, 1.1, 12, m.coat),
      box((from + to) / 2, y, -1.8, to - from, 0.5, 0.6, m.shell)
    );
    for (let x = from + 2.6; x < to - 2; x += 4.4)
      parts.push(...lancet(x, y + 2.6, -9.5, 1.9, 3.6, m.steel, random() > 0.45 ? m.lamp : m.dark));
    for (let i = 0; i < 3; i++) {
      const x = y > 8 && from < 0 ? to : from;
      parts.push(
        strip(x, y - i, x + (from < 0 ? 1 : -1) * (2 + random() * 4), y - 1 - random() * 4, 0.35, -2 - i, m.steel, 0.3)
      );
    }
  }
  // A string of fourteen lamps, one for each seat on the last shuttle.
  for (let i = 0; i < 14; i++) {
    const t = i / 13;
    const x = -28 + 56 * t,
      y = 27 - 6 * Math.sin(Math.PI * t);
    const nx = -28 + (56 * (i + 1)) / 13,
      ny = 27 - 6 * Math.sin((Math.PI * (i + 1)) / 13);
    if (i < 13) parts.push(strip(x, y, nx, ny, 0.22, 2.6, m.dark, 0.2));
    parts.push(ellipsoid(x, y - 1.3, 2.8, 0.75, 1, 0.75, i === 9 ? m.edge : m.hot));
  }
  return stand(parts);
}

function near() {
  const m = wreck();
  const parts: THREE.Object3D[] = [
    ...rib(44, 62, -0.03, 0, 4, 0, 0.34, m),
    ...rib(44, 62, -0.03, 0, 4, 0.52, 1, m),
    ...rib(39, 59, 0.05, -5, 2.6, 0.62, 1, m),
  ];
  // Cable and torn trim hang off the broken ends.
  for (const [u, side] of [
    [0.34, 1],
    [0.52, -1],
  ] as const) {
    const [x, y] = along(u, 44, 62, -0.03);
    for (let i = 0; i < 4; i++)
      parts.push(
        strip(x + side * i * 0.6, y, x + side * (1 + i * 1.4), y - 4 - ((i * 7) % 5) * 1.6, 0.35, 1, m.steel, 0.3)
      );
  }
  for (const [u, k] of [
    [0.1, 1],
    [0.9, -1],
  ] as const) {
    const [x, y] = along(u, 44, 62, -0.03);
    parts.push(
      box(x - k * 3, y + 3, 2.6, 3.4, 0.5, 1.4, m.steel),
      ellipsoid(x - k * 4.4, y + 1.6, 2.8, 1, 1.3, 1, m.hot)
    );
  }
  return stand(parts);
}

export const carrierGate: GateModel = { far, near };
