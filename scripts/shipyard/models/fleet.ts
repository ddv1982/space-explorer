import { equip } from './landingKit';
import * as THREE from 'three';
import { MATERIALS, box, slab, podY } from './kit';
import { canopy, engine, onSide, strip, vents, SIDES, type Pt } from './lightCraftParts';

// The yards share a twin drive and canopy socket. Wing planforms and outriggers
// determine the silhouette even when all colour is removed in the locked hangar.
const plans = {
  falcon: {
    paint: '#ee302c',
    light: '#ff9950',
    tip: 22,
    pod: 9,
    wing: [
      [1, 10],
      [6, 5],
      [16, -11],
      [13, -16],
      [5, -8],
      [2, -11],
    ],
  },
  spectre: {
    paint: '#66359e',
    light: '#da8aff',
    tip: 17,
    pod: 12,
    wing: [
      [1, 16],
      [18, -6],
      [17, -12],
      [10, -7],
      [6, -13],
      [2, -8],
    ],
  },
  tempest: {
    paint: '#146dc7',
    light: '#53f8ff',
    tip: 16,
    pod: 11,
    wing: [
      [2, 9],
      [7, 4],
      [12, 17],
      [16, 8],
      [13, -9],
      [6, -6],
      [2, -13],
    ],
  },
  leviathan: {
    paint: '#227560',
    light: '#77ff91',
    tip: 15,
    pod: 13,
    wing: [
      [2, 10],
      [10, 14],
      [16, 9],
      [17, -7],
      [12, -15],
      [3, -12],
    ],
  },
  oriole: {
    paint: '#ad2943',
    light: '#ffbc4c',
    tip: 21,
    pod: 11,
    wing: [
      [2, 12],
      [6, 7],
      [13, 13],
      [15, 18],
      [17, 12],
      [16, -6],
      [10, -15],
      [8, -4],
      [2, -9],
    ],
  },
  eclipse: {
    paint: '#b27527',
    light: '#ffe788',
    tip: 19,
    pod: 14,
    wing: [
      [2, 5],
      [8, 7],
      [12, 15],
      [17, 5],
      [17, -4],
      [11, -14],
      [4, -16],
      [10, -4],
      [3, -7],
    ],
  },
} as const;
type Design = keyof typeof plans;
function build(id: Design) {
  const { paint, light, tip, pod, wing } = plans[id];
  const ship = new THREE.Group();
  const trim = MATERIALS.armour(paint),
    steel = MATERIALS.titanium(),
    dark = MATERIALS.recess();
  const enamel = id === 'spectre' || id === 'eclipse' ? MATERIALS.armour('#222641') : MATERIALS.ceramic();
  const edge = MATERIALS.edge(),
    glow = MATERIALS.glow(light);
  const beam = id === 'leviathan' ? 6 : 4;
  ship.add(
    slab(
      [
        [0, tip],
        [beam, 6],
        [beam + 1, -9],
        [3, -16],
        [-3, -16],
        [-beam - 1, -9],
        [-beam, 6],
      ],
      3,
      0.42,
      steel
    )
  );
  for (const sign of SIDES) {
    const x = (n: number) => sign * n;
    const plating = (factor: number): Pt[] => wing.map(([u, v]) => [x(8 + (u - 8) * factor), v * factor]);
    ship.add(
      slab(plating(1), 1.3, 0.18, dark),
      slab(plating(0.94), 0.7, 0.18, trim, 1.35),
      slab(plating(0.78), 0.56, 0.12, enamel, 2.1)
    );
    const length = id === 'leviathan' ? 24 : id === 'tempest' ? 17 : id === 'spectre' ? 9 : 13;
    ship.add(
      podY(x(pod), -1, 2.2, 1.7, length, steel),
      podY(x(pod), 0, 2.7, 1.28, length * 0.8, trim),
      strip(x(pod), -length * 0.3, x(pod), length * 0.32, 0.52, 4.1, glow),
      vents(x(pod), -length * 0.33, 3.8, 2.3, 3, 4, dark)
    );
    if (id === 'oriole') {
      const gold = MATERIALS.armour('#f39c38');
      ship.add(
        strip(x(9), -8, x(15), 13, 1.35, 3.8, gold),
        strip(x(7), 4, x(14), 12, 0.58, 4.2, glow),
        box(x(11), -7, 3.3, 1.6, 5, 1.2, gold),
        podY(x(15), 9, 2, 1.25, 10, trim)
      );
    }
    if (id === 'eclipse') {
      const arc = new THREE.Mesh(new THREE.TorusGeometry(14.8, 0.7, 10, 48, Math.PI * 0.65), glow);
      arc.rotation.z = sign > 0 ? -1.03 : Math.PI - 1.03;
      arc.position.z = 2.8;
      ship.add(arc);
    }
    if (id === 'leviathan')
      ship.add(
        box(x(8.6), -4, 2.7, 4, 16, 2.5, enamel),
        vents(x(8.6), -5, 4, 3.4, 8, 7, trim),
        engine(x(12), -14, 2, 2, dark, light, '#ffffff')
      );
    if (id === 'falcon' || id === 'tempest')
      ship.add(strip(x(4), 5, x(pod), -7, 1.35, 3.4, trim), strip(x(4), 5, x(pod), -7, 0.4, 4, edge));
    ship.add(
      slab(
        onSide(
          [
            [0.4, tip - 1],
            [beam - 0.3, 5],
            [beam, -10],
            [2, -14],
            [0.5, -8],
          ],
          sign
        ),
        1.2,
        0.23,
        enamel,
        3.1
      ),
      strip(x(0.9), tip - 4, x(beam - 1), 3, 0.6, 4.54, trim),
      box(x(3.2), -10, 2, 4.5, 10, 3.4, trim),
      vents(x(3.2), -11, 4, 3.4, 5, 5, dark),
      engine(x(3.2), -19, 1.5, 1.6, steel, light, '#ffffff')
    );
  }
  ship.add(canopy(0, 2, 4.5, 2.6, 5.4, 2.1, light), box(0, -7, 4.6, 1.1, 6, 0.45, glow));
  return equip(ship, id);
}
export const fleetModels = {
  falcon: () => build('falcon'),
  spectre: () => build('spectre'),
  tempest: () => build('tempest'),
  leviathan: () => build('leviathan'),
  eclipse: () => build('eclipse'),
  oriole: () => build('oriole'),
};

