import * as THREE from 'three';
import { craftMaterials } from '../craft';
import { box, ellipsoid, slab } from '../kit';
import { strip } from '../lightCraftParts';
import { createSeededRandom } from '../../utils/seededRandom';
import { drum, hoop, lancet, stand, tower, type GateModel } from './kit';

export const nightStone = () =>
  craftMaterials({
    shell: '#8f86b4',
    coat: '#4a4370',
    accent: '#7a5cc0',
    glow: '#ffb45e',
    hot: '#fff0c8',
    wear: 0.8,
    metalness: 0.08,
    calm: 0.1,
  });
type Stone = ReturnType<typeof nightStone>;

/** Half a pointed arch from (half, foot) to the crown over the road. `point` runs from a round head to a straight gable. */
const ogive = (side: number, half: number, foot: number, tall: number, u: number, point = 0.42) => {
  const a = (u * Math.PI) / 2;
  return [side * Math.cos(a) * half, foot + tall * ((1 - point) * Math.sin(a) + point * (1 - Math.cos(a)))] as const;
};
function vault(half: number, foot: number, tall: number, wide: number, z: number, skin: THREE.Material, deep: number) {
  const steps = 18;
  return [-1, 1].flatMap((side) =>
    Array.from({ length: steps }, (_, i) =>
      strip(
        ...ogive(side, half, foot, tall, i / steps),
        ...ogive(side, half, foot, tall, (i + 1.12) / steps),
        wide,
        z,
        skin,
        deep
      )
    )
  );
}
/** Slender spire with crockets up both edges. */
function spire(x: number, y: number, z: number, wide: number, tall: number, m: Stone, skin: THREE.Material) {
  return [
    tower(x, y, z, wide, 0.3, tall, skin),
    ellipsoid(x, y + tall + 0.6, z, 0.5, 1.1, 0.5, m.edge),
    ...[0.2, 0.42, 0.64].flatMap((u) =>
      [-1, 1].map((k) => ellipsoid(x + k * (wide / 2) * (1 - u) * 1.02, y + tall * u, z + 0.5, 0.55, 0.8, 0.5, m.shell))
    ),
  ];
}

