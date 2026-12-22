import * as THREE from 'three';
import { crystal } from '../asteroid';
import { craftMaterials } from '../craft';
import { ellipsoid } from '../kit';
import { strip } from '../lightCraftParts';
import { createSeededRandom } from '../../utils/seededRandom';
import { drum, hoop, stand, type GateModel } from './kit';
import { shard } from './lantern';

export const choirStone = () => ({
  ...craftMaterials({
    shell: '#b9a6dc',
    coat: '#5a4691',
    accent: '#e48fd4',
    glow: '#ff9df0',
    hot: '#fff0ff',
    wear: 0.4,
    metalness: 0.2,
    calm: 0.5,
  }),
  gem: new THREE.MeshPhysicalMaterial({
    color: '#a57cff',
    roughness: 0.12,
    metalness: 0.1,
    clearcoat: 1,
    emissive: '#5a1fc4',
    emissiveIntensity: 0.42,
    flatShading: true,
  }),
  ice: new THREE.MeshPhysicalMaterial({
    color: '#e6d6ff',
    roughness: 0.1,
    clearcoat: 1,
    emissive: '#9a5ce0',
    emissiveIntensity: 0.36,
    flatShading: true,
  }),
  rose: new THREE.MeshPhysicalMaterial({
    color: '#ff9ade',
    roughness: 0.14,
    clearcoat: 1,
    emissive: '#a5278c',
    emissiveIntensity: 0.4,
    flatShading: true,
  }),
  rock: new THREE.MeshStandardMaterial({ color: '#4c3b78', roughness: 0.85, flatShading: true }),
});
type Choir = ReturnType<typeof choirStone>;

/** One voice: a cut crystal pipe with a metal foot and a lit mouth, pointing along `lean`. */
function pipe(
  x: number,
  y: number,
  z: number,
  length: number,
  r: number,
  lean: number,
  m: Choir,
  skin: THREE.Material
) {
  const root = new THREE.Group();
  const body = crystal(length, r, skin);
  body.rotation.y = x;
  root.add(
    body,
    drum(0, -1.6, 0, r * 0.7, 2.6, m.coat, r * 1.16),
    hoop(0, 1.2, 0, r * 1.06, r * 0.13, m.shell),
    hoop(0, length * 0.56, 0, r, r * 0.09, m.shell),
    ellipsoid(0, 2.7, r * 0.8, r * 0.5, 0.7, 0.3, m.lamp),
    strip(-r * 0.62, 3.5, r * 0.62, 3.5, r * 0.22, r * 1.04, m.edge, 0.4)
  );
  root.position.set(x, y, z);
  root.rotation.z = lean;
  return root;
}

