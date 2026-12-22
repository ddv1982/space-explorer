import * as THREE from 'three';
import { craftMaterials } from '../craft';
import { box, ellipsoid, slab } from '../kit';
import { strip } from '../lightCraftParts';
import { createSeededRandom } from '../../utils/seededRandom';
import { cog, drum, hoop, stand, truss, type GateModel } from './kit';
import { shard } from './lantern';
import { glacier, seamless } from './natural';

export const oldIce = () => ({
  ...craftMaterials({
    shell: '#c2d2da',
    coat: '#2f7f86',
    accent: '#d9803a',
    glow: '#ff9a3c',
    hot: '#ffcb7a',
    wear: 0.9,
    metalness: 0.3,
    calm: 0.4,
  }),
  ice: glacier('#4fb4e6', '#063a78'),
  deep: glacier('#1d6fc4', '#052a78'),
  rime: seamless('#e6f6ff', 0, 0.6),
});
type Ice = ReturnType<typeof oldIce>;

/** A wall of broken ice along a curve: hard faces, no two the same width. */
function berg(
  points: readonly (readonly [number, number])[],
  z: number,
  girth: (u: number) => number,
  skin: THREE.Material,
  seed: string
) {
  const random = createSeededRandom(seed);
  const long = 13,
    round = 9;
  const twist = random() * 2;
  const curve = new THREE.CatmullRomCurve3(points.map(([x, y]) => new THREE.Vector3(x, y, z)));
  const rings = Array.from({ length: long + 1 }, (_, i) => {
    const u = i / long;
    const centre = curve.getPointAt(u);
    const across = new THREE.Vector3(0, 0, 1).cross(curve.getTangentAt(u)).normalize();
    return Array.from({ length: round }, (_, k) => {
      const a = (k / round) * Math.PI * 2 + twist + (random() - 0.5) * 0.4;
      const r = girth(u) * (0.74 + 0.46 * random());
      return centre
        .clone()
        .addScaledVector(across, Math.cos(a) * r)
        .add(new THREE.Vector3(0, 0, Math.sin(a) * r * 0.8));
    });
  });
  const flat: number[] = [];
  const face = (...corners: THREE.Vector3[]) => corners.forEach((p) => flat.push(p.x, p.y, p.z));
  for (let i = 0; i < long; i++)
    for (let k = 0; k < round; k++) {
      const next = (k + 1) % round;
      const [a, b, c, d] = [rings[i]![k]!, rings[i]![next]!, rings[i + 1]![next]!, rings[i + 1]![k]!];
      face(a, b, c);
      face(a, c, d);
    }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(flat, 3));
  geometry.computeVertexNormals();
  return new THREE.Mesh(geometry, skin);
}

const SPAN: readonly (readonly [number, number])[] = [
  [-40, -31],
  [-42, 0],
  [-37, 24],
  [-20, 38],
  [4, 40],
  [24, 34],
  [38, 19],
  [42, -4],
  [40, -31],
];

/** A cabin let into the ice, still lit. */
const cabin = (x: number, y: number, z: number, wide: number, m: Ice) => [
  box(x, y, z, wide, 7, 5, m.shell),
  box(x, y + 4.1, z, wide + 1.4, 1.2, 6, m.coat),
  ...Array.from({ length: Math.floor(wide / 2.6) }, (_, i) =>
    box(x - wide / 2 + 1.7 + i * 2.6, y + 0.4, z + 2.7, 1.5, 2.4, 0.4, i % 4 === 2 ? m.dark : m.lamp)
  ),
  ...[-0.5, 0.5].map((k) => box(x + k * wide, y, z + 0.4, 0.9, 7.6, 5, m.steel)),
];

/** Splinters pushed up where the ice met the water, the great ones leaning away from each other. */
export const splinters = (x: number, y: number, z: number, count: number, tall: number, m: Ice, random: () => number) =>
  Array.from({ length: count }, (_, i) => {
    const out = (i - (count - 1) / 2) / count;
    const long = tall * (i % 2 ? 0.45 : 1) * (0.65 + random() * 0.5);
    return shard(
      x + out * tall * 0.75 + (random() - 0.5) * 2,
      y,
      z + (i % 2 ? 2.4 : 0),
      long,
      tall * (0.07 + random() * 0.08),
      -out * 1.3 + (random() - 0.5) * 0.24,
      i % 3 ? m.ice : m.deep
    );
  });

