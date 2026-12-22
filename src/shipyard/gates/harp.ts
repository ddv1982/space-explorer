import * as THREE from 'three';
import { craftMaterials } from '../craft';
import { ellipsoid, slab } from '../kit';
import { strip, type Pt } from '../lightCraftParts';
import { createSeededRandom } from '../../utils/seededRandom';
import { drum, hoop, stand, type GateModel } from './kit';
import { crag, seamless, weathered } from './natural';
import { taper } from './ribs';

export const ferryStone = () => ({
  ...craftMaterials({
    shell: '#dfe6d8',
    coat: '#3d6e63',
    accent: '#c8874a',
    glow: '#7dffc8',
    hot: '#ffe6b0',
    wear: 0.6,
    metalness: 0.12,
    calm: 0.35,
  }),
  chalk: weathered('#eef0e4', '#8fb27a', 0.42),
  reef: weathered('#5d7f80', '#5f9a4c', 0.85),
  brass: seamless('#d9a04c', 0.6, 0.3),
  leaf: seamless('#3fa07a', 0, 0.6),
  young: seamless('#8fd07a', 0, 0.7),
  straw: seamless('#d8d08a', 0, 0.8),
  rope: seamless('#c98a52', 0, 0.9),
  wire: new THREE.MeshStandardMaterial({ color: '#1d4a3c', emissive: '#1fd08a', emissiveIntensity: 0.8 }),
  violet: new THREE.MeshStandardMaterial({ color: '#33245c', emissive: '#8a4dff', emissiveIntensity: 0.9 }),
});
type Skins = ReturnType<typeof ferryStone>;

type At = readonly [number, number, number];
const LEFT: readonly At[] = [
  [-41, -31, -8],
  [-43, -6, -9],
  [-39, 22, -9],
  [-24, 45, -9],
  [2, 53, -9],
  [27, 47, -9],
];
const RIGHT: readonly At[] = [
  [41, -31, -11],
  [43, -8, -11],
  [41, 10, -11],
  [33, 24, -11],
  [22, 30, -11],
];
const along = (points: readonly At[]) => new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));

/** A scallop: ribs of shell fanned out from one hinge. */
export function scallop(x: number, y: number, z: number, r: number, m: Skins) {
  const ribs = 9;
  const edge = (i: number, reach: number): Pt => {
    const a = Math.PI * (0.06 + (0.88 * i) / ribs);
    return [x + Math.cos(a) * r * reach, y + Math.sin(a) * r * reach];
  };
  return Array.from({ length: ribs }, (_, i) =>
    slab(
      [edge(i, 0.12), edge(i, 0.94), edge(i + 0.5, 1.06), edge(i + 1, 0.94), edge(i + 1, 0.12)],
      0.7,
      0.3,
      i % 2 ? m.chalk : m.rope,
      z
    )
  );
}

/** Lumen Gate: in fog the ferries steered by its note. The wind plays it, and the aurora comes down the strings. */
function far() {
  const m = ferryStone();
  const random = createSeededRandom('harp');
  const parts: THREE.Object3D[] = [
    taper(LEFT, (u) => 6.2 * (1 - u) ** 0.8 + 1.1, m.chalk),
    taper(RIGHT, (u) => 5.6 * (1 - u) ** 0.8 + 1, m.chalk),
  ];
  const crown = along(LEFT),
    heel = along(RIGHT);
  // The strings: from the crown down to the short arm, and a second fan back into the tall one.
  for (let i = 0; i < 13; i++) {
    const u = i / 12;
    const a = crown.getPointAt(0.97 - 0.32 * u),
      b = heel.getPointAt(0.97 - 0.62 * u);
    parts.push(
      strip(a.x, a.y, b.x, b.y, 0.62, -10, i % 4 === 3 ? m.violet : m.wire, 0.3),
      ellipsoid(a.x, a.y - 0.6, -7.6, 0.9, 0.9, 0.7, m.brass),
      ellipsoid(b.x, b.y + 0.4, -8.4, 0.8, 0.8, 0.7, m.brass)
    );
  }
  for (let i = 0; i < 8; i++) {
    const u = i / 7;
    const a = crown.getPointAt(0.62 - 0.2 * u),
      b = crown.getPointAt(0.2 + 0.13 * u);
    parts.push(strip(a.x, a.y, b.x, b.y, 0.55, -7, i % 3 === 1 ? m.violet : m.wire, 0.3));
  }
  // Collars of brass, each with the lamp of one ferry.
  for (const [points, stops] of [
    [crown, [0.16, 0.3, 0.44]],
    [heel, [0.26, 0.48]],
  ] as const)
    for (const at of stops) {
      const p = points.getPointAt(at),
        t = points.getTangentAt(at);
      const collar = new THREE.Mesh(
        new THREE.TorusGeometry((points === crown ? 6 : 5.4) * (1 - at) ** 0.8 + 1.3, 0.5, 10, 40),
        m.brass
      );
      collar.position.copy(p);
      collar.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), t);
      parts.push(collar, ellipsoid(p.x, p.y, p.z + 7 * (1 - at) ** 0.8 + 1.2, 1.2, 1.6, 0.8, m.lamp));
    }
  const tip = crown.getPointAt(1);
  parts.push(
    drum(tip.x + 1.4, tip.y - 1, -9, 2, 1.4, m.brass, 1.2),
    ellipsoid(tip.x + 1.4, tip.y + 2.4, -9, 1.6, 2.4, 1.6, m.hot),
    ...scallop(-41, -9, 0.4, 6.4, m),
    ...scallop(42, -11, -1.6, 5.6, m)
  );
  // The footings are the same rock the shelf is made of.
  for (const side of [-1, 1])
    for (let i = 0; i < 9; i++) {
      const out = (i % 5) - 2;
      const r = 8.4 - Math.abs(out) * 1.5 + random() * 2;
      parts.push(
        crag(
          side * 41 + out * 4.6,
          -31 + (i > 4 ? 5.5 : 0) + random() * 2,
          -5 + (i > 4 ? -2 : 3),
          r,
          `harp ${side} ${i}`,
          m.reef
        )
      );
    }
  return stand(parts);
}