// A forked destroyer, a carrier with two flight decks, and a broad plated dreadnought.
export function commandShip(frame: number) {
  const hull = new THREE.Group(),
    armour = MATERIALS.armour(['#a0442a', '#293c88', '#713460'][frame]);
  const trim = MATERIALS.titanium(),
    dark = MATERIALS.recess(),
    light = MATERIALS.glow(['#ff8745', '#86deff', '#ff67aa'][frame]);
  const tip = [22, 14, 9][frame];
  hull.add(
    slab(
      [
        [-10, -19],
        [-13, 3],
        [-5, tip],
        [5, tip],
        [13, 3],
        [10, -19],
      ],
      4,
      0.6,
      trim
    ),
    box(0, -2, 5, 11, 30, 4, armour),
    canopy(0, 0, 7, 5, 7, 2, '#ffa352')
  );
  for (const sign of SIDES) {
    const x = (n: number) => sign * n;
    hull.add(
      slab(
        onSide(
          [
            [6, tip - 4],
            [22, frame === 2 ? 18 : 7],
            [40, frame === 0 ? -8 : 10],
            [39, -12],
            [24, -18],
            [6, -10],
          ],
          sign
        ),
        3,
        0.6,
        armour
      ),
      box(x(24), 0, 3.8, 14, frame === 2 ? 26 : 34, 3, trim),
      box(x(24), 1, 5.6, 10, 26, 1, dark),
      strip(x(18), -13, x(18), 12, 1, 6, light),
      engine(x(22), -20, 1, 3, dark, '#ff5533', '#ffffff'),
      engine(x(7), -21, 2, 2, dark, '#ff5533', '#ffffff')
    );
    for (let i = 0; i < 4; i++)
      hull.add(box(x(24), 10 - i * 6, 7, 8, frame === 1 ? 1 : 4, 1.8, i === 0 ? light : armour));
    if (frame === 0) hull.add(podY(x(26), 13, 4, 2, 19, trim));
    if (frame === 2) hull.add(podY(x(36), 4, 3, 4, 24, trim), vents(x(36), 4, 7, 5, 13, 6, dark));
    hull.add(vents(x(11), -6, 5, 4, 14, 7, dark), strip(x(4), 4, x(4), 13, 1.4, 8, light));
  }
  const root = new THREE.Group();
  hull.rotation.z = Math.PI;
  root.add(hull);
  return root;
}
