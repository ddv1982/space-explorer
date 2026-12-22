import * as THREE from 'three';
import { craftMaterials } from '../craft';
import { box, ellipsoid } from '../kit';
import { strip } from '../lightCraftParts';
import { createSeededRandom } from '../../utils/seededRandom';
import { hoop, stand, type GateModel } from './kit';

export const pearl = () => ({
  ...craftMaterials({
    shell: '#cfe3d8',
    coat: '#2f6d70',
    accent: '#d9a7c2',
    glow: '#7dffdc',
    hot: '#f0fff6',
    wear: 0.5,
    metalness: 0.1,
    calm: 0.4,
  }),
  // Grown, not built: no plating on any of it.
  bone: new THREE.MeshPhysicalMaterial({ color: '#e8dcc0', roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.3 }),
  nacre: new THREE.MeshPhysicalMaterial({
    color: '#bfe8df',
    roughness: 0.18,
    clearcoat: 1,
    iridescence: 1,
    iridescenceIOR: 1.6,
    emissive: '#174f4c',
    emissiveIntensity: 0.3,
  }),
  hide: new THREE.MeshPhysicalMaterial({ color: '#2f8a8c', roughness: 0.35, clearcoat: 0.7 }),
  pale: new THREE.MeshPhysicalMaterial({ color: '#c4f0dc', roughness: 0.3, clearcoat: 0.7 }),
});

/** A limb that thins along a curve. */
export function taper(
  points: readonly (readonly [number, number, number])[],
  girth: (u: number) => number,
  skin: THREE.Material
) {
  const long = 60,
    round = 14;
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const geometry = new THREE.TubeGeometry(curve, long, 1, round, false);
  const at = geometry.attributes.position as THREE.BufferAttribute;
  const centre = new THREE.Vector3(),
    out = new THREE.Vector3();
  for (let i = 0; i < at.count; i++) {
    const u = Math.floor(i / (round + 1)) / long;
    curve.getPointAt(u, centre);
    out.fromBufferAttribute(at, i).sub(centre).multiplyScalar(girth(u)).add(centre);
    at.setXYZ(i, out.x, out.y, out.z);
  }
  geometry.computeVertexNormals();
  return new THREE.Mesh(geometry, skin);
}

/** Where the spine passes over each point of the road. */
const crest = (x: number) => 47 - (x / 40) ** 2 * 15;

/** Nacre: an old mother came down here. The keepers hung lamps between her ribs, and the young still sleep under them. */
function far() {
  const m = pearl();
  const random = createSeededRandom('ribs');
  const parts: THREE.Object3D[] = [];
  parts.push(
    taper(
      Array.from({ length: 9 }, (_, i) => {
        const x = -46 + i * 11.5;
        return [x, crest(x), -7] as const;
      }),
      (u) => 1.5 + 2 * Math.sin(u * Math.PI),
      m.bone
    )
  );
  for (let i = 0; i < 17; i++) {
    const x = -42 + i * 5.25;
    const y = crest(x);
    const big = 1 - Math.abs(x) / 70;
    // Vertebrae, each with its blade.
    parts.push(
      ellipsoid(x, y, -5.6, 2.3, 3.3 * big + 0.6, 2.6, m.bone),
      taper(
        [
          [x, y + 1, -7],
          [x - 0.7, y + 5 * big, -8],
          [x - 2.4, y + 9.4 * big, -8.6],
        ],
        (u) => 1.3 * (1 - u * 0.86) * big + 0.1,
        i % 2 ? m.nacre : m.bone
      )
    );
  }
  for (let i = 0; i < 9; i++) {
    const x = -38 + i * 9.5;
    const y = crest(x);
    const lean = x * 0.1;
    parts.push(
      taper(
        [
          [x, y - 1, -7],
          [x + lean * 0.6 - 1, y - 9, -13],
          [x + lean * 1.6 - 1.4, y * 0.42, -16],
          [x + lean * 2.2, -8, -13],
          [x + lean * 2, -31, -8],
        ],
        (u) => 2.2 - 1 * u + 0.5 * Math.sin(u * 9),
        m.bone
      )
    );
    // Lamps on long threads.
    if (i % 2) {
      const drop = 8 + random() * 9;
      parts.push(
        strip(x + 4.7, crest(x + 4.7) - 2, x + 4.7, crest(x + 4.7) - drop, 0.24, -5, m.steel, 0.2),
        ellipsoid(x + 4.7, crest(x + 4.7) - drop - 2, -5, 1.6, 2.4, 1.6, m.lamp),
        hoop(x + 4.7, crest(x + 4.7) - drop, -5, 0.8, 0.3, m.edge)
      );
    }
  }
  return stand(parts);
}

