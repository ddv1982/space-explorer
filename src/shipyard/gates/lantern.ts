import * as THREE from 'three';
import { crystal } from '../asteroid';
import { craftMaterials } from '../craft';
import { ellipsoid } from '../kit';
import { createSeededRandom } from '../../utils/seededRandom';
import { stand, type GateModel } from './kit';

export const reef = () => ({
  ...craftMaterials({
    shell: '#c9659a',
    coat: '#5b3d7c',
    accent: '#e98fb4',
    glow: '#7dfff0',
    hot: '#fff2c8',
    wear: 0.5,
    metalness: 0.05,
    calm: 0.2,
  }),
  // Living things carry no plating.
  stem: new THREE.MeshStandardMaterial({ color: '#d85f98', roughness: 0.6 }),
  twig: new THREE.MeshStandardMaterial({ color: '#ff9cc4', roughness: 0.5 }),
  paper: new THREE.MeshStandardMaterial({ color: '#40200c', emissive: '#ffb765', emissiveIntensity: 1.5 }),
  gem: new THREE.MeshPhysicalMaterial({
    color: '#4fd6d8',
    roughness: 0.12,
    metalness: 0.1,
    clearcoat: 1,
    emissive: '#0c8c96',
    emissiveIntensity: 0.42,
    flatShading: true,
  }),
  rose: new THREE.MeshPhysicalMaterial({
    color: '#ff9fd0',
    roughness: 0.16,
    clearcoat: 1,
    emissive: '#a02a74',
    emissiveIntensity: 0.38,
    flatShading: true,
  }),
  rock: new THREE.MeshStandardMaterial({ color: '#8d6f9e', roughness: 0.82, vertexColors: true }),
});
type Reef = ReturnType<typeof reef>;

export function shard(x: number, y: number, z: number, length: number, r: number, lean: number, skin: THREE.Material) {
  const gem = crystal(length, r, skin);
  gem.position.set(x, y, z);
  gem.rotation.set(0.12, x, 0);
  const root = new THREE.Group();
  root.add(gem);
  root.position.set(x, y, 0);
  gem.position.set(0, 0, z);
  root.rotation.z = lean;
  return root;
}

/** Branching coral, each fork a little thinner than its parent. */
export function coral(
  x: number,
  y: number,
  z: number,
  length: number,
  lean: number,
  r: number,
  random: () => number,
  m: Reef,
  parts: THREE.Object3D[] = []
) {
  const ex = x + Math.sin(lean) * length,
    ey = y + Math.cos(lean) * length;
  const limb = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.72, r, length, 10), r > 0.8 ? m.stem : m.twig);
  limb.position.set((x + ex) / 2, (y + ey) / 2, z);
  limb.rotation.z = -lean;
  parts.push(limb, ellipsoid(ex, ey, z, r * 0.76, r * 0.76, r * 0.76, r < 0.42 ? m.paper : m.twig));
  if (r > 0.42)
    for (const side of random() > 0.72 ? [-1, 0.1, 1] : [-1, 1])
      coral(
        ex,
        ey,
        z + side,
        length * (0.66 + random() * 0.18),
        lean + side * (0.34 + random() * 0.36),
        r * 0.68,
        random,
        m,
        parts
      );
  return parts;
}

const wobble = (x: number, y: number, z: number) =>
  Math.sin(x * 0.31 + 1.7 * Math.sin(y * 0.23 + z * 0.2)) * 0.5 +
  Math.sin(y * 0.67 + 1.3 * Math.sin(x * 0.52 - z * 0.4)) * 0.3 +
  Math.sin(x * 1.7 + 2.1 * Math.sin(y * 1.3 + z)) * 0.14 +
  Math.sin(y * 3.1 + 1.9 * Math.sin(x * 2.7 + z * 1.6)) * 0.08;

