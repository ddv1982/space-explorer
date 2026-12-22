import * as THREE from 'three';
import { craftMaterials } from '../craft';
import { box, ellipsoid, slab } from '../kit';
import { strip } from '../lightCraftParts';
import { drum, hoop, lancet, stand, tower, truss, type GateModel } from './kit';

const palette = () => ({
  ...craftMaterials({
    shell: '#8a5f4c',
    coat: '#4a3f47',
    accent: '#d9601c',
    glow: '#ff9a3c',
    hot: '#ffe2a0',
    wear: 0.9,
    metalness: 0.3,
    calm: 0.35,
  }),
  fire: new THREE.MeshStandardMaterial({ color: '#1a0500', emissive: '#ff5a14', emissiveIntensity: 1.5 }),
});

/** Cinderreach: two blast furnaces, a gantry between them and a ladle that never stopped pouring. */
function far() {
  const m = palette();
  const parts: THREE.Object3D[] = [];
  for (const side of [-1, 1]) {
    const x = side * 35;
    parts.push(
      tower(x, -28, -6, 22, 15, 38, m.coat),
      drum(x, 10, -6, 7.6, 20, m.shell, 6),
      drum(x, 30, -6, 6, 7, m.coat, 7.4),
      drum(x, 37, -6, 5.2, 12, m.shell, 3.6),
      drum(x + side * 1, 49, -6, 3.4, 7, m.coat, 3.9),
      hoop(x, 10.4, -6, 7.9, 0.7, m.steel),
      hoop(x, 16, -6, 7.2, 0.35, m.edge),
      hoop(x, 23, -6, 6.7, 0.35, m.edge),
      hoop(x, 30, -6, 6.4, 0.7, m.steel),
      hoop(x, 37, -6, 7.4, 0.6, m.steel),
      hoop(x + side, 56, -6, 3.9, 0.5, m.accent),
      // The furnace mouth faces the road.
      ...lancet(x - side * 0.4, -5, 3.2, 9, 13, m.steel, m.fire),
      ...[-3, -1, 1, 3].map((i) => strip(x + i, -5, x + i, 8 - Math.abs(i) * 0.7, 0.5, 4.6, m.dark, 0.5)),
      ...[13.5, 19.5, 25.6].flatMap((y, i) =>
        [-1, 1].flatMap((k) => lancet(x + k * 2.6, y, 0.4 - i * 0.5, 1.5, 2.6, m.steel, m.lamp))
      ),
      // Blast pipe swings round the outside.
      drum(x + side * 9.4, -28, -3, 1.9, 54, m.steel),
      hoop(x + side * 9.4, 4, -3, 2.1, 0.4, m.edge),
      hoop(x + side * 9.4, 18, -3, 2.1, 0.4, m.edge),
      strip(x + side * 9.4, 26, x + side * 4, 34, 3.4, -3, m.steel, 3.2),
      // Stair and landing for scale.
      ...Array.from({ length: 9 }, (_, i) => box(x - side * (9.6 - i * 0.5), -8 + i * 2, 2.6, 2.2, 0.35, 2, m.edge)),
      box(x - side * 6.5, 10.6, 3, 7, 0.5, 4, m.steel),
      strip(x - side * 3, 13, x - side * 10, 13, 0.25, 5, m.edge),
      ellipsoid(x + side, 56, -6, 2.4, 1.2, 2.4, m.fire)
    );
  }
  const low = (x: number) => 35 + 4 * (1 - (x / 30) ** 2);
  const high = (x: number) => 43 + 3 * (1 - (x / 30) ** 2);
  parts.push(
    ...truss(-30, 30, low, high, -4, 12, m.shell, m.steel),
    ...truss(-30, 30, low, high, 0, 12, m.accent, m.steel),
    box(0, 47, -2, 64, 0.8, 5, m.coat),
    ...Array.from({ length: 23 }, (_, i) => strip(-30 + i * 2.7, 47, -30 + i * 2.7, 49.6, 0.22, 0.6, m.edge)),
    strip(-30, 49.6, 30, 49.6, 0.3, 0.6, m.edge),
    ...[-22, -7, 9, 24].map((x) => ellipsoid(x, 34.6, 1, 0.9, 1.1, 0.9, m.hot)),
    // Trolley, chains and the ladle.
    box(-12, 40, 1.6, 10, 3, 5, m.accent),
    ...[-15.4, -8.6].flatMap((x) =>
      Array.from({ length: 8 }, (_, i) => ellipsoid(x, 37.6 - i * 1.5, 2, 0.42, 0.86, 0.42, i % 2 ? m.edge : m.steel))
    )
  );
  const ladle = new THREE.Group();
  ladle.add(
    drum(0, -5.6, 0, 4.2, 10.4, m.coat, 5.4),
    hoop(0, 4.7, 0, 5.4, 0.55, m.edge),
    hoop(0, 0.6, 0, 5, 0.42, m.accent),
    hoop(0, -3, 0, 4.6, 0.42, m.steel),
    drum(0, 4.2, 0, 4.8, 0.5, m.hot),
    slab(
      [
        [4.2, 3.4],
        [7.8, 5.4],
        [7.4, 4.2],
        [4.6, 1],
      ],
      3,
      0.2,
      m.coat,
      -1.5
    ),
    box(6, 4.6, 0, 3.4, 0.4, 2.2, m.hot)
  );
  ladle.rotation.set(0.24, 0, -0.42);
  ladle.position.set(-12, 25, 2);
  parts.push(ladle, strip(-15.6, 26, -15.6, 22, 0.8, 6, m.steel, 0.8), strip(-8.4, 27, -8.4, 22, 0.8, 6, m.steel, 0.8));
  return stand(parts);
}

