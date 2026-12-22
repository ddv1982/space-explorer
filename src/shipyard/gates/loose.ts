import * as THREE from 'three';
import { craftMaterials } from '../craft';
import { ellipsoid, slab } from '../kit';
import { strip } from '../lightCraftParts';
import { createSeededRandom } from '../../utils/seededRandom';
import { hoop, stand, type GateModel } from './kit';

export const seamStone = () => ({
  ...craftMaterials({
    shell: '#c3bcdc',
    coat: '#726a96',
    accent: '#9284bd',
    glow: '#9fc4ff',
    hot: '#f4f0ff',
    wear: 0.9,
    metalness: 0.06,
    calm: 0.15,
  }),
  rock: new THREE.MeshStandardMaterial({ color: '#5a5088', roughness: 0.85, flatShading: true }),
  void: new THREE.MeshStandardMaterial({ color: '#04030c', roughness: 1, envMapIntensity: 0 }),
});
type Seam = ReturnType<typeof seamStone>;

/** One dressed stone, its joint still lit where it left its neighbour. */
export function stone(
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  turn: number,
  m: Seam,
  skin: THREE.Material
) {
  const root = new THREE.Group();
  root.add(
    slab(
      [
        [-w / 2, -h / 2],
        [w / 2, -h / 2],
        [w * 0.56, h / 2],
        [-w * 0.56, h / 2],
      ],
      5,
      0.4,
      skin,
      -2.5
    ),
    strip(-w * 0.42, -h * 0.18, w * 0.42, -h * 0.18, h * 0.07, 3, m.coat, 0.3),
    strip(-w * 0.47, -h * 0.4, -w * 0.52, h * 0.42, 0.5, 2.9, m.lamp, 0.4)
  );
  root.position.set(x, y, z);
  root.rotation.z = turn;
  return root;
}

export function boulder(x: number, y: number, z: number, r: number, random: () => number, skin: THREE.Material) {
  const rock = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), skin);
  rock.position.set(x, y, z);
  rock.scale.set(1 + random() * 0.6, 0.7 + random() * 0.4, 0.8);
  rock.rotation.set(random() * 3, random() * 3, random() * 3);
  return rock;
}

/** Omega Spire: nothing holds this arch up any more. The stones keep their places out of habit. */
function arch(near: boolean) {
  const m = seamStone();
  const random = createSeededRandom(near ? 'loose near' : 'loose far');
  const parts: THREE.Object3D[] = [];
  const reach = near ? 38 : 28;
  const spring = near ? 6 : 12;
  for (const side of [-1, 1]) {
    // The piers are still courses of masonry, looser with every one.
    for (let row = 0; row < (near ? 6 : 8); row++) {
      const drift = row * row * (near ? 0.05 : 0.035);
      const y = -28 + row * (6 + row * 0.12);
      for (const half of [-1, 1])
        parts.push(
          stone(
            side * reach + half * 4.1 + side * drift + (random() - 0.5) * row * 0.2,
            y,
            -9 + half,
            7.8 - (row % 2 ? half * 1.6 : 0),
            5.7,
            (random() - 0.5) * 0.035 * row,
            m,
            random() < 0.3 ? m.shell : random() < 0.5 ? m.accent : m.coat
          )
        );
    }
    for (let i = 0; i < 5; i++)
      parts.push(boulder(side * (reach + 8 + (i % 3) * 3), -26 + i * 1.6, -5 - i, 3.6 - i * 0.3, random, m.rock));
  }
  const count = 15;
  for (let i = 0; i < count; i++) {
    const u = (i + 0.5) / count;
    if (near && u > 0.24 && u < 0.76) continue;
    const a = Math.PI * (1 - u);
    // Most of the drift is at the crown.
    const loose = Math.sin(a) ** 3;
    const r = reach + loose * (4 + random() * 5) - (i % 3 === 1 ? loose * 4 : 0);
    parts.push(
      stone(
        Math.cos(a) * r,
        spring + Math.sin(a) * r,
        -8 + (random() - 0.5) * 4,
        5.6 - loose * 0.8,
        8.4,
        a - Math.PI / 2 + (random() - 0.5) * loose * 0.7,
        m,
        [m.shell, m.coat, m.accent, m.shell][i % 4]!
      )
    );
  }
  // Rubble hangs above, each piece with a line of light where it was cut.
  if (!near)
    for (let i = 0; i < 14; i++) {
      const x = (random() - 0.5) * 78;
      const y = 40 + random() * 14 - Math.abs(x) * 0.16;
      parts.push(boulder(x, y, -14, 0.8 + random() * 1.9, random, m.rock));
      if (i % 3 === 0) parts.push(ellipsoid(x + 1.2, y - 0.8, -12, 0.5, 0.9, 0.4, m.lamp));
    }
  return stand(parts);
}

/** The seam itself: a hole the size of a coin, and the light that cannot get past it. */
function seam() {
  const m = seamStone();
  const root = new THREE.Group();
  root.add(ellipsoid(0, 0, 0, 7.4, 7.4, 1, m.void));
  for (const [r, tube, skin] of [
    [8, 0.36, m.hot],
    [10.4, 0.6, m.lamp],
    [13.4, 0.42, m.dim],
    [17, 0.3, m.lamp],
    [21.6, 0.2, m.dim],
  ] as const) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 8, 90, Math.PI * (1.2 + (r % 3) * 0.24)), skin);
    ring.rotation.z = r * 1.7;
    root.add(ring);
  }
  return root;
}

/** A plumb bob on a long chain. It points up. */
function plumb() {
  const m = seamStone();
  const root = new THREE.Group();
  root.add(
    ...Array.from({ length: 12 }, (_, i) => hoop(0, -26 + i * 3.4, 0, 1.5, 0.5, i % 2 ? m.steel : m.shell)),
    slab(
      [
        [-3.4, 14],
        [3.4, 14],
        [2.4, 20],
        [0, 28],
        [-2.4, 20],
      ],
      3,
      0.5,
      m.shell,
      -1.5
    ),
    ellipsoid(0, 17, 2.2, 1.3, 1.3, 0.5, m.hot)
  );
  return root;
}

export const looseGate: GateModel = { far: () => arch(false), near: () => arch(true), parts: [seam, plumb] };
