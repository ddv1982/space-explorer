import * as THREE from 'three';
import { aerofoil, craftMaterials, facet, nozzle, type Chord } from './craft';
import { box, ellipsoid } from './kit';
import { ringZ } from './bossKit';
import { onSide, strip, SIDES } from './lightCraftParts';

const KITS = [
  { shell: '#e6edf4', coat: '#1c78bd', accent: '#1368a7', glow: '#15deff' },
  { shell: '#d8d2c8', coat: '#c8641c', accent: '#b65416', glow: '#ff9e38' },
  { shell: '#cbbcf0', coat: '#5b2a94', accent: '#512182', glow: '#bd79ff' },
];

// A small, shared overlay sheet. Each fitting has port, neutral and starboard poses.
export function buildFitting(frame: number) {
  const group = new THREE.Group();
  const style = Math.floor(frame / 3);
  const m = craftMaterials({ ...KITS[style], wear: 0.25 });
  for (const side of SIDES) {
    const x = (v: number) => v * side;
    if (style === 0) {
      // Booster: a swept blade over a second engine.
      const blade: Chord[] = [
        [8, 7, -7, 2.4, 1.8],
        [11.4, 1, -11, 2.4, 1.3],
        [16.2, -9, -16.4, 2.2, 0.5],
      ];
      group.add(
        aerofoil(blade, m.shell, { side }),
        aerofoil(blade, m.coat, { side, span: [0.12, 0.9], chord: [0.12, 0.42], lift: 0.22 }),
        strip(x(10.4), 0.6, x(15.2), -11.6, 0.55, 3.7, m.lamp),
        nozzle(m, x(9), -13, 2, 1.35, 4.6)
      );
    } else if (style === 1) {
      // Heavy gun: an armoured magazine with cooling slots.
      group.add(
        facet(
          onSide(
            [
              [6, 7],
              [11.4, 7],
              [16, 1.6],
              [16, -10.6],
              [13, -14],
              [6, -8.6],
            ],
            side
          ),
          1.6,
          1.5,
          0.12,
          m.steel
        ),
        facet(
          onSide(
            [
              [7.2, 5],
              [11, 5],
              [13.4, 1.6],
              [13.4, -9],
              [7.2, -7],
            ],
            side
          ),
          3,
          1.5,
          0.2,
          m.coat
        ),
        box(x(10.1), 1.4, 4.7, 3.6, 3.4, 0.5, m.shell),
        strip(x(14.8), 1, x(14.8), -10, 0.9, 3.4, m.edge)
      );
      for (let j = 0; j < 3; j++)
        group.add(
          box(x(10.2), -2.4 - j * 1.5, 4.7, 4, 0.7, 0.4, j ? m.edge : m.lamp),
          box(x(10.2), -2.4 - j * 1.5, 4.5, 4.6, 1.1, 0.3, m.dark)
        );
    } else {
      // Phase vane: a dark petal around a held light.
      const vane: Chord[] = [
        [5.4, 9.4, -5, 3, 1.6],
        [8.8, 5, -11, 3.1, 1.4],
        [12.4, -7, -15.6, 2.8, 0.5],
      ];
      group.add(
        aerofoil(vane, m.coat, { side }),
        strip(x(6.8), 6, x(11), -8.4, 0.66, 4.2, m.lamp),
        strip(x(9.2), 2.6, x(14.8), -6, 0.6, 3.6, m.edge),
        strip(x(14.8), -5.6, x(15.4), -12, 0.75, 3.4, m.lamp),
        ringZ(x(8.8), -2.6, 4.2, 1.7, 0.28, m.edge),
        ellipsoid(x(8.8), -2.6, 4.2, 0.9, 0.9, 0.6, m.hot)
      );
    }
  }
  group.rotation.y = ((frame % 3) - 1) * 0.49;
  return group;
}
