import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { girder } from './works';
import { box } from './kit';

/**
 * Rocks, 44×44 logical, four shapes per region of space, each roughly filling the radius-20 hitbox.
 * The inner sectors drift with scorched basalt, the Blockade's with ice that has swallowed wreckage,
 * and the Veil's with stone split open around crystal. Colours stay near neutral: levels multiply-tint them.
 */
type Region = 'basalt' | 'ice' | 'crystal';

const random = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) >>> 0;
  let t = Math.imul(seed ^ (seed >>> 15), seed | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
function direction(next: () => number) {
  const z = next() * 2 - 1;
  const a = next() * Math.PI * 2;
  const r = Math.sqrt(1 - z * z);
  return new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, z);
}

const lattice = (x: number, y: number, z: number) => {
  const v = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return v - Math.floor(v);
};
function noise(x: number, y: number, z: number) {
  const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  const ease = (t: number) => t * t * (3 - 2 * t);
  const [u, v, w] = [ease(x - i), ease(y - j), ease(z - k)];
  const mix = THREE.MathUtils.lerp;
  const edge = (b: number, c: number) => mix(lattice(i, j + b, k + c), lattice(i + 1, j + b, k + c), u);
  return mix(mix(edge(0, 0), edge(1, 0), v), mix(edge(0, 1), edge(1, 1), v), w);
}
function fractal(p: THREE.Vector3, scale: number, octaves = 4) {
  let sum = 0;
  for (let i = 0, gain = 0.5; i < octaves; i++, gain *= 0.5, scale *= 2.1)
    sum += gain * (noise(p.x * scale + 9 * i, p.y * scale, p.z * scale + 40) - 0.5);
  return sum;
}

/** Per shape: seed, stretch, craters, fracture planes, waist between two lobes, tilt. */
const SHAPES = [
  { seed: 11, stretch: [1.18, 0.78, 0.8], craters: 4, cuts: 6, waist: 0, tilt: [0.3, -0.2, 0.5] },
  { seed: 47, stretch: [1, 0.95, 0.86], craters: 2, cuts: 15, waist: 0, tilt: [-0.4, 0.3, -0.3] },
  { seed: 93, stretch: [1, 0.98, 0.9], craters: 10, cuts: 3, waist: 0, tilt: [0.2, 0.4, 1.1] },
  { seed: 158, stretch: [1.2, 0.88, 0.8], craters: 4, cuts: 5, waist: 0.3, tilt: [0.25, -0.35, -0.6] },
] as const;

function body(frame: number, region: Region) {
  const shape = SHAPES[frame];
  const next = random(shape.seed + { basalt: 0, ice: 500, crystal: 900 }[region]);
  const craters = Array.from({ length: region === 'ice' ? 2 : shape.craters }, () => {
    const centre = direction(next);
    // Keep the open bowls where the camera can see them.
    centre.z = Math.abs(centre.z);
    return { centre, size: 0.2 + next() * 0.28, depth: 0.1 + next() * 0.1 };
  });
  const cuts = Array.from({ length: shape.cuts + (region === 'ice' ? 9 : 0) }, () => ({
    normal: direction(next),
    offset: 0.72 + next() * 0.2,
  }));
  const geometry = mergeVertices(new THREE.IcosahedronGeometry(1, 56).deleteAttribute('uv').deleteAttribute('normal'));
  const position = geometry.getAttribute('position');
  const colour = new Float32Array(position.count * 3);
  const v = new THREE.Vector3();
  const shift = new THREE.Vector3(shape.seed, shape.seed * 0.37, 0);
  const p = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    v.fromBufferAttribute(position, i).normalize();
    p.copy(v).add(shift);
    let radius = 1 + 0.5 * fractal(p, 1.4, 2);
    for (const { normal, offset } of cuts) {
      const d = v.dot(normal);
      if (d > 0.05) radius = Math.min(radius, offset / d);
    }
    let bowl = 0;
    for (const { centre, size, depth } of craters) {
      const t = Math.acos(THREE.MathUtils.clamp(v.dot(centre), -1, 1)) / size + fractal(p, 5, 2) * 0.3;
      if (t < 1) {
        radius -= depth * (1 - t * t);
        bowl = Math.max(bowl, 1 - t);
      } else if (t < 1.45) radius += depth * 0.35 * Math.sin(((t - 1) / 0.45) * Math.PI);
    }
    radius *= 1 - shape.waist * Math.exp(-(v.x * v.x) / 0.05) * (1 - Math.abs(v.x));
    // Ridged noise makes long cracks. Its narrow floor is where the light gets out.
    const ridge = Math.abs(fractal(p, 2.6, 3)) * 2;
    const crack = Math.max(0, 1 - ridge / 0.05);
    const grain = fractal(p, 7, 4);
    radius += grain * (region === 'ice' ? 0.04 : 0.13) - crack * 0.05;
    position.setXYZ(
      i,
      v.x * radius * shape.stretch[0],
      v.y * radius * shape.stretch[1],
      v.z * radius * shape.stretch[2]
    );
    const tone = 0.85 + grain * 1.5 - bowl * 0.4;
    const rgb = {
      basalt: [0.2, 0.175, 0.16],
      ice: [0.3, 0.45, 0.56],
      crystal: [0.17, 0.155, 0.21],
    }[region].map((c) => c * tone * (1 - 0.6 * crack));
    if (region === 'basalt') {
      // Pale ash settles between the glowing cracks and parts the rock from brass, lava and night alike.
      const ash = THREE.MathUtils.smoothstep(fractal(p, 1.7, 3), -0.16, 0.06) * (1 - crack);
      for (let k = 0; k < 3; k++) rgb[k] = THREE.MathUtils.lerp(rgb[k], [0.5, 0.53, 0.58][k] * tone, ash * 0.85);
      const heat = crack * crack * THREE.MathUtils.smoothstep(noise(p.x * 1.3, p.y * 1.3, p.z * 1.3), 0.45, 0.75);
      rgb[0] += heat * 3.4;
      rgb[1] += heat * 0.95;
      rgb[2] += heat * 0.14;
    } else if (region === 'ice') {
      // Dirt lies in bands. Between them the ice is clear and blue.
      const dirt = THREE.MathUtils.smoothstep(fractal(p, 1.9, 3), 0.02, 0.12);
      for (let k = 0; k < 3; k++) rgb[k] = THREE.MathUtils.lerp(rgb[k], [0.12, 0.13, 0.15][k] * tone, dirt * 0.9);
    } else rgb[2] += crack * 0.5;
    colour.set(rgb, i * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colour, 3));
  geometry.computeVertexNormals();
  const material =
    region === 'ice'
      ? new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.28, clearcoat: 0.6 })
      : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
  const rock = new THREE.Group();
  rock.add(new THREE.Mesh(geometry, material));
  return { rock, next };
}

