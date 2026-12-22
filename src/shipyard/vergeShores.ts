import * as THREE from 'three';
import { createSeededRandom } from '../utils/seededRandom';
import { ferryStone, scallop } from './gates/harp';
import { drum, hoop, truss } from './gates/kit';
import { oldIce, splinters } from './gates/mast';
import { crag } from './gates/natural';
import { taper } from './gates/ribs';
import { box, ellipsoid, slab } from './kit';
import { strip } from './lightCraftParts';
import { blade, type Parts } from './vergeParts';

/** The roadsides of the first two sectors: a warm shore and a frozen one. */

export function ferryShore(kind: number): Parts {
  const m = ferryStone();
  const random = createSeededRandom('ferry ' + kind);
  if (kind === 0)
    // A child of the great harp, planted where a path left the road.
    return [
      taper(
        [
          [-5, -20, 0],
          [-6.4, -6, 0],
          [-3.4, 8, 0],
          [4.6, 14, 0],
        ],
        (u) => 1.9 * (1 - u) + 0.45,
        m.chalk
      ),
      taper(
        [
          [5.6, -20, 0],
          [6.6, -10, 0],
          [4, -2.6, 0],
        ],
        (u) => 1.5 * (1 - u) + 0.4,
        m.chalk
      ),
      ...[0, 1, 2, 3, 4].map((i) =>
        strip(3.6 - i * 2.2, 13.4 - i * 1.4, 4.4 + i * 0.5, -3.2 - i * 2.2, 0.36, 0, i === 2 ? m.violet : m.wire, 0.3)
      ),
      strip(4.8, 13.6, 4.8, 10.4, 0.3, 1, m.brass, 0.3),
      drum(4.8, 9.6, 1, 1.4, 1, m.brass, 0.4),
      ellipsoid(4.8, 8.4, 1, 1.1, 1.6, 1.1, m.hot),
      crag(-5, -18.6, 1, 3.8, 'ferry a', m.reef),
      crag(5.8, -19, 1, 3.2, 'ferry b', m.reef),
    ];
  if (kind === 1)
    // Fiddleheads: each frond winds round a bead of the light it caught.
    return [-6, -1.6, 2.6, 6.6].flatMap((x, i) => {
      const tall = [13, 25, 18, 10][i]!;
      const side = i % 2 ? 1 : -1;
      const top = -18 + tall;
      const curl = Array.from({ length: 12 }, (_, k) => {
        const a = Math.PI * (1 - (k / 11) * 1.7);
        const r = 3.4 * (1 - k / 16);
        return [x + side * (3.4 + Math.cos(a) * r), top - 3 + Math.sin(a) * r, 0] as const;
      });
      return [
        taper([[x - side, -20, 0], [x, -18 + tall * 0.4, 0], ...curl], (u) => 0.95 * (1 - u * 0.7), m.leaf),
        ellipsoid(x + side * 3.6, top - 2.6, 0.6, 1.3, 1.3, 1.1, i % 2 ? m.wire : m.violet),
        ...[0.25, 0.42, 0.58].flatMap((u) =>
          [-1, 1].map((way) =>
            strip(x, -18 + tall * u, x + way * (3.4 - u * 2), -16.4 + tall * u, 0.6, 0.2, m.leaf, 0.2)
          )
        ),
      ];
    });
  if (kind === 2)
    // Marram, bowed by the same wind that plays the harp.
    return Array.from({ length: 19 }, (_, i) =>
      blade(-8 + i * 0.85, 8 + random() * 15, 0.15 + random() * 0.4, 0.75, i % 3, [m.leaf, m.young, m.straw][i % 3]!)
    ).flat();
  if (kind === 3) return [...scallop(0, -6, 0, 13, m), ellipsoid(0, -6, 0.6, 2.2, 1.8, 1, m.rope)];
  // An anchor, and the last few links.
  return [
    strip(0, -11, 0, 11, 1.8, 0, m.brass, 1.4),
    strip(-6, 8, 6, 8, 1.4, 0, m.brass, 1.2),
    taper(
      [
        [-11, -3, 0],
        [-7, -10, 0],
        [0, -12.6, 0],
        [7, -10, 0],
        [11, -3, 0],
      ],
      () => 1.2,
      m.brass
    ),
    ...[-1, 1].map((side) =>
      slab(
        [
          [side * 13.4, -4.6],
          [side * 11, 1.4],
          [side * 8, -4],
        ],
        1,
        0.2,
        m.brass,
        0
      )
    ),
    ...[0, 1, 2].map((i) => {
      const link = new THREE.Mesh(new THREE.TorusGeometry(2, 0.55, 8, 28), m.rope);
      link.position.set(i * 3.4, 13 - i * 0.8, i % 2);
      return link;
    }),
  ];
}

/** Afloat worlds plant only the three standing kinds. */
export function frozenShore(kind: number): Parts {
  const m = oldIce();
  const random = createSeededRandom('frozen ' + kind);
  if (kind % 3 === 0)
    // Pack ice, with a lamp caught inside it.
    return [...splinters(0, -21, 0, 7, 25, m, random), ellipsoid(2.4, -10, 4.4, 1.3, 1.9, 0.9, m.lamp)];
  if (kind % 3 === 1) {
    // A weather buoy, still counting.
    const cage = new THREE.Group();
    cage.add(
      ...truss(
        -11,
        10,
        (x) => -3 + (x + 11) * 0.09,
        (x) => 3 - (x + 11) * 0.09,
        0,
        4,
        m.shell,
        m.edge
      )
    );
    cage.rotation.z = Math.PI / 2;
    return [
      drum(0, -19, 0, 5.4, 7, m.accent, 6.6),
      drum(0, -12, 0, 6.8, 1.6, m.shell),
      hoop(0, -13.6, 0, 6.9, 0.6, m.steel),
      cage,
      drum(0, 10, 0, 2.2, 1, m.coat),
      ellipsoid(0, 13, 0, 1.5, 2.1, 1.5, m.lamp),
      strip(-5.4, 8, 5.4, 8, 0.4, 1, m.edge),
      ...[-5.4, 5.4].map((x) => ellipsoid(x, 8, 1, 1.4, 1.4, 1, m.coat)),
      box(0, -4, 2.2, 3.6, 3, 1, m.coat),
      ...[-6, -3, 3.4, 6].map((x, i) => strip(x, -12, x, -15.4 - (i % 3), 0.9, 6, m.rime, 0.5)),
    ];
  }
  // Reeds cased in rime. They ring when a hull goes by.
  return Array.from({ length: 11 }, (_, i) => {
    const x = -7 + i * 1.4,
      tall = 9 + random() * 15,
      lean = (random() - 0.3) * 0.34;
    return [
      ...blade(x, tall, lean, 0.8, i % 3, i % 2 ? m.rime : m.coat),
      ellipsoid(x + lean * tall, -18 + tall, (i % 3) + 0.3, 0.7, 1.9, 0.6, i % 4 ? m.ice : m.lamp),
    ];
  }).flat();
}
