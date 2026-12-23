import * as THREE from 'three';
import { craftMaterials } from '../craft';
import { ellipsoid } from '../kit';
import { strip } from '../lightCraftParts';

export const gardenStone = () => ({
  ...craftMaterials({
    shell: '#e2cfa4',
    coat: '#a88f68',
    accent: '#c99437',
    glow: '#8ff0e2',
    hot: '#fff3cf',
    wear: 0.75,
    metalness: 0.05,
    calm: 0.15,
  }),
  gold: new THREE.MeshStandardMaterial({ color: '#d79a34', metalness: 0.75, roughness: 0.3 }),
  water: new THREE.MeshPhysicalMaterial({
    color: '#2f9e9a',
    roughness: 0.08,
    clearcoat: 1,
    emissive: '#0b4a4c',
    emissiveIntensity: 0.5,
  }),
  leaves: ['#c9772a', '#e0a63a', '#8f3f22', '#5d7a3a', '#a9a33c'].map(
    (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.75, flatShading: true })
  ),
  bark: new THREE.MeshStandardMaterial({ color: '#54382a', roughness: 0.9 }),
});
type Garden = ReturnType<typeof gardenStone>;

/** A crown of leaves in small facets, so the light finds edges in it. */
export function crown(x: number, y: number, z: number, r: number, random: () => number, m: Garden, hue: number) {
  return Array.from({ length: 34 }, (_, i) => {
    const a = i * 2.4;
    const reach = r * 0.78 * Math.sqrt(i / 34);
    const tuft = new THREE.Mesh(
      new THREE.IcosahedronGeometry(r * (0.2 + random() * 0.14), 1),
      m.leaves[(hue + (random() < 0.35 ? 1 : 0)) % 5]
    );
    tuft.position.set(x + Math.cos(a) * reach, y + Math.sin(a) * reach * 0.72, z + 3 - (i / 34) * 4 + random());
    tuft.rotation.set(random() * 3, random() * 3, 0);
    return tuft;
  });
}

/** Ivy, hanging in a strand that thins on the way down. */
export function ivy(x: number, y: number, z: number, long: number, random: () => number, m: Garden) {
  const parts: THREE.Object3D[] = [];
  const count = Math.round(long * 1.1);
  for (let i = 0; i < count; i++) {
    const t = i / count;
    const at = (k: number) => x + Math.sin(k * 0.5 + x) * 0.7;
    const down = y - t * long;
    parts.push(
      strip(at(i), down, at(i + 1), down - long / count, 0.24, z, m.bark, 0.2),
      ellipsoid(
        at(i) + (i % 2 ? 0.8 : -0.8) * (1 - t * 0.6),
        down,
        z + 0.4,
        1 - t * 0.5,
        0.7 - t * 0.3,
        0.4,
        m.leaves[random() < 0.62 ? 3 : Math.floor(random() * 5)]!
      )
    );
  }
  return parts;
}
