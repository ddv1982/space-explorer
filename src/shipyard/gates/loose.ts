import * as THREE from 'three';
import { craftMaterials } from '../craft';
import { slab } from '../kit';
import { strip } from '../lightCraftParts';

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
