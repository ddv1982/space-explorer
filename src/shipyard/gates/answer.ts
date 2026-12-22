import * as THREE from 'three';
import { craftMaterials } from '../craft';
import { box, ellipsoid, slab } from '../kit';
import { strip } from '../lightCraftParts';
import { drum, hoop, lancet, stand, tower, type GateModel } from './kit';

export const dawnStone = () => ({
  ...craftMaterials({
    shell: '#ecd3a6',
    coat: '#7d5a72',
    accent: '#cf8a3a',
    glow: '#ffcf6e',
    hot: '#fffbe8',
    wear: 0.6,
    metalness: 0.12,
    calm: 0.35,
  }),
  gold: new THREE.MeshStandardMaterial({ color: '#dba23e', metalness: 0.8, roughness: 0.26 }),
  deep: new THREE.MeshPhysicalMaterial({
    color: '#e0641c',
    roughness: 0.06,
    clearcoat: 1,
    emissive: '#8f2a04',
    emissiveIntensity: 0.8,
    flatShading: true,
  }),
  prism: new THREE.MeshPhysicalMaterial({
    color: '#ffb04a',
    roughness: 0.06,
    clearcoat: 1,
    emissive: '#b34f08',
    emissiveIntensity: 0.7,
    flatShading: true,
  }),
});
const LENS = 31;
const LAMPS = 14;

/** Solenne: the house of the first lamp. Fourteen stand around the lens, and each one faces a world. */
function far() {
  const m = dawnStone();
  const parts: THREE.Object3D[] = [];
  const warm = m.lamp;
  for (const side of [-1, 1]) {
    const x = side * 33;
    parts.push(
      tower(x, -30, -9, 17, 13, 46, m.shell),
      box(x, 16.4, -9, 15.6, 1.6, 15.6, m.gold),
      tower(x, 17, -9, 11, 9.4, 17, m.coat),
      box(x, 34.4, -9, 12.4, 1.4, 12.4, m.gold),
      drum(x, 35, -9, 4, 6.4, m.dark),
      ...[-3.4, -1.1, 1.1, 3.4].map((k) => strip(x + k, 35, x + k, 41.4, 0.6, -4.6, m.gold, 0.6)),
      ellipsoid(x, 38, -6, 2.4, 2.8, 2, m.hot),
      drum(x, 41.2, -9, 5.6, 6, m.accent, 0.6),
      ellipsoid(x, 48, -9, 0.8, 1.5, 0.8, m.gold),
      ...lancet(x, 20.6, -3.8, 4.4, 10.4, m.gold, warm),
      strip(x, 20.6, x, 30.6, 0.3, -2.6, m.dark),
      ...[-3.6, 0, 3.6].flatMap((k) => lancet(x + k, 4, -1.6, 1.9, 7, m.gold, warm)),
      ...[-4.2, 0, 4.2].flatMap((k) => lancet(x + k, -9, -0.6, 2.1, 7, m.coat, k ? m.dark : warm))
    );
  }
  // The great ring that holds the lens, on two arms from the towers.
  for (const [r, tube, skin] of [
    [20.6, 1.7, m.gold],
    [23.6, 0.7, m.shell],
    [18.4, 0.4, m.lamp],
  ] as const) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 12, 100), skin);
    ring.position.set(0, LENS, -11);
    parts.push(ring);
  }
  for (const side of [-1, 1])
    parts.push(
      strip(side * 28, 22, side * 20, LENS - 3, 2.2, -11, m.gold, 2.6),
      strip(side * 28, 33.6, side * 20, LENS + 3, 2.2, -11, m.gold, 2.6)
    );
  for (let i = 0; i < LAMPS; i++) {
    const a = ((i + 0.5) / LAMPS) * Math.PI * 2;
    const x = Math.cos(a) * 23.6,
      y = LENS + Math.sin(a) * 23.6;
    parts.push(
      drum(x, y - 1.4, -9, 1.5, 0.8, m.gold),
      ellipsoid(x, y + 0.6, -8.4, 1.3, 1.7, 1.1, i === 3 ? m.hot : m.lamp),
      hoop(x, y + 2.3, -9, 0.7, 0.3, m.gold)
    );
  }
  return stand(parts);
}

function near() {
  const m = dawnStone();
  const parts: THREE.Object3D[] = [];
  for (const side of [-1, 1]) {
    const x = side * 42;
    parts.push(
      tower(x, -30, 0, 6, 4.4, 50, m.coat),
      ...[-22, -8, 6].map((y) => box(x, y, 0, 6.4 - (y + 22) * 0.03, 1.2, 6, m.gold)),
      box(x, 20.6, 0, 6.6, 1.4, 6.6, m.gold),
      ...lancet(x, 6.8, 2.6, 1.7, 8, m.gold, m.lamp),
      strip(x, 21, x - side * 2, 34, 1.3, 0, m.gold, 1.4),
      strip(x - side * 2, 34, x - side * 11, 41, 1.1, 0, m.gold, 1.2),
      strip(x - side * 0.8, 27, x - side * 7.4, 38, 0.6, 0, m.gold, 0.6),
      // A lamp for whoever is still on the road.
      strip(x - side * 11, 41, x - side * 11, 37.4, 0.4, 0, m.steel, 0.3),
      drum(x - side * 11, 36, 0, 2.6, 1.8, m.accent, 0.5),
      ellipsoid(x - side * 11, 33.8, 0, 1.6, 2.4, 1.6, m.hot),
      ...[-1.5, 0, 1.5].map((k) =>
        strip(x - side * 11 + k, 31.6, x - side * 11 + k * 1.2, 36.2, 0.24, 1.7, m.gold, 0.2)
      ),
      drum(x - side * 11, 30.6, 0, 1.4, 1, m.gold, 2)
    );
  }
  return stand(parts);
}

/** The lens: rings of cut glass around one flame. */
function lens() {
  const m = dawnStone();
  const root = new THREE.Group();
  for (const [r, count, wide] of [
    [9, 12, 5],
    [15.4, 20, 5],
    [21.6, 28, 4.8],
  ] as const)
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const half = ((Math.PI * r) / count) * 0.94;
      const cut = slab(
        [
          [-half * 0.8, -wide / 2],
          [half * 0.8, -wide / 2],
          [half * 1.12, wide / 2],
          [-half * 1.12, wide / 2],
        ],
        1,
        0.7,
        i % 4 ? m.prism : m.deep
      );
      cut.position.set(Math.cos(a) * r, Math.sin(a) * r, 0);
      cut.rotation.set(0.3, 0, a - Math.PI / 2);
      root.add(cut);
    }
  for (const r of [6, 12.2, 18.6, 25]) root.add(new THREE.Mesh(new THREE.TorusGeometry(r, 0.5, 8, 90), m.gold));
  root.add(ellipsoid(0, 0, 0.6, 5, 5, 2, m.hot));
  return root;
}

export const answerGate: GateModel = { far, near, parts: [lens] };