/** One weathered limb of rock along a curve. Ledges catch pink growth, hollows stay violet. */
function limb(points: THREE.Vector3[], girth: (u: number) => number, skin: THREE.Material) {
  const long = 260,
    round = 40;
  const curve = new THREE.CatmullRomCurve3(points);
  const geometry = new THREE.TubeGeometry(curve, long, 1, round, false);
  const at = geometry.attributes.position as THREE.BufferAttribute;
  const colours = new Float32Array(at.count * 3);
  const centre = new THREE.Vector3(),
    out = new THREE.Vector3();
  for (let i = 0; i < at.count; i++) {
    const u = Math.floor(i / (round + 1)) / long;
    curve.getPointAt(u, centre);
    out.fromBufferAttribute(at, i).sub(centre).normalize();
    const p = centre.clone().addScaledVector(out, girth(u));
    const bump = wobble(p.x, p.y, p.z) + 0.4 * Math.abs(Math.sin(p.y * 0.9 + wobble(p.z, p.x, p.y) * 2));
    p.addScaledVector(out, girth(u) * 0.34 * bump);
    at.setXYZ(i, p.x, p.y, p.z * 0.75);
    const growth = Math.min(1, Math.max(0, out.y * 0.8 + bump * 0.7));
    colours.set([0.36 + 0.75 * growth, 0.3 + 0.22 * growth + 0.1 * bump, 0.62 + 0.24 * growth], i * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  geometry.computeVertexNormals();
  return new THREE.Mesh(geometry, skin);
}

/** Korra Vale: a reef arch split open around its crystal, with coral grown over the crown. */
function arch(near: boolean) {
  const m = reef();
  const random = createSeededRandom(near ? 'reef near' : 'reef far');
  const parts: THREE.Object3D[] = [];
  const steps = near ? 26 : 34;
  const span = near ? 41 : 35,
    tall = near ? 45 : 40;
  const path = Array.from({ length: 15 }, (_, i) => {
    const a = Math.PI * (i / 14);
    return new THREE.Vector3(
      Math.cos(a) * span + (random() - 0.5) * 3,
      (i % 14 ? -4 : -26) + Math.sin(a) ** 0.72 * tall + (random() - 0.5) * 2,
      -6
    );
  });
  const girth = (u: number) => (near ? 2.9 : 5.2) * (1 + 0.95 * Math.abs(2 * u - 1) ** 3 + 0.2 * Math.sin(u * 23));
  parts.push(limb(path, girth, m.rock));
  // A second, thinner limb leaves a window of sky beside the crown.
  if (!near)
    parts.push(
      limb(
        [
          [40, 8],
          [35, 30],
          [20, 47],
          [2, 50],
          [-10, 43],
        ].map(([x, y]) => new THREE.Vector3(x, y, -11)),
        (u) => 2.4 - 1.1 * u,
        m.rock
      )
    );
  for (let i = 0; i <= steps; i++) {
    const a = Math.PI * (i / steps);
    const x = Math.cos(a) * span,
      y = -4 + Math.sin(a) ** 0.72 * tall;
    const thick = girth(i / steps);
    // The inside of the arch is one long seam of crystal.
    const inward = Math.atan2(-x, -(y - 6)) + Math.PI;
    if (Math.sin(a) > 0.12 && random() < (near ? 0.5 : 0.8))
      for (let k = 0; k < (near ? 1 : 2); k++)
        parts.push(
          shard(
            x,
            y,
            -6 + k * 3,
            thick * 1.1 + (near ? 2 : 3) + random() ** 2 * (near ? 5 : 10),
            0.5 + random() * 1.1,
            Math.PI - inward + (random() - 0.5) * 0.5,
            random() > 0.32 ? m.gem : m.rose
          )
        );
    if (i % (near ? 6 : 5) === 2 && Math.sin(a) > 0.3)
      coral(x, y, -7, near ? 5.4 : 8.6, Math.cos(a) * 0.7, near ? 0.9 : 1.5, random, m, parts);
  }
  for (const side of [-1, 1])
    for (let i = 0; i < 7; i++)
      parts.push(
        shard(
          side * (span + 1 - i * 1.7),
          -17,
          3 - i * 0.3,
          (near ? 20 : 27) * (0.5 + random() * 0.6),
          1 + random() * 1.5,
          side * (i - 2.4) * -0.13,
          i % 3 ? m.gem : m.rose
        )
      );
  // Keepers' lanterns hang from the crown.
  if (!near)
    for (const [x, drop] of [
      [-19, 8],
      [-9, 14],
      [16, 11],
      [24, 6],
    ] as const) {
      const top = -4 + Math.sin(Math.acos(x / span)) ** 0.72 * tall - 5;
      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, drop, 6), m.edge);
      cord.position.set(x, top - drop / 2, 2);
      parts.push(
        cord,
        ellipsoid(x, top - drop - 1.6, 2, 1.5, 2.1, 1.5, m.paper),
        ellipsoid(x, top - drop + 0.5, 2, 1.1, 0.5, 1.1, m.shell),
        ellipsoid(x, top - drop - 3.7, 2, 0.5, 0.8, 0.5, m.lamp)
      );
    }
  return stand(parts);
}

export const lanternGate: GateModel = { far: () => arch(false), near: () => arch(true) };
