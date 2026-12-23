import * as THREE from 'three';
import { crystal } from '../asteroid';
import { craftMaterials } from '../craft';
import { ellipsoid } from '../kit';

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
