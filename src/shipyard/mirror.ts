import * as THREE from 'three';
import { cockpit, craftMaterials, nozzle } from './craft';
import { box, ellipsoid } from './kit';
import { noseDown, strip } from './lightCraftParts';
import { loft, mirrorRings, shells, type Ring } from './loft';

/** A slim gold hull behind two halves of a polished plate. The halves slide apart to let it fire. */
export function buildMirror(frame: number) {
  const open = frame / 4;
  const m = craftMaterials({
    shell: '#e0b45c',
    coat: '#7a3a2c',
    accent: '#ff7ab8',
    glow: '#ff4f9e',
    hot: '#ffe6f4',
    glass: '#ff7ac0',
    wear: 0.3,
    metalness: 0.3,
    calm: 0.8,
  });
  const silver = new THREE.MeshStandardMaterial({
    color: '#f6f8ff',
    metalness: 0.4,
    roughness: 0.18,
    emissive: '#8fa4ff',
    emissiveIntensity: 0.22,
  });
  const hull = new THREE.Group();
  const spine: Ring[] = [
    [0, -11, 0, 1.6, 1.3],
    [0, -5, 0.6, 3.6, 2.3],
    [0, 2, 0.8, 3.4, 2.4],
    [0, 7.4, 0.5, 1.8, 1.5],
  ];
  hull.add(loft(spine, m.shell, { power: 2.6 }), ...shells(spine, [0.1, 0.4], [m.coat], { lift: 0.25 }));
  hull.add(cockpit(m, -2.4, 2.6, 1.3, 2.4, 1));
  // The gun that shows between the halves.
  hull.add(ellipsoid(0, 7.6, 1.8, 1.5 + open, 1.7 + open, 1.2, m.lamp));
  for (const side of [1, -1] as const) {
    const arm = mirrorRings(
      [
        [2, -4, 0.4, 2.4, 1.2],
        [8, -2.4, 0.3, 2, 1],
        [12.6, 2.6, 0.2, 1.4, 0.9],
      ],
      side
    );
    hull.add(loft(arm, m.coat, { power: 2.8, steps: 18 }), nozzle(m, side * 4.6, -8.6, 0.2, 1.3, 3));
    const fin = mirrorRings(
      [
        [4, -6, 0, 2, 0.6],
        [9.6, -9.4, -0.2, 1.4, 0.4],
        [13.4, -13, -0.4, 0.2, 0.2],
      ],
      side
    );
    hull.add(loft(fin, m.shell, { power: 2.2, steps: 14 }));
    const half = new THREE.Group();
    const plate = mirrorRings(
      [
        [0.25, 11, 2, 3, 2.4],
        [6, 10.3, 2, 3, 2.4],
        [12, 7.7, 1.8, 2.6, 2.1],
        [16.4, 3.4, 1.4, 1.1, 1.2],
      ],
      side
    );
    half.add(loft(plate, silver, { power: 3.4, steps: 26 }));
    half.add(
      strip(side * 1.2, 12.2, side * 11.6, 9.4, 0.5, 4, m.lamp),
      box(side * 0.5, 11.2, 3.6, 0.7, 4, 0.8, m.accent),
      ellipsoid(side * 13.6, 6.2, 3.4, 0.9, 0.9, 0.5, m.lamp)
    );
    // Each half swings out and back about the end of its arm.
    half.position.set(side * open * 3.6, -open * 3.4, 0);
    half.rotation.z = -side * open * 0.42;
    hull.add(half);
  }
  // The renderer fits each frame to its bounds. The same invisible frame keeps them all at one scale.
  const bounds = box(0, 0, 0, 48, 28, 1, m.coat);
  bounds.visible = false;
  hull.add(bounds);
  return noseDown(hull);
}
