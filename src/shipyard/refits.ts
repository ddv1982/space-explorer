import * as THREE from 'three';
import { craftMaterials, facet } from './craft';
import { ringZ } from './bossKit';
import { box, ellipsoid, podY } from './kit';
import { onSide, strip, SIDES, type Pt } from './lightCraftParts';

const skin = (shell: string, coat: string, glow: string, hot = '#ffffff') =>
  craftMaterials({ shell, coat, accent: coat, glow, hot, wear: 0.3 });

/** The eight parts a specialisation bolts onto a hull. Each keeps to its own place, so four can be worn at once. */
const PARTS: readonly (() => THREE.Object3D[])[] = [
  // Regenerative plating: two repair pods joined by a lit vein.
  () => {
    const m = skin('#dff3e8', '#1e8a66', '#5dffb0');
    return SIDES.flatMap((side) => [
      ellipsoid(side * 5.6, -1.5, 4.4, 1.9, 3.5, 1.5, m.coat),
      ellipsoid(side * 5.6, -1.5, 5.5, 1, 2.3, 0.7, m.lamp),
      strip(side * 5.4, 2, side * 2.2, 6.4, 0.7, 4.6, m.lamp),
      strip(side * 5.4, -5, side * 2.4, -8, 0.7, 4.6, m.lamp),
    ]);
  },
  // Reinforced armour: overlapping shoulder plates with a bright lip.
  () => {
    const m = skin('#cfd6de', '#5b6775', '#ffd27a');
    return SIDES.flatMap((side) =>
      [0, 1, 2].flatMap((i) => {
        const y = 5.4 - i * 5,
          x = 4.4 + i * 1.7;
        const plate = (grow: number): Pt[] =>
          onSide(
            [
              [x - 1.6 - grow, y + 2.4 + grow],
              [x + 1.8 + grow, y + 0.9 + grow],
              [x + 2.9 + grow, y - 3.1 - grow],
              [x - 1.6 - grow, y - 2.5 - grow],
            ],
            side
          );
        return [
          facet(plate(0.5), 3.4 + i * 0.5, 1.2, 0.2, m.edge),
          facet(plate(0), 4.3 + i * 0.5, 1.2, 0.25, i % 2 ? m.coat : m.shell),
          ellipsoid(side * (x + 0.6), y - 0.4, 5.7 + i * 0.5, 0.55, 0.55, 0.4, m.lamp),
        ];
      })
    );
  },
  // Armour piercing: twin rails past the nose.
  () => {
    const m = skin('#dbe9f5', '#2b5f96', '#7de4ff');
    return SIDES.flatMap((side) => [
      box(side * 1.9, 13, 4.4, 1.3, 14.6, 1.6, m.steel),
      box(side * 1.9, 19.4, 4.6, 1.8, 2, 2, m.shell),
      strip(side * 1.9, 7, side * 1.9, 18, 0.46, 5.5, m.lamp),
      ...[8, 11, 14].map((y) => box(0, y, 4.2, 5, 0.8, 1.6, m.coat)),
    ]);
  },
  // Explosive impacts: a warhead under each shoulder, orange nose first.
  () => {
    const m = skin('#efe3d4', '#b5441a', '#ff8a2a', '#ffe2a8');
    return SIDES.flatMap((side) => [
      ellipsoid(side * 6.4, 8.4, 4.2, 1.9, 4.6, 1.9, m.shell),
      ellipsoid(side * 6.4, 11.6, 4.5, 1.4, 2.3, 1.6, m.lamp),
      box(side * 6.4, 7.6, 5.6, 3.3, 1, 0.8, m.coat),
      box(side * 6.4, 5.4, 5.4, 2.9, 0.8, 0.8, m.dark),
    ]);
  },
  // Sustained overdrive: heat fins that glow along their roots.
  () => {
    const m = skin('#d5dbe2', '#3c4654', '#ff6a2c');
    return SIDES.flatMap((side) =>
      [0, 1, 2, 3].flatMap((i) => [
        strip(side * 8.6, -3.4 - i * 2.5, side * 14.4, -6 - i * 2.5, 1.2, 4.6, i % 2 ? m.shell : m.coat, 1.4),
        strip(side * 8.8, -4.5 - i * 2.5, side * 12.8, -6.3 - i * 2.5, 0.6, 4.9, m.lamp, 0.8),
      ])
    );
  },
  // Charged burst: a stack of gold coils on each wing root.
  () => {
    const m = skin('#d9a441', '#7a4d14', '#ffd24a', '#fff4c4');
    return SIDES.flatMap((side) => [
      podY(side * 11, -1.5, 4, 0.9, 9, m.steel),
      ...[0, 1, 2, 3].map((i) => ellipsoid(side * 11, 2 - i * 2.4, 4.6, 2.1, 0.7, 1.5, i % 2 ? m.shell : m.lamp)),
      ellipsoid(side * 11, 4.4, 4.8, 1.2, 1.6, 1.1, m.hot),
    ]);
  },
  // Shield generator: a turning ring held over the spine.
  () => {
    const m = skin('#d6ecff', '#2564a8', '#4fc4ff');
    return [
      ringZ(0, -7, 5, 4.4, 0.75, m.shell),
      ringZ(0, -7, 5.4, 3.2, 0.34, m.lamp),
      ellipsoid(0, -7, 5.4, 1.5, 1.5, 1.2, m.hot),
      ...[0, 1, 2].map((i) => {
        const a = Math.PI / 2 + (i * Math.PI * 2) / 3;
        return strip(
          Math.cos(a) * 1.6,
          -7 + Math.sin(a) * 1.6,
          Math.cos(a) * 4.4,
          -7 + Math.sin(a) * 4.4,
          0.8,
          5,
          m.coat
        );
      }),
    ];
  },
  // Reflector: three mirrored facets each side of the nose.
  () => {
    const m = skin('#f4f1ff', '#7a62c4', '#d6c2ff');
    const mirror = new THREE.MeshPhysicalMaterial({
      color: '#dfe6ff',
      metalness: 1,
      roughness: 0.08,
      clearcoat: 1,
      iridescence: 1,
      iridescenceIOR: 1.7,
    });
    return SIDES.flatMap((side) =>
      [0, 1, 2].flatMap((i) => {
        const x = 9.4 + i * 2.6,
          y = 9 - i * 4;
        const face: Pt[] = onSide(
          [
            [x - 2, y + 3.4],
            [x + 0.8, y + 2],
            [x + 1.9, y - 2.4],
            [x - 0.7, y - 1.6],
          ],
          side
        );
        return [
          facet(face, 4.6, 0.9, 0.3, mirror),
          strip(side * (x + 1.1), y + 2.2, side * (x + 2.1), y - 2.2, 0.5, 5.2, m.lamp),
        ];
      })
    );
  },
];

export function buildRefit(frame: number) {
  const group = new THREE.Group();
  group.add(...PARTS[frame]!());
  return group;
}
