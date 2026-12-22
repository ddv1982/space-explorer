import * as THREE from 'three';
import { aerofoil, cockpit, craftMaterials, nozzle, type Chord } from './craft';
import { ellipsoid } from './kit';
import { ringZ } from './bossKit';
import { noseDown, strip } from './lightCraftParts';
import { loft, shells, type Ring } from './loft';

/** A cable layer: a big live reel with just enough ship behind it. */
export function buildTether() {
  const m = craftMaterials({
    shell: '#e9e2f2',
    coat: '#4b2a86',
    accent: '#c9762c',
    glow: '#ff4f8a',
    hot: '#ffe6f0',
    glass: '#ffd06a',
    wear: 0.45,
    metalness: 0.35,
    calm: 0.8,
  });
  const hull = new THREE.Group();
  const body: Ring[] = [
    [0, -12, 0.6, 1.2, 1],
    [0, -6, 1, 3, 2],
    [0, 1, 1.2, 3.4, 2.2],
    [0, 8, 1, 2.2, 1.6],
    [0, 12.4, 0.6, 0.4, 0.5],
  ];
  const wing: Chord[] = [
    [2.6, 2, -8, 1, 1.4],
    [8, 3.4, -5.4, 1.2, 1.2],
    [12.8, 6.6, -1, 1, 0.6],
    [13.8, 10, 4, 0.8, 0.2],
  ];
  hull.add(loft(body, m.coat, { power: 2.3 }), ...shells(body, [0.5, 0.74], [m.shell], { lift: 0.18, power: 2.3 }));
  for (const side of [1, -1] as const)
    hull.add(
      aerofoil(wing, m.coat, { side }),
      aerofoil(wing, m.shell, { side, span: [0.16, 0.95], chord: [0.05, 0.55], lift: 0.12 }),
      strip(side * 9, 4, side * 13.4, 8.6, 0.4, 2, m.lamp),
      nozzle(m, side * 3.4, -8.6, 0.9, 1.2, 3)
    );
  // The reel: copper windings around a hot core.
  for (let i = 0; i < 4; i++) hull.add(ringZ(0, -0.6, 2.4 + i * 0.5, 6.2 - i * 0.65, 0.5, i % 2 ? m.edge : m.accent));
  hull.add(
    ringZ(0, -0.6, 4.4, 3.4, 0.5, m.lamp),
    ellipsoid(0, -0.6, 3.6, 2, 2, 1.1, m.lamp),
    cockpit(m, 9, 2, 1.1, 2.2, 0.9)
  );
  return noseDown(hull);
}