function near() {
  const m = pearl();
  const parts: THREE.Object3D[] = [];
  for (const side of [-1, 1])
    for (const [x, high, reach] of [
      [45, 40, 12],
      [38, 50, 17],
    ] as const)
      parts.push(
        taper(
          [
            [side * (x + 1), -31, 0],
            [side * (x + 1.4), -6, 2],
            [side * x, high * 0.5, 2],
            [side * (x - reach * 0.36), high * 0.86, 1],
            [side * (x - reach), high, 0],
          ],
          (u) => 2.5 * (1 - u * 0.78),
          m.bone
        ),
        ellipsoid(side * (x - reach), high - 0.4, 0, 0.8, 0.8, 0.8, m.hot),
        ...[0, 1, 2].map((i) => ellipsoid(side * (x + 0.6 - i * 0.2), 2 + i * 7, 4, 0.7, 1.1, 0.5, m.lamp))
      );
  return stand(parts);
}

/** A cradle of woven shell, with somebody asleep in it. */
function cradle() {
  const m = pearl();
  const root = new THREE.Group();
  const bowl = (u: number, r: number): [number, number, number] => {
    const a = Math.PI * (1.08 + 0.84 * u);
    return [Math.cos(a) * r, -8 + Math.sin(a) * r * 0.66, 0];
  };
  root.add(
    ...[-1, 1].map((k) => strip(0, 29, k * 15.4, -9, 0.42, 0, m.steel, 0.4)),
    hoop(0, 29, 0, 1.3, 0.5, m.edge),
    // The sleeper: a curled back, one folded fin, rows of lights turned low.
    ellipsoid(0.6, -10.4, 0, 12, 5.6, 4, m.hide),
    ellipsoid(8.4, -8.6, 1.2, 5.4, 4.6, 3.6, m.hide),
    ellipsoid(7.6, -12, 2.6, 5, 2.4, 2.4, m.pale),
    taper(
      [
        [-9, -9.4, 0],
        [-14, -5, 0.6],
        [-13, 0.4, 1],
        [-8.4, 1.6, 1.4],
      ],
      (u) => 2.4 * (1 - u * 0.75),
      m.hide
    ),
    taper(
      [
        [2, -9, 3.4],
        [-2, -13, 4.6],
        [-7, -14.6, 4],
      ],
      (u) => 2.5 * (1 - u * 0.7),
      m.pale
    ),
    strip(9.6, -8.2, 12, -8.9, 0.4, 4.6, m.dark, 0.2),
    ...Array.from({ length: 8 }, (_, i) =>
      ellipsoid(-7.6 + i * 2, -6.4 + Math.sin(i * 0.5) * 0.8, 3.4, 0.6, 0.6, 0.4, i % 3 ? m.lamp : m.hot)
    ),
    ...[16.4, 14.8, 13].map((r, i) =>
      taper(
        Array.from({ length: 9 }, (_, k) => {
          const [x, y] = bowl(k / 8, r);
          return [x, y - i * 1.1 + 1, 4 + i * 0.6] as const;
        }),
        () => 1.1 - i * 0.15,
        i % 2 ? m.accent : m.nacre
      )
    ),
    ...Array.from({ length: 9 }, (_, i) => {
      const [x, y] = bowl((i + 0.5) / 9, 15);
      return box(x, y - 0.6, 5.4, 0.9, 4.4, 0.6, m.bone);
    })
  );
  return root;
}

export const ribGate: GateModel = { far, near, parts: [cradle] };
