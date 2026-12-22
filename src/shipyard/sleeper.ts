import * as THREE from 'three';
import { cockpit, craftMaterials, nozzle } from './craft';
import { box, ellipsoid } from './kit';
import { noseDown, strip } from './lightCraftParts';
import { loft, shells, type Ring } from './loft';

/** How far the plates are open in each frame. The first one is a lump of wreckage. */
const OPEN = [0, 0.16, 0.45, 0.8, 1];

/** Wreckage on the outside. Inside, a crab with a furnace for a heart. */
export function buildSleeper(frame: number) {
  const open = OPEN[frame] ?? 0;
  const m = craftMaterials({
    shell: '#8e7f74',
    coat: '#b4552a',
    accent: '#3d4a58',
    glow: '#ff8a2a',
    hot: '#fff0c8',
    glass: '#ff5a2a',
    wear: 0.95,
    metalness: 0.45,
    calm: 0.4,
  });
  const hull = new THREE.Group();
  const core: Ring[] = [
    [0, -8, 0.4, 1.6, 1.4],
    [0, -3, 1, 4.2, 2.6],
    [0, 3, 1.2, 4, 2.6],
    [0, 7.4, 0.8, 1.8, 1.4],
  ];
  hull.add(
    loft(core, m.accent, { power: 2.6 }),
    ...shells(core, [0.3], [m.shell], { lift: 0.2, power: 2.6 }),
    // The lamp that gives it away.
    ellipsoid(0, 3.4, 3.7, 1.1 + open * 0.9, 1.1 + open * 0.9, 0.5, m.lamp),
    cockpit(m, 6.6, 1.8, 1.1, 2, 0.8)
  );
  if (open > 0.3) for (const x of [-2.2, 2.2]) hull.add(nozzle(m, x, -6.6, 0.6, 1, 2.6));
  for (const side of [1, -1] as const)
    for (const [i, root] of [5.2, 0.6, -4.4].entries()) {
      const limb = new THREE.Group();
      const reach = 11.4 - i * 1.2;
      const plate: Ring[] = [
        [0.6, 0, 0, 1.6, 1],
        [reach * 0.42, 0.7, 0.5, 2.7 - i * 0.2, 1.2],
        [reach * 0.8, 0.4, 0.2, 2, 0.8],
        [reach, -0.9, -0.3, 0.3, 0.3],
      ].map(([x, y, z, w, h]) => [side * x, y, z, w, h] as const);
      limb.add(loft(plate, i % 2 ? m.shell : m.coat, { power: 3.2, steps: 20 }));
      limb.add(box(side * reach * 0.46, 0.8, 1.7, 2.4, 1.6, 0.5, i % 2 ? m.coat : m.shell));
      limb.add(strip(side * 1.6, 0.3, side * reach * 0.72, 0.5, 0.42, 1.5 + open * 0.3, open > 0.3 ? m.lamp : m.steel));
      // Folded, every plate lies crooked across the core. Open, they rake like legs.
      const folded = [2.5, -2.7, -2.2][i] + side * 0.16;
      const spread = [0.72, -0.02, -0.7][i];
      limb.rotation.z = side * (folded + (spread - folded) * open);
      limb.position.set(
        side * (3.4 + open * 0.4 - (1 - open) * 2.4),
        root * (0.5 + 0.5 * open),
        1.6 - open * 1.5 + i * 0.35
      );
      hull.add(limb);
    }
  return noseDown(hull);
}
