import * as THREE from 'three';
import { bossMaterials, cylZ, ringZ, turret, vent, noseDown } from './bossKit';
import { box, ellipsoid, podY, slab } from './kit';

// Pivots sit at the centre of a 32px tile. Moving parts share a single lit sheet.
export function buildMechanism(frame: number) {
  const m = bossMaterials({ armour: '#586f8b', armourDark: '#213045', glow: '#ff5428', hot: '#ffe7a0' });
  const g = new THREE.Group();
  if (frame === 0) {
    g.add(turret(m, 0, 0, 0, 6, { length: 10, spacing: 4, cap: m.armour }));
    for (const x of [-2, 2]) g.add(podY(x, 11.5, 1.6, 0.6, 1.4, m.glow));
    return noseDown(g);
  }
  if (frame === 1) {
    g.add(
      slab(
        [
          [-6, 11],
          [2, 13],
          [7, 7],
          [7, -9],
          [0, -13],
          [-6, -9],
        ],
        1.5,
        0.7,
        m.titanium
      )
    );
    g.add(
      slab(
        [
          [-4, 10],
          [2, 11],
          [5, 7],
          [5, -7],
          [-2, -10],
          [-4, -7],
        ],
        1.4,
        0.4,
        m.armour,
        2
      )
    );
    g.add(vent(m, 0, -3, 4, 7, 6, 4, true), box(5, 2, 3, 1, 11, 1, m.hot));
  } else if (frame === 2) {
    g.add(
      slab(
        [
          [-12, -5],
          [-12, 4],
          [9, 4],
          [12, 0],
          [10, -5],
        ],
        1,
        0.5,
        m.armourDark
      )
    );
    for (let i = -9; i < 11; i += 4) g.add(box(i, 0, 1.6, 2.9, 7, 1, m.titanium));
    g.add(box(0, -4, 2, 20, 0.8, 0.25, m.glow));
  } else if (frame === 3) {
    g.add(
      slab(
        [
          [-5, -12],
          [2, -9],
          [9, 12],
          [0, 9],
          [-6, 0],
        ],
        1.8,
        0.4,
        m.armour
      )
    );
    g.add(
      slab(
        [
          [-3, -7],
          [6, 10],
          [2, 8],
          [-4, 0],
        ],
        1.3,
        0.25,
        m.ceramic,
        2
      )
    );
    g.add(podY(-3, 0, 2, 1.3, 17, m.titanium), podY(-3, 3, 3, 0.6, 11, m.glow));
  } else if (frame === 4) {
    for (let i = 0; i < 8; i++) {
      const blade = slab(
        [
          [4, 0],
          [8, 1],
          [13, 0],
          [11, 4],
          [7, 4],
          [4, 2],
        ],
        1,
        0.3,
        i % 2 ? m.edge : m.armour
      );
      blade.rotation.z = (i * Math.PI) / 4;
      g.add(blade, ringZ(0, 0, 2, 9, 0.54, m.glow, 0.5, blade.rotation.z));
    }
    g.add(ringZ(0, 0, 1.5, 4.2, 1.1, m.titanium));
  } else if (frame === 6) {
    // A blackened socket stays on the hull after the fitting shears away.
    g.add(cylZ(0, 0, 0, 10, 1, m.recess, 9), cylZ(0, 0, 1, 6, 1, m.hull, 7));
    for (let i = 0; i < 11; i++) {
      const spoke = new THREE.Group();
      spoke.rotation.z = (i * 2 * Math.PI) / 11;
      spoke.add(
        box(0, 8.4, 1.3, 3.8, 3 + (i % 3), 1.2, i % 3 ? m.titanium : m.armourDark),
        box(0.35, 5.2, 2, 0.65, 1 + (i % 4), 0.7, i % 3 ? m.glow : m.recess)
      );
      if (i % 2) spoke.add(box(-1.3, 10.6, 1, 0.6, 3, 1.3, m.hull));
      g.add(spoke);
    }
    g.add(ellipsoid(-1, 0, 1.9, 2, 1.3, 0.5, m.glow), box(1.7, -1.7, 2, 0.8, 3, 0.3, m.hot));
  } else {
    g.add(cylZ(0, 0, 1, 9, 2, m.recess), ringZ(0, 0, 2, 9, 1.3, m.titanium));
    for (let i = 0; i < 3; i++) g.add(ringZ(0, 0, 3, 7, 1, m.glow, 1.5, (i * Math.PI * 2) / 3));
    g.add(ellipsoid(0, 0, 2, 4.8, 4.8, 3, m.hot));
  }
  return g;
}
