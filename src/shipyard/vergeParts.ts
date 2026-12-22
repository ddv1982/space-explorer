import type * as THREE from 'three';
import { strip } from './lightCraftParts';

export type Parts = THREE.Object3D[];

/** A tapering blade that bends with its height. */
export function blade(x: number, tall: number, lean: number, wide: number, z: number, skin: THREE.Material) {
  const steps = 7;
  const at = (i: number) => {
    const t = i / steps;
    return [x + lean * tall * t * t, -18 + tall * t] as const;
  };
  return Array.from({ length: steps }, (_, i) => {
    const [x0, y0] = at(i),
      [x1, y1] = at(i + 1.15);
    return strip(x0, y0, x1, y1, wide * (1 - (i / steps) * 0.85), z, skin, 0.4);
  });
}