const RISE = 5;
/** Vesper Nine: the survey crew tuned the ridge into an organ. Every pipe holds one of the voices in the stone. */
function organ(near: boolean) {
  const m = choirStone();
  const random = createSeededRandom(near ? 'organ near' : 'organ far');
  const parts: THREE.Object3D[] = [];
  const reach = near ? 38 : 22.5;
  const skins = [m.gem, m.ice, m.gem, m.rose];
  // The arch both ranks stand on.
  const steps = 44;
  const on = (u: number, r: number) => {
    const a = Math.PI * (1.08 - 1.16 * u);
    return [Math.cos(a) * r, RISE + Math.sin(a) * r, a] as const;
  };
  const span = (from: number, to: number) => {
    for (let i = 0; i < steps; i++) {
      const u = i / steps;
      if (u < from || u > to) continue;
      const [x0, y0] = on(u, reach),
        [x1, y1] = on(u + 1.1 / steps, reach);
      const [x2, y2] = on(u, reach - (near ? 1.7 : 2.7)),
        [x3, y3] = on(u + 1.1 / steps, reach - (near ? 1.7 : 2.7));
      parts.push(
        strip(x0, y0, x1, y1, near ? 2.2 : 4.2, -7, i % 4 ? m.coat : m.shell, 5),
        strip(x2, y2, x3, y3, near ? 0.7 : 1.1, -4.6, m.shell, 1.4)
      );
      if (!near) parts.push(strip(x2, y2, x3, y3, 0.5, -3.8, m.lamp, 0.4));
    }
  };
  if (near) {
    span(0, 0.3);
    span(0.7, 1);
  } else span(0, 1);
  const voices = near ? 0 : 21;
  for (let rank = 0; rank < 2; rank++)
    for (let i = 0; i < voices - rank; i++) {
      const u = (i + 0.5 + rank * 0.5) / voices;
      const [x, y, a] = on(u, reach + 3.4);
      // A chord drawn in lengths: long at the shoulders and the crown.
      const swell = 0.5 + 0.5 * Math.cos((u - 0.5) * Math.PI * 4);
      const long = (rank ? 17 : 11) + swell * (rank ? 11 : 7) + (i % 2) * 2;
      const room = Math.min(
        long,
        (56 - y) / Math.max(0.2, Math.sin(a)),
        (47 - Math.abs(x)) / Math.max(0.1, Math.abs(Math.cos(a)))
      );
      if (room > 4)
        parts.push(pipe(x, y, rank ? -12 : -6, room, rank ? 1.35 : 1.5, a - Math.PI / 2, m, skins[(i + rank) % 4]!));
    }
  for (const side of [-1, 1]) {
    // Broken geode rock carries the weight.
    for (let i = 0; i < 9; i++) {
      const rock = new THREE.Mesh(new THREE.IcosahedronGeometry(near ? 5 : 7, 1), m.rock);
      rock.position.set(side * (reach + 1 + (i % 3) * 5.6), -24 + i * (near ? 2.6 : 3.4), -7 - (i % 2) * 2);
      rock.scale.set(1 + random() * 0.5, 0.7 + random() * 0.5, 0.7);
      rock.rotation.set(random(), random(), random() * 3);
      parts.push(rock);
    }
    for (let i = 0; i < (near ? 6 : 8); i++)
      parts.push(
        shard(
          side * (reach + 8 - i * 1.9),
          -16,
          1 - i * 0.3,
          (near ? 17 : 22) * (0.5 + random() * 0.6),
          0.9 + random() * 1.3,
          side * (i - 2) * 0.13,
          skins[i % 4]!
        )
      );
    if (near) {
      const [x, y, a] = on(side < 0 ? 0.32 : 0.68, reach);
      parts.push(
        pipe(x, y, -4, 15, 1.7, a - Math.PI / 2 + side * 0.2, m, m.ice),
        ellipsoid(x, y, -3, 2.3, 2.3, 2.3, m.shell)
      );
      for (const u of [0.1, 0.19, 0.27]) {
        const [px, py, pa] = on(side < 0 ? u : 1 - u, reach + 1.6);
        parts.push(pipe(px, py, -5, 8 + u * 16, 1.3, pa - Math.PI / 2, m, u === 0.19 ? m.rose : m.gem));
      }
    }
  }
  return stand(parts);
}

/** The still note: a cut stone in two rings, hung where every voice can reach it. */
function chime() {
  const m = choirStone();
  const root = new THREE.Group();
  const ring = (r: number, tube: number, skin: THREE.Material) => {
    const mesh = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 10, 80), skin);
    mesh.position.y = -8;
    return mesh;
  };
  const stone = new THREE.Mesh(new THREE.OctahedronGeometry(8.4), m.ice);
  stone.scale.set(0.62, 1.35, 0.62);
  stone.rotation.y = 0.5;
  stone.position.y = -8;
  root.add(
    strip(0, 29, 0, 4, 0.5, 0, m.shell, 0.5),
    ellipsoid(0, 29, 0, 1.3, 1.3, 1, m.edge),
    ring(14.6, 0.7, m.shell),
    ring(12.6, 0.3, m.lamp),
    stone,
    ...Array.from({ length: 14 }, (_, i) => {
      const a = (i / 14) * Math.PI * 2;
      return ellipsoid(Math.cos(a) * 14.6, -8 + Math.sin(a) * 14.6, 0.6, 1.1, 1.1, 0.9, i % 7 ? m.edge : m.hot);
    })
  );
  return root;
}

export const organGate: GateModel = { far: () => organ(false), near: () => organ(true), parts: [chime] };