/** Hexagonal crystal standing along +Y from the origin. */
export function crystal(length: number, r: number, material: THREE.Material) {
  const shard = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.86, r, length * 0.7, 6), material);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(r * 0.86, length * 0.3, 6), material);
  shaft.position.y = length * 0.35;
  tip.position.y = length * 0.85;
  shard.add(shaft, tip);
  return shard;
}

export function buildAsteroid(frame = 0, region: Region = 'basalt'): THREE.Group {
  const { rock, next } = body(frame % SHAPES.length, region);
  rock.scale.setScalar(region === 'crystal' ? 17.5 : 19.5);
  const [pitch, yaw, roll] = SHAPES[frame % SHAPES.length].tilt;
  rock.rotation.set(pitch, yaw, roll);
  const root = new THREE.Group();
  root.add(rock);
  if (region === 'crystal') {
    const gem = (color: string, glow: string, strength: number) =>
      new THREE.MeshPhysicalMaterial({
        color,
        roughness: 0.12,
        metalness: 0.1,
        clearcoat: 1,
        emissive: glow,
        emissiveIntensity: strength,
        flatShading: true,
      });
    const gems = [gem('#b9a4ff', '#5a2be0', 0.5), gem('#e6d8ff', '#8a5cff', 0.35), gem('#8fd8ff', '#2a7be0', 0.45)];
    for (let cluster = 0; cluster < 3; cluster++) {
      const a = cluster * 2.3 + frame * 1.7;
      const out = new THREE.Vector3(Math.cos(a), Math.sin(a), 0.9 + next() * 0.5).normalize();
      for (let i = 0; i < 6; i++) {
        const lean = out
          .clone()
          .addScaledVector(direction(next), i ? 0.42 : 0)
          .normalize();
        const shard = crystal(i ? 6 + next() * 5 : 12.5, i ? 1.3 + next() * 1.1 : 2.9, gems[(cluster + i) % 3]);
        shard.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), lean);
        shard.position
          .copy(out)
          .multiplyScalar(10.5)
          .addScaledVector(lean, i ? 1.5 : 0);
        root.add(shard);
      }
    }
  }
  if (region === 'ice') {
    // Something of a ship, frozen in where it struck.
    const steel = new THREE.MeshStandardMaterial({ color: '#6a7480', metalness: 0.7, roughness: 0.45 });
    const dark = new THREE.MeshStandardMaterial({ color: '#1a212b', metalness: 0.5, roughness: 0.6 });
    const paint = new THREE.MeshStandardMaterial({ color: '#9a4a2c', metalness: 0.3, roughness: 0.55 });
    const debris = new THREE.Group();
    if (frame % 2) {
      debris.add(girder([-15, 0, 0], [12, 3, 2], 2.4, steel, dark));
    } else {
      const plate = box(0, 0, 0, 13, 9, 0.8, frame ? steel : paint);
      debris.add(plate, box(-3, 0, 0.7, 1, 9, 0.7, dark), box(3, 0, 0.7, 1, 9, 0.7, dark));
      debris.rotation.set(0.5, -0.3, 0.7);
    }
    debris.position.set(4, frame % 2 ? -3 : -4, 12.5);
    root.add(debris);
  }
  return root;
}
