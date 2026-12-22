import * as THREE from 'three';
import { craftMaterials } from '../craft';
import { box, ellipsoid, slab } from '../kit';
import { strip } from '../lightCraftParts';
import { createSeededRandom } from '../../utils/seededRandom';
import { cog, drum, hoop, stand, type GateModel } from './kit';

export const gardenStone = () => ({
  ...craftMaterials({
    shell: '#e2cfa4',
    coat: '#a88f68',
    accent: '#c99437',
    glow: '#8ff0e2',
    hot: '#fff3cf',
    wear: 0.75,
    metalness: 0.05,
    calm: 0.15,
  }),
  gold: new THREE.MeshStandardMaterial({ color: '#d79a34', metalness: 0.75, roughness: 0.3 }),
  water: new THREE.MeshPhysicalMaterial({
    color: '#2f9e9a',
    roughness: 0.08,
    clearcoat: 1,
    emissive: '#0b4a4c',
    emissiveIntensity: 0.5,
  }),
  leaves: ['#c9772a', '#e0a63a', '#8f3f22', '#5d7a3a', '#a9a33c'].map(
    (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.75, flatShading: true })
  ),
  bark: new THREE.MeshStandardMaterial({ color: '#54382a', roughness: 0.9 }),
});
type Garden = ReturnType<typeof gardenStone>;

/** A crown of leaves in small facets, so the light finds edges in it. */
export function crown(x: number, y: number, z: number, r: number, random: () => number, m: Garden, hue: number) {
  return Array.from({ length: 34 }, (_, i) => {
    const a = i * 2.4;
    const reach = r * 0.78 * Math.sqrt(i / 34);
    const tuft = new THREE.Mesh(
      new THREE.IcosahedronGeometry(r * (0.2 + random() * 0.14), 1),
      m.leaves[(hue + (random() < 0.35 ? 1 : 0)) % 5]
    );
    tuft.position.set(x + Math.cos(a) * reach, y + Math.sin(a) * reach * 0.72, z + 3 - (i / 34) * 4 + random());
    tuft.rotation.set(random() * 3, random() * 3, 0);
    return tuft;
  });
}

/** Ivy, hanging in a strand that thins on the way down. */
export function ivy(x: number, y: number, z: number, long: number, random: () => number, m: Garden) {
  const parts: THREE.Object3D[] = [];
  const count = Math.round(long * 1.1);
  for (let i = 0; i < count; i++) {
    const t = i / count;
    const at = (k: number) => x + Math.sin(k * 0.5 + x) * 0.7;
    const down = y - t * long;
    parts.push(
      strip(at(i), down, at(i + 1), down - long / count, 0.24, z, m.bark, 0.2),
      ellipsoid(
        at(i) + (i % 2 ? 0.8 : -0.8) * (1 - t * 0.6),
        down,
        z + 0.4,
        1 - t * 0.5,
        0.7 - t * 0.3,
        0.4,
        m.leaves[random() < 0.62 ? 3 : Math.floor(random() * 5)]!
      )
    );
  }
  return parts;
}

/** Round arch laid as separate stones. */
function arch(x: number, y: number, z: number, r: number, wide: number, count: number, m: Garden, deep: number) {
  return Array.from({ length: count }, (_, i) => {
    const a = (Math.PI * (i + 0.5)) / count;
    const wedge = slab(
      [
        [-((r * Math.PI) / count) * 0.47, 0],
        [((r * Math.PI) / count) * 0.47, 0],
        [(((r + wide) * Math.PI) / count) * 0.47, wide],
        [-(((r + wide) * Math.PI) / count) * 0.47, wide],
      ],
      deep,
      0.2,
      i % 5 === 2 ? m.shell : i % 3 ? m.coat : m.shell
    );
    wedge.position.set(x + Math.cos(a) * r, y + Math.sin(a) * r, z);
    wedge.rotation.z = a - Math.PI / 2;
    return wedge;
  });
}