/** The front columns: older iron, close enough to read the bolts. */
function near() {
  const m = palette();
  const parts: THREE.Object3D[] = [];
  for (const side of [-1, 1]) {
    const x = side * 40;
    parts.push(
      drum(x, -32, 0, 3.9, 77, m.coat, 3),
      drum(x + side * 5, -32, -2, 1.4, 76, m.steel),
      ...[-22, -14, -6, 2, 10, 18, 26, 34].map((y) => hoop(x, y, 0, 3.7 - y * 0.012, 0.5, y % 4 ? m.edge : m.steel)),
      box(x, -4, 3.4, 5.4, 3, 0.8, m.accent),
      ...[-1.8, 0, 1.8].map((i) => strip(x + i - 0.6, -5.4, x + i + 0.6, -2.6, 0.7, 4, m.dark, 0.3)),
      ...lancet(x, 12.5, 3, 2, 3.6, m.steel, m.lamp),
      ellipsoid(x - side * 4.6, 28, 1.6, 1.1, 1.3, 1.1, m.hot),
      strip(x, 30.4, x - side * 4.6, 29.6, 0.5, 1.6, m.steel, 0.5),
      // Knee brace into the arch.
      strip(x - side * 1, 30, x - side * 14, 45, 1.8, 0, m.coat, 1.8),
      strip(x - side * 1, 24, x - side * 9, 42, 0.9, 0, m.steel, 1)
    );
  }
  const low = (x: number) => 45 + 3.6 * (1 - (x / 42) ** 2);
  parts.push(...truss(-42, 42, low, (x) => low(x) + 5.4, 0, 14, m.coat, m.steel));
  for (const x of [-20, 3, 17]) {
    const drop = x === 3 ? 7 : 4.6;
    for (let i = 0; i < drop; i++)
      parts.push(ellipsoid(x, low(x) - 1 - i * 1.5, 0.4, 0.42, 0.86, 0.42, i % 2 ? m.edge : m.steel));
  }
  return stand(parts);
}

export const foundryGate: GateModel = { far, near };