/** Mira Shoal: the weather mast drifted for three hundred years, until two icebergs closed on it. */
function far() {
  const m = oldIce();
  const random = createSeededRandom('mast');
  const tower = new THREE.Group();
  tower.add(
    ...truss(
      -62,
      30,
      (x) => -3.4 + (x + 62) * 0.02,
      (x) => 3.4 - (x + 62) * 0.02,
      0,
      21,
      m.shell,
      m.edge
    )
  );
  tower.rotation.z = Math.PI / 2 - 0.16;
  // Behind the arch: it stands in the water and comes out through the crown.
  tower.position.set(-14, 24, -18);
  const parts: THREE.Object3D[] = [
    tower,
    berg(SPAN, -10, (u) => 6.4 + 6 * Math.abs(2 * u - 1) ** 2, m.ice, 'arch'),
    berg(
      [
        [-45, -31],
        [-48, -8],
        [-45, 14],
        [-37, 32],
      ],
      -15,
      (u) => 9 - 6 * u,
      m.deep,
      'left'
    ),
    berg(
      [
        [45, -31],
        [49, -10],
        [47, 10],
        [38, 30],
      ],
      -15,
      (u) => 9 - 6.4 * u,
      m.deep,
      'right'
    ),
    ...cabin(37, 13, 0.5, 13, m),
    ...cabin(39, 3.4, 1.5, 10.6, m),
    ...cabin(-39, 3.4, 1.5, 8, m),
    // Stays keep the mast where the ice wants to pull it over.
    strip(-9.4, 52, 24, 40, 0.4, -9, m.edge, 0.3),
    strip(-9.4, 52, -39, 30, 0.4, -9, m.edge, 0.3),
    drum(-9.2, 53.4, -18, 1.3, 1, m.accent),
    ellipsoid(-9.2, 55.8, -18, 1.3, 1.8, 1.3, m.hot),
    ...splinters(-41, -33, 2, 8, 24, m, random),
    ...splinters(41, -33, 2, 8, 21, m, random),
  ];
  const crown = new THREE.CatmullRomCurve3(SPAN.map(([x, y]) => new THREE.Vector3(x, y, -7)));
  for (let i = 0; i < 15; i++) {
    const p = crown.getPointAt(0.3 + i * 0.0275);
    const long = 7 + random() * 9 * (i % 3 ? 0.6 : 1.3);
    parts.push(shard(p.x, p.y - 2.4, 0, long, 0.9 + random() * 0.6, Math.PI, i % 2 ? m.ice : m.deep));
  }
  return stand(parts);
}

function near() {
  const m = oldIce();
  const random = createSeededRandom('mast near');
  const parts: THREE.Object3D[] = [];
  for (const side of [-1, 1])
    parts.push(
      berg(
        [
          [side * 45, -31],
          [side * 46, -6],
          [side * 43, 16],
          [side * 34, 33],
        ],
        0,
        (u) => 5.6 - 4.6 * u,
        m.ice,
        'near ' + side
      ),
      ...splinters(side * 44, -33, 4, 6, 20, m, random)
    );
  // A work lamp somebody bolted to the ice.
  parts.push(
    strip(-47, 7, -35, 13, 0.9, 5, m.shell, 0.8),
    drum(-35, 11.4, 5, 2.6, 2, m.accent, 0.8),
    ellipsoid(-35, 10.6, 5, 1.8, 1.4, 1.8, m.hot)
  );
  return stand(parts);
}

/** The wind wheel. It has not missed a turn. */
function wheel() {
  const m = oldIce();
  const root = new THREE.Group();
  for (let i = 0; i < 9; i++) {
    const vane = new THREE.Group();
    vane.add(
      strip(0, 4, 0, 27, 0.9, 0, m.steel, 0.8),
      slab(
        [
          [0.4, 9],
          [3, 8.4],
          [7.4, 24],
          [6, 26.4],
          [0.4, 26.8],
        ],
        0.5,
        0.15,
        i % 3 ? m.shell : m.accent,
        0.4
      ),
      slab(
        [
          [2.6, 8.4],
          [3.4, 8],
          [8.2, 24.4],
          [6.2, 27.2],
          [5.6, 26.2],
          [6.8, 24],
        ],
        0.8,
        0.2,
        m.rime,
        0.7
      )
    );
    vane.rotation.z = (i / 9) * Math.PI * 2;
    root.add(vane);
  }
  root.add(cog(6, 14, 0, { rim: m.steel, web: m.steel, hub: m.coat, pin: m.edge }, 2));
  root.add(
    ellipsoid(0, 0, 2.4, 2.6, 2.6, 1.6, m.lamp),
    new THREE.Mesh(new THREE.TorusGeometry(20, 0.4, 8, 90), m.edge)
  );
  return root;
}

/** The listening bell: a sounding weight and its lamp, on the line it was left on. */
function sounder() {
  const m = oldIce();
  const root = new THREE.Group();
  root.add(
    strip(0, 29, 0, 2, 0.5, 0, m.steel, 0.4),
    drum(0, -10, 0, 5, 11, m.shell, 4),
    drum(0, 1, 0, 4, 2.4, m.coat, 1.4),
    hoop(0, -9.6, 0, 5.2, 0.6, m.accent),
    hoop(0, -3, 0, 4.7, 0.4, m.edge),
    ...[-2.4, 0, 2.4].map((x) => ellipsoid(x, -5.6, 4.3, 0.8, 1.6, 0.5, m.lamp)),
    ellipsoid(0, -12, 0, 3, 2.6, 3, m.hot),
    ...[-3, 0, 3].map((x, i) => shard(x, -9, 1, 7 + i * 2, 0.8, Math.PI, m.ice))
  );
  return root;
}

export const mastGate: GateModel = { far, near, parts: [wheel, sounder] };