function near() {
  const m = ferryStone();
  const parts: THREE.Object3D[] = [];
  for (const side of [-1, 1]) {
    const arm: At[] = [
      [side * 45, -31, 0],
      [side * 46, -4, 0],
      [side * 44, 20, 0],
      [side * 37, 36, 0],
      [side * 27, 42, 0],
    ];
    parts.push(
      taper(arm, (u) => 2.9 * (1 - u) + 0.5, m.chalk),
      // A mooring lamp on a ferry hook.
      strip(side * 27, 42, side * 27, 36.6, 0.36, 0, m.brass, 0.3),
      drum(side * 27, 35, 0, 2.3, 1.8, m.brass, 0.5),
      ellipsoid(side * 27, 32.9, 0, 1.5, 2.3, 1.5, m.hot),
      ...[-1.4, 0, 1.4].map((k) => strip(side * 27 + k, 30.7, side * 27 + k * 1.2, 35.2, 0.22, 1.6, m.brass, 0.2)),
      drum(side * 27, 29.7, 0, 1.3, 1, m.brass, 1.8),
      ...[-10, 4].map((y) => hoop(side * 45.8, y, 0, 3.2, 0.5, m.brass)),
      // Rope, wound for whoever ties up next.
      ...[0, 1, 2, 3].map((i) => hoop(side * 45.6, -3.6 + i * 1.1, 0, 3, 0.55, m.rope)),
      ...[-1, 0, 1].map((i) =>
        crag(side * 45 + i * 4.4, -30 + (i ? 0 : 2), 3, 6.4 - Math.abs(i) * 1.4, `harp near ${side} ${i}`, m.reef)
      )
    );
  }
  return stand(parts);
}

/** The ferry bell, with its rope. */
function bell() {
  const m = ferryStone();
  const root = new THREE.Group();
  const profile = [
    [0, 9],
    [2.6, 8.8],
    [4, 7.4],
    [4.8, 3],
    [6, -3],
    [8.6, -7.4],
    [9.4, -9],
    [8.4, -9.2],
    [5.2, -3],
    [3.8, 3],
    [0, 6],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const cup = new THREE.Mesh(new THREE.LatheGeometry(profile, 60), m.brass);
  root.add(
    strip(0, 29, 0, 10, 0.9, 0, m.rope, 0.7),
    drum(0, 8.6, 0, 2.4, 2.4, m.brass, 1),
    hoop(0, 9, 0, 2.6, 0.5, m.rope),
    hoop(0, 5, 0, 4.8, 0.36, m.brass),
    hoop(0, -5.6, 0, 7.6, 0.4, m.brass),
    cup,
    strip(0, 4, 0, -11, 0.5, 0, m.brass, 0.4),
    ellipsoid(0, -11.6, 0, 1.9, 2.2, 1.9, m.hot),
    strip(0, -13, 0.8, -25, 0.6, 0, m.rope, 0.4),
    ellipsoid(0.8, -25.4, 0, 1, 1.5, 1, m.lamp)
  );
  return root;
}

export const harpGate: GateModel = { far, near, parts: [bell] };
