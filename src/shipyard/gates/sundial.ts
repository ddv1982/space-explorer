import * as THREE from 'three';
import { craftMaterials } from '../craft';
import { ellipsoid, slab } from '../kit';
import { strip } from '../lightCraftParts';
import { createSeededRandom } from '../../utils/seededRandom';
import { drum, hoop, stand, type GateModel } from './kit';
import { shard } from './lantern';

export const duskGlass = () => ({
  ...craftMaterials({
    shell: '#dfe6f6',
    coat: '#6478ae',
    accent: '#e59cc6',
    glow: '#ffc48a',
    hot: '#fff6e2',
    wear: 0.35,
    metalness: 0.35,
    calm: 0.5,
  }),
  gem: new THREE.MeshPhysicalMaterial({
    color: '#9cc8ff',
    roughness: 0.1,
    clearcoat: 1,
    emissive: '#2c5cc0',
    emissiveIntensity: 0.4,
    flatShading: true,
  }),
  rose: new THREE.MeshPhysicalMaterial({
    color: '#ffb3dc',
    roughness: 0.12,
    clearcoat: 1,
    emissive: '#a8387e',
    emissiveIntensity: 0.38,
    flatShading: true,
  }),
  pink: new THREE.MeshStandardMaterial({ color: '#000', emissive: '#ff7cba', emissiveIntensity: 2.6 }),
});
type Dusk = ReturnType<typeof duskGlass>;

/** An upright ring of cut segments. Every third one is a mirror. */
function ring(r: number, y: number, z: number, wide: number, count: number, m: Dusk, from = 0, to = 1) {
  const parts: THREE.Object3D[] = [];
  for (let i = 0; i < count; i++) {
    const u = (i + 0.5) / count;
    if (u < from || u > to) continue;
    const a = Math.PI * (1.16 - 1.32 * u);
    const half = ((r * Math.PI * 1.32) / count) * 0.46;
    const piece = slab(
      [
        [-half * 0.92, 0],
        [half * 0.92, 0],
        [half * 1.08, wide],
        [-half * 1.08, wide],
      ],
      3.4,
      0.4,
      i % 3 === 1 ? m.edge : i % 2 ? m.shell : m.coat
    );
    piece.position.set(Math.cos(a) * r, y + Math.sin(a) * r, z);
    piece.rotation.z = a - Math.PI / 2;
    parts.push(piece);
    if (i % 3 === 1)
      parts.push(
        ellipsoid(
          Math.cos(a) * (r + wide / 2),
          y + Math.sin(a) * (r + wide / 2),
          z + 4,
          0.8,
          0.8,
          0.5,
          i % 2 ? m.lamp : m.pink
        )
      );
  }
  return parts;
}

/** Ilyra: the twin dial. It keeps the time of two suns, and the sea keeps a copy. */
function dial(near: boolean) {
  const m = duskGlass();
  const random = createSeededRandom(near ? 'dial near' : 'dial far');
  const parts: THREE.Object3D[] = [];
  if (!near) {
    parts.push(...ring(29, 14, -10, 5, 31, m), ...ring(26.4, 14, -7, 1.1, 46, m));
    // Gnomons for both suns, raked to their own latitudes.
    for (const [side, skin] of [
      [-1, m.lamp],
      [1, m.pink],
    ] as const)
      parts.push(
        slab(
          [
            [side * 4, 48],
            [side * 9, 46.4],
            [side * 19, 57],
          ],
          1.6,
          0.2,
          m.shell,
          -9
        ),
        strip(side * 5, 48.6, side * 18.6, 56.8, 0.5, -6.8, skin, 0.4)
      );
  }
  for (const side of [-1, 1]) {
    const x = side * (near ? 41 : 30);
    parts.push(
      drum(x, -30, near ? 0 : -9, near ? 3 : 6.4, near ? 26 : 22, m.coat, near ? 2 : 5),
      hoop(x, near ? -5 : -8.6, near ? 0 : -9, near ? 2.2 : 5.2, 0.7, m.shell),
      hoop(x, -18, near ? 0 : -9, near ? 2.8 : 6, 0.5, m.accent)
    );
    for (let i = 0; i < (near ? 7 : 9); i++)
      parts.push(
        shard(
          x + side * (i - 3) * (near ? 1.7 : 2.4),
          near ? -14 : -20,
          (i % 3) - (near ? 0 : 6),
          (near ? 34 : 30) * (0.45 + random() * 0.7) * (1 - Math.abs(i - 3) * 0.09),
          1.1 + random() * 1.6,
          side * (3 - i) * 0.1,
          [m.gem, m.rose, m.gem, m.edge][i % 4]!
        )
      );
    if (near) {
      // Each side of the road looks at its own sunset.
      const skin = side < 0 ? m.lamp : m.pink;
      parts.push(
        strip(x, -6, x - side * 3, 36, 1.3, 0, m.shell, 1.6),
        hoop(x - side * 1.4, 14, 0, 1.4, 0.5, m.accent),
        strip(x - side * 3, 36, x - side * 12, 45, 1.1, 0, m.shell, 1.2),
        ellipsoid(x - side * 12, 41, 0, 2.6, 2.6, 2.6, skin),
        strip(x - side * 12, 45, x - side * 12, 43, 0.5, 0, m.edge, 0.4),
        new THREE.Mesh(new THREE.TorusGeometry(4, 0.4, 8, 48), m.edge).translateX(x - side * 12).translateY(41)
      );
    }
  }
  return stand(parts);
}

/** Two small suns on one arm, always across from each other. */
function suns() {
  const m = duskGlass();
  const root = new THREE.Group();
  const loop = (r: number, tube: number, skin: THREE.Material) =>
    root.add(new THREE.Mesh(new THREE.TorusGeometry(r, tube, 8, 90), skin));
  loop(22, 0.5, m.shell);
  loop(19.4, 0.2, m.dim);
  loop(8, 0.6, m.accent);
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    root.add(
      strip(Math.cos(a) * 20, Math.sin(a) * 20, Math.cos(a) * 22, Math.sin(a) * 22, i % 6 ? 0.3 : 0.9, 0.4, m.edge, 0.3)
    );
  }
  for (const [side, r, skin] of [
    [-1, 5, m.lamp],
    [1, 3.8, m.pink],
  ] as const)
    root.add(
      strip(0, 0, side * 16, 0, 1.1, 0, m.shell, 1),
      ellipsoid(side * 16, 0, 1, r, r, r * 0.8, skin),
      new THREE.Mesh(new THREE.TorusGeometry(r + 1.1, 0.34, 8, 48), m.edge).translateX(side * 16)
    );
  root.add(ellipsoid(0, 0, 1.2, 2.8, 2.8, 1.4, m.edge), ellipsoid(0, 0, 2.6, 1.2, 1.2, 0.6, m.hot));
  return root;
}

export const sundialGate: GateModel = { far: () => dial(false), near: () => dial(true), parts: [suns] };