/** Aurelia: the gardeners' aqueduct. The city it watered is gone, and the water still arrives. */
function far() {
  const m = gardenStone();
  const random = createSeededRandom('aqueduct');
  const parts: THREE.Object3D[] = [];
  for (const side of [-1, 1]) {
    const x = side * 30;
    parts.push(
      box(x, -8, -9, 11, 46, 9, m.coat),
      box(x, -20, -8.4, 13.4, 4, 11, m.shell),
      box(x, 9.4, -8.6, 13, 1.8, 11, m.shell),
      ...[-14, -7, 0].map((y) => strip(x - 5.4, y, x + 5.4, y, 0.4, -4.3, m.dark, 0.2)),
      // A niche with a lamp the gardeners still fill.
      slab(
        [
          [x - 2.2, -5],
          [x + 2.2, -5],
          [x + 2.2, 1],
          [x, 4],
          [x - 2.2, 1],
        ],
        0.4,
        0.1,
        m.dark,
        -4.6
      ),
      ellipsoid(x, -2.4, -3.6, 0.9, 1.5, 0.6, m.hot),
      ...arch(side * 46, 8, -13, 8, 2.6, 9, m, 6)
    );
  }
  parts.push(...arch(0, 10, -13, 24.4, 3.8, 23, m, 8));
  // Solid masonry between the arch and the channel, coursed like the piers.
  for (const side of [-1, 1]) {
    const curve = Array.from({ length: 9 }, (_, i) => {
      const a = (i / 8) * 1.42;
      return [side * Math.cos(a) * 27.8, 10 + Math.sin(a) * 27.8] as const;
    });
    parts.push(
      slab([[side * 36, 38], [side * 36, 10], ...curve], 5, 0.2, m.coat, -14),
      ...[17, 24, 31].map((y) => strip(side * 36, y, side * (y > 28 ? 19 : 26), y, 0.4, -8.6, m.dark, 0.2))
    );
  }
  parts.push(box(0, 38.6, -9.6, 96, 1.8, 9, m.shell));
  for (let i = -5; i <= 5; i++) {
    // Three are down. The channel crosses the gap on a bent rail of gold.
    if (i > 2 && i < 5) continue;
    parts.push(...arch(i * 8.6, 41.4, -11, 2.8, 1.3, 7, m, 5), box(i * 8.6 - 4.3, 41.6, -9, 1.7, 5.6, 5.4, m.coat));
  }
  parts.push(
    box(-13.6, 47.4, -9, 62, 1.9, 8, m.shell),
    box(-13.6, 48.8, -8, 62, 0.8, 5, m.water),
    strip(-44, 49.3, 17.4, 49.3, 0.4, -4.6, m.lamp, 0.3),
    strip(17, 47, 27, 43, 1.2, -8, m.gold, 4),
    strip(39, 47.4, 48, 47.4, 1.9, -9, m.shell, 8)
  );
  // The garden has climbed all of it.
  for (const [x, y, r, hue] of [
    [-39, 52, 5.4, 0],
    [-30, 53, 4, 1],
    [-5, 52, 3.4, 4],
    [8, 53, 4.6, 0],
    [42, 45, 5, 1],
    [31, 14, 4, 2],
    [-36, 13, 3.6, 1],
  ] as const)
    parts.push(strip(x, y - r - 3, x + 0.6, y, 0.9, -8, m.bark, 0.9), ...crown(x, y, -7, r, random, m, hue));
  for (const x of [-41, -34, -24.6, -19, -11, -3, 6, 13, 24.4, 30, 41])
    parts.push(...ivy(x, Math.abs(x) < 23 ? 38 : 37 - random() * 6, -4, 7 + random() * 11, random, m));
  return stand(parts);
}

function near() {
  const m = gardenStone();
  const random = createSeededRandom('aqueduct near');
  const parts: THREE.Object3D[] = [];
  for (const side of [-1, 1]) {
    const x = side * 42;
    const tall = side < 0 ? 58 : 40;
    parts.push(
      drum(x, -30, 0, 3, tall, m.shell, 2.5),
      ...Array.from({ length: 6 }, (_, i) =>
        strip(x - 2.4 + i * 0.96, -26, x - 2 + i * 0.8, tall - 32, 0.24, 2.7, m.coat, 0.2)
      ),
      drum(x, -30, 0, 4.6, 5, m.coat, 3.6),
      drum(x, tall - 30, 0, 2.6, 2.6, m.gold, 4.4),
      hoop(x, tall - 31, 0, 2.9, 0.5, m.gold),
      ...ivy(x - side * 2.4, tall - 30, 3, 21, random, m),
      ...ivy(x + side * 1.4, tall - 30, 3, 13, random, m),
      ...crown(x + side * 1.5, tall - 24, 0, side < 0 ? 5 : 6.4, random, m, side < 0 ? 1 : 0)
    );
  }
  // Rain bowls on chains under the one branch that reaches across.
  parts.push(strip(-42, 30, -21, 41, 1.6, 0, m.bark, 1.6), strip(-22, 40.6, -11, 41.4, 0.9, 0, m.bark, 0.9));
  for (const [x, y, long] of [
    [-30, 36, 8],
    [-22, 40.4, 13],
    [-14, 41, 7],
  ] as const)
    parts.push(
      strip(x, y, x, y - long, 0.24, 0, m.gold, 0.2),
      drum(x, y - long - 1.6, 0, 0.8, 1.8, m.gold, 2.6),
      ellipsoid(x, y - long + 0.3, 0.6, 2.1, 0.5, 1.6, m.lamp)
    );
  parts.push(...crown(-18, 44, 0, 4.6, random, m, 1), ...crown(-9, 43, 0, 3, random, m, 4));
  return stand(parts);
}

/** The wheel that lifts the water. */
function wheel() {
  const m = gardenStone();
  const root = cog(24, 16, 8, { rim: m.gold, web: m.bark, hub: m.gold, pin: m.hot });
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const bucket = box(Math.cos(a) * 26.4, Math.sin(a) * 26.4, 1, 4.4, 3, 4, m.accent);
    bucket.rotation.z = a;
    const full = box(Math.cos(a) * 26.4, Math.sin(a) * 26.4, 3.1, 3.2, 1.8, 0.4, m.water);
    full.rotation.z = a;
    root.add(bucket, full);
  }
  return root;
}

export const aqueductGate: GateModel = { far, near, parts: [wheel] };