const ROSE = { y: 31.4, r: 7 };
/** Umbral Rook: the night gate. Its windows are hooded from above, so only somebody on the road sees them lit. */
function far() {
  const m = nightStone();
  const random = createSeededRandom('night gate');
  const parts: THREE.Object3D[] = [];
  const warm = new THREE.MeshStandardMaterial({ color: '#1a0c04', emissive: '#ff9d42', emissiveIntensity: 1.15 });
  const late = new THREE.MeshStandardMaterial({ color: '#12081c', emissive: '#b98cff', emissiveIntensity: 0.9 });
  const lit = (chance: number) => (random() > chance ? m.dark : random() < 0.16 ? late : warm);
  // The wall itself, with a pointed door the road runs through and a gable over the rose.
  const door = Array.from({ length: 33 }, (_, i) =>
    i <= 16 ? ogive(1, 16, 0, 21, i / 16) : ogive(-1, 16, 0, 21, (32 - i) / 16)
  );
  parts.push(
    slab(
      [
        [16, -30],
        ...door.map(([x, y]) => [x, y] as const),
        [-16, -30],
        [-26, -30],
        [-26, 27],
        [-11, 29],
        [0, 46],
        [11, 29],
        [26, 27],
        [26, -30],
      ],
      3,
      0.2,
      m.coat,
      -13
    ),
    ...vault(17.4, 0, 22.6, 2.6, -8.6, m.shell, 2.6),
    ...vault(15.4, 0, 20.2, 0.8, -6.6, m.coat, 1.4),
    ...vault(14.6, 0, 19.2, 0.34, -6.2, m.dim, 0.4),
    ...[-1, 1].flatMap((k) => [
      strip(k * 11.6, 28.8, 0, 47.2, 1.3, -9.4, m.shell, 2.4),
      strip(k * 26, 27.4, k * 11, 29.4, 1.2, -9.4, m.shell, 2.2),
      ...spire(k * 11.6, 28.6, -9, 2.8, 12, m, m.accent),
      // Two storeys of rooms beside the door.
      ...[-6, 1, 8].flatMap((y) => lancet(k * 21.6, y, -9.6, 1.9, 4.2, m.shell, lit(0.8))),
      ...[17.6, 21.6].flatMap((x) => lancet(k * x, 17.4, -9.6, 1.9, 5.4, m.shell, lit(0.85))),
    ]),
    ellipsoid(0, 48.4, -9, 0.8, 1.6, 0.8, m.edge)
  );
  for (const side of [-1, 1]) {
    const x = side * 33;
    parts.push(
      tower(x, -30, -9, 17, 14.6, 38, m.coat),
      box(x, 8, -9, 16.4, 1.2, 16.4, m.shell),
      tower(x, 8.4, -9, 13.4, 12.2, 19, m.coat),
      box(x, 27.8, -9, 14, 1.2, 14, m.shell),
      ...spire(x, 28.2, -9, 11, 26, m, m.accent),
      ...[-1, 1].flatMap((k) => spire(x + k * 5.8, 28.2, -3, 2.5, 9, m, m.shell)),
      // The hooded bell stage: two tall lights under one deep brow.
      ...[-1, 1].flatMap((k) => lancet(x + k * 2.8, 10.6, -2.6, 3.2, 12, m.shell, warm)),
      ...[-1, 1].flatMap((k) =>
        [13, 16, 19].map((y) => strip(x + k * 2.8 - 1.6, y, x + k * 2.8 + 1.6, y, 0.3, -1.4, m.dark))
      ),
      ...[-1, 1].map((k) => strip(x + k * 2.8, 10.6, x + k * 2.8, 22, 0.3, -1.4, m.dark)),
      strip(x - 6.6, 23.4, x, 26.8, 0.9, -1.2, m.shell, 2.6),
      strip(x + 6.6, 23.4, x, 26.8, 0.9, -1.2, m.shell, 2.6)
    );
    // Rows of small windows below, each somebody's home.
    for (let row = 0; row < 3; row++)
      for (let i = -2; i <= 2; i++)
        parts.push(...lancet(x + i * 2.7, -7.4 + row * 5, -0.9 - row * 0.12, 1.3, 2.9, m.steel, lit(0.66)));
    // Flying buttress stepping down to the outside.
    parts.push(
      tower(x + side * 11.6, -30, -5, 4.4, 3.2, 40, m.shell),
      ...spire(x + side * 11.6, 10, -5, 3.2, 10, m, m.coat),
      strip(x + side * 11.6, 8, x + side * 6, 19, 1.4, -6, m.shell, 2)
    );
  }
  const collar = new THREE.Mesh(new THREE.TorusGeometry(ROSE.r + 1, 1, 12, 80), m.shell);
  collar.position.set(0, ROSE.y, -9);
  parts.push(collar);
  return stand(parts);
}

function near() {
  const m = nightStone();
  const parts: THREE.Object3D[] = [
    ...vault(41, 13, 33, 1.8, 0, m.coat, 2.4),
    ...vault(39.4, 13, 31.4, 0.6, 1, m.shell, 1),
  ];
  for (const side of [-1, 1]) {
    const x = side * 41;
    // A clustered pier: one shaft for each family that paid for a stone.
    parts.push(
      ...[-2, 0, 2].map((dx, i) => drum(x + dx, -30, i === 1 ? 1.4 : 0, 1.3, 45, i === 1 ? m.shell : m.coat)),
      ...[-16, -2, 13].map((y) => hoop(x, y, 0.4, 3.2, 0.5, m.shell)),
      drum(x, 14, 0, 2.6, 3, m.coat, 4.4),
      ...spire(x, 17, -1, 4, 14, m, m.accent),
      // Lantern on a bracket, shaded from the sky.
      strip(x, 4, x - side * 6.6, 7.4, 0.6, 1.2, m.steel, 0.6),
      ellipsoid(x - side * 6.6, 3.2, 1.4, 1.2, 1.7, 1.2, m.lamp),
      drum(x - side * 6.6, 5, 1.4, 2.5, 1.6, m.coat, 0.4)
    );
  }
  return stand(parts);
}

