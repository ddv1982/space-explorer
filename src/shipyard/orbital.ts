import * as THREE from 'three';
import { MATERIALS, box, ellipsoid } from './kit';
import { arcOutline, ringZ, slab, frustumZ } from './bossKit';

/** Wheel station, broken dock, and a deep-space telescope. */
export function buildOrbital(variant: number) {
  const group = new THREE.Group(),
    steel = MATERIALS.titanium(),
    white = MATERIALS.ceramic(),
    dark = MATERIALS.recess();
  const hot = MATERIALS.glow(['#14c8ff', '#ff7624', '#bc74ff'][variant]);
  const radius = [29, 24, 15][variant];
  for (let i = 0; i < 12; i++) {
    if (variant === 1 && [1, 2, 6, 9].includes(i)) continue;
    const arm = new THREE.Group();
    arm.rotation.z = (i * Math.PI) / 6;
    if (i % 3 === 0)
      arm.add(box(radius / 2, 0, 0, radius, 3, 2, steel), box(radius / 2, 0, 1.1, radius, 0.6, 0.4, hot));
    arm.add(slab(arcOutline(0, 0, radius - 3, radius + 4, -0.244, 0.244), 2.6, 0.36, steel));
    arm.add(slab(arcOutline(0, 0, radius - 1, radius + 3, -0.198, 0.198), 0.7, 0.18, i % 3 === 0 ? dark : white, 2.9));
    arm.add(box(radius + 3.8, 0, 3, 0.7, 5, 0.7, hot));
    if (i % 3 === 0) arm.add(box(radius + 1, 0, 4, 7, 2, 1.5, white));
    group.add(arm);
  }
  for (const side of [-1, 1]) {
    const panel = new THREE.Group();
    panel.position.x = side * 34;
    panel.add(box(-side * 13, 0, -0.4, 26, 2, 2, steel));
    for (const sign of [-1, 1]) {
      panel.add(box(0, sign * 10, 1, 11, 18, 1, steel));
      for (let j = 0; j < 6; j++)
        panel.add(box(0, sign * (2.5 + j * 3), 1.65, 10, 2.5, 0.3, MATERIALS.armour('#163575')));
    }
    panel.rotation.y = side * 0.42;
    if (variant === 1 && side === 1) panel.rotation.z = 0.56;
    group.add(panel);
  }
  group.add(
    frustumZ(0, 0, 2, 8, 11, 5, dark, 8),
    ringZ(0, 0, 5, 7, 1.3, white),
    ringZ(0, 0, 6, 5.4, 0.6, hot),
    ellipsoid(0, 0, 6, 4, 4, 3, steel)
  );
  if (variant === 2)
    group.add(
      frustumZ(0, 0, 10, 12, 4, 6, white),
      frustumZ(0, 0, 13, 10, 10, 0.5, dark),
      ringZ(0, 0, 14, 9, 0.55, hot)
    );
  group.rotation.set(0.55, 0.16, [-0.42, 0.68, 0.16][variant]);
  return group;
}