/** The rose shows the eclipse: a dark moon in the middle, and twelve hours of light around it. */
function rose() {
  const m = nightStone();
  const pane = (colour: string, strength: number) =>
    new THREE.MeshStandardMaterial({
      color: '#0a0612',
      emissive: colour,
      emissiveIntensity: strength,
      side: THREE.DoubleSide,
    });
  const panes = [pane('#ff7a1c', 0.85), pane('#8a2cff', 0.95), pane('#ffb347', 0.95), pane('#3357ff', 0.95)];
  const root = new THREE.Group();
  const R = 28;
  const ring = (r: number, tube: number, skin: THREE.Material, z = 0.6) => {
    const mesh = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 8, 90), skin);
    mesh.position.z = z;
    return mesh;
  };
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2,
      half = Math.PI / 12;
    const cell = (r0: number, r1: number, skin: THREE.Material) => {
      const mesh = new THREE.Mesh(new THREE.RingGeometry(r0, r1, 10, 1, a - half * 0.94, half * 1.88), skin);
      return mesh;
    };
    root.add(cell(9, 17.6, panes[i % 2 ? 1 : 0]!), cell(18.4, R - 1, panes[i % 2 ? 2 : 3]!));
    const b = a + half;
    root.add(
      strip(Math.cos(b) * 8, Math.sin(b) * 8, Math.cos(b) * R, Math.sin(b) * R, 1, 0.6, m.shell, 1),
      strip(Math.cos(a) * 18, Math.sin(a) * 18, Math.cos(a) * R, Math.sin(a) * R, 0.6, 0.5, m.shell, 0.8)
    );
    const eye = ring(2.6, 0.5, m.shell);
    eye.position.set(Math.cos(a) * 22.6, Math.sin(a) * 22.6, 0.6);
    root.add(eye, ellipsoid(Math.cos(a) * 22.6, Math.sin(a) * 22.6, 0.3, 2.3, 2.3, 0.3, panes[(i + 1) % 4]!));
  }
  const moon = new THREE.Mesh(new THREE.CircleGeometry(6.8, 48), m.dark);
  moon.position.z = 0.8;
  root.add(ring(R, 1.5, m.shell), ring(18, 0.7, m.shell), ring(8, 1, m.shell), ring(7, 0.35, m.hot, 1), moon);
  return root;
}

/** The great lamp the gate is named after, on forty links of chain. */
function lamp() {
  const m = nightStone();
  const root = new THREE.Group();
  root.add(
    ...Array.from({ length: 14 }, (_, i) => {
      const link = new THREE.Mesh(new THREE.TorusGeometry(1, 0.28, 6, 18), m.steel);
      link.position.y = 28 - i * 1.9;
      link.scale.x = i % 2 ? 0.35 : 0.8;
      return link;
    }),
    drum(0, -3, 0, 7.4, 4, m.coat, 1.2),
    hoop(0, -3, 0, 7.4, 0.6, m.shell),
    drum(
      0,
      -18,
      0,
      4.2,
      14,
      new THREE.MeshStandardMaterial({ color: '#3a1a06', emissive: '#ffa64a', emissiveIntensity: 1.5 }),
      5.2
    ),
    ellipsoid(0, -11, 4.6, 2, 3.4, 1, m.hot),
    ...[0, 1, 2, 3, 4].map((i) =>
      strip((i - 2) * 2.1, -18, (i - 2) * 2.7, -4, 0.6, 5.4 - Math.abs(i - 2) * 1.2, m.coat, 0.5)
    ),
    hoop(0, -11, 0, 5, 0.4, m.shell),
    drum(0, -21, 0, 1.4, 3, m.shell, 4.8),
    ellipsoid(0, -22.4, 0, 1.2, 1.8, 1.2, m.edge)
  );
  return root;
}

export const cathedralGate: GateModel = { far, near, parts: [rose, lamp] };
