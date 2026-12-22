import * as THREE from 'three';
import { createSeededRandom } from '../utils/seededRandom';
import { dawnStone } from './gates/answer';
import { crown, gardenStone, ivy } from './gates/aqueduct';
import { drum, hoop, lancet } from './gates/kit';
import { shard } from './gates/lantern';
import { boulder, seamStone, stone } from './gates/loose';
import { pearl, taper } from './gates/ribs';
import { duskGlass } from './gates/sundial';
import { box, ellipsoid } from './kit';
import { strip } from './lightCraftParts';
import { blade, type Parts } from './vergeParts';

/** The roadsides past the Veil, sectors 10 to 14. */

const turned = (parts: Parts, angle: number): Parts => {
  const laid = new THREE.Group();
  laid.add(...parts);
  laid.rotation.z = angle;
  return [laid];
};
const ringOf = (r: number, tube: number, skin: THREE.Material, x = 0, y = 0, z = 0) => {
  const ring = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 10, 60), skin);
  ring.position.set(x, y, z);
  return ring;
};

export function gravity(kind: number): Parts {
  const m = seamStone();
  const random = createSeededRandom('gravity ' + kind);
  if (kind === 0)
    // A cairn. The top stones have let go and stayed.
    return [
      ...[0, 1, 2, 3, 4, 5].map((i) =>
        stone(
          (random() - 0.5) * i * 0.9,
          -15.4 + i * 4.4 + i * i * 0.34,
          0,
          10 - i * 1.4,
          3.9 - i * 0.2,
          (random() - 0.5) * 0.12 * i,
          m,
          [m.shell, m.coat, m.accent][i % 3]!
        )
      ),
      boulder(-7, -17, -1, 2.6, random, m.rock),
      boulder(7.4, -17.4, 1, 2, random, m.rock),
      ellipsoid(1, 19, 0, 0.8, 1.2, 0.8, m.lamp),
    ];
  if (kind === 1)
    // A milestone in two halves, with the break still lit.
    return [
      box(0, -16.8, 0, 9, 2.6, 6, m.coat),
      strip(0, -16, 0, -3, 6, 0, m.shell, 4),
      ellipsoid(0, -1.2, 0, 2.6, 0.7, 1.6, m.lamp),
      strip(0.8, 1.4, 1.4, 10, 5.6, 0, m.shell, 4),
      strip(1.4, 10, 1.8, 15, 3, 0, m.coat, 3),
      ringOf(5.2, 0.3, m.edge, 0.4, -0.4),
      ...[-13, -10, -7].map((y) => strip(-1.8, y, 1.8, y, 0.5, 2.3, m.dark, 0.2)),
      strip(0, 4, 0.4, 9, 0.6, 2.3, m.lamp, 0.2),
    ];
  if (kind === 2)
    // Threadgrass: the seeds have already fallen, upward.
    return Array.from({ length: 11 }, (_, i) => {
      const x = -6 + i * 1.2,
        tall = 9 + random() * 14,
        lean = (random() - 0.5) * 0.4;
      const tip = x + lean * tall;
      return [
        ...blade(x, tall, lean, 0.65, i % 3, i % 2 ? m.accent : m.coat),
        ellipsoid(tip, -17 + tall, i % 3, 0.6, 0.9, 0.5, m.lamp),
        ...(i % 2 ? [ellipsoid(tip + 0.4, -13.6 + tall, i % 3, 0.34, 0.5, 0.3, m.hot)] : []),
      ];
    }).flat();
  if (kind === 3)
    // Part of a vault, still curved.
    return [
      ...Array.from({ length: 7 }, (_, i) => {
        const a = Math.PI * (0.12 + i * 0.127);
        return stone(
          Math.cos(a) * 12,
          -6 + Math.sin(a) * 12,
          0,
          4.9,
          6.4,
          a - Math.PI / 2 + (random() - 0.5) * 0.1,
          m,
          [m.shell, m.accent, m.coat][i % 3]!
        );
      }),
      ...[-4, 1, 5].map((x) => boulder(x, -7 + random() * 3, 0, 2 + random(), random, m.rock)),
    ];
  // A window that hung from the inverted city, lancet down.
  return turned(
    [
      ...lancet(0, -9, 0, 6, 18, m.shell, m.void),
      strip(0, -9, 0, 12, 0.9, 2, m.shell, 0.8),
      ...[-4, 2, 8].map((y) => strip(-3, y, 3, y, 0.8, 2, m.shell, 0.8)),
      ...[-1, 1].map((k) => strip(k * 1.5, -7, k * 1.5, k > 0 ? 5 : 0, 0.5, 1.6, m.lamp, 0.3)),
    ],
    2.7
  );
}

export function garden(kind: number): Parts {
  const m = gardenStone();
  const random = createSeededRandom('garden ' + kind);
  if (kind === 0)
    // A young maple nobody planted.
    return [
      taper(
        [
          [0, -20, 0],
          [1.4, -9, 0],
          [-0.6, 0, 0],
          [0.6, 8, 0],
        ],
        (u) => 1.3 - u * 0.8,
        m.bark
      ),
      strip(0.4, -5, 6, 3, 0.8, 0, m.bark, 0.7),
      strip(-0.2, -2, -5.6, 5, 0.7, 0, m.bark, 0.6),
      ...crown(0.4, 11, 0, 6, random, m, 0),
      ...crown(6.4, 4.6, 1, 4, random, m, 1),
      ...crown(-6, 6, -1, 4, random, m, 0),
    ];
  if (kind === 1)
    // A fountain bowl on a fluted post. It still runs over.
    return [
      drum(0, -18, 0, 4.4, 2, m.coat, 3.8),
      drum(0, -16, 0, 1.5, 13, m.shell, 1.2),
      hoop(0, -10, 0, 1.6, 0.4, m.gold),
      drum(0, -3, 0, 2, 4.4, m.shell, 7),
      hoop(0, 1.4, 0, 7, 0.6, m.gold),
      ellipsoid(0, 1.6, 0, 6.4, 0.9, 5, m.water),
      drum(0, 1.6, 0, 0.7, 5, m.gold, 0.5),
      ellipsoid(0, 7.6, 0, 1.5, 1.9, 1.5, m.lamp),
      ...[-1, 1].map((k) => strip(k * 6.4, 1.6, k * 7.2, -17, 0.7, 2, m.water, 0.3)),
      ...ivy(-3, -2, 3, 11, random, m),
    ];
  if (kind === 2)
    // Tall grass and poppies.
    return Array.from({ length: 15 }, (_, i) => {
      const x = -7 + i,
        tall = 8 + random() * 15,
        lean = (random() - 0.4) * 0.5;
      const tip = x + lean * tall;
      const stem = blade(x, tall, lean, 0.65, i % 3, m.leaves[i % 2 ? 3 : 4]!);
      if (i % 3) return stem;
      return [
        ...stem,
        ...[-1, 0, 1].map((k) => {
          const petal = ellipsoid(tip + k * 1.1, -17 + tall, i % 3, 1.1, 1.6, 0.7, m.leaves[i % 2 ? 0 : 2]!);
          petal.rotation.z = -k * 0.6;
          return petal;
        }),
        ellipsoid(tip, -17.4 + tall, 1.4, 0.6, 0.6, 0.4, m.hot),
      ];
    }).flat();
  if (kind === 3)
    // A column, down on its side, roots through the joints.
    return turned(
      [
        ...[-12, -4, 4].map((y, i) => drum((i - 1) * 0.8, y, 0, 4.6, 7.4, i % 2 ? m.coat : m.shell, 4.4)),
        ...[-12, -4, 4].flatMap((y, i) =>
          [-2.6, -0.9, 0.9, 2.6].map((x) =>
            strip(x + (i - 1) * 0.8, y + 0.5, x + (i - 1) * 0.8, y + 6.8, 0.4, 4.4, m.dark, 0.3)
          )
        ),
        box(0.8, 12.4, 0, 12, 1.8, 9, m.shell),
        ...ivy(-3, 13, 5, 20, random, m),
      ],
      1.35
    );
  // Two oil jars and the seeds that spilled from them.
  return [-7, 6].flatMap((x, i) => [
    ellipsoid(x, i * 2 - 1, 0, 5.4 - i, 7 - i, 4, i ? m.accent : m.coat),
    drum(x, 4.6, 0, 2, 3, i ? m.accent : m.coat, 2.8),
    hoop(x, 7.6, 0, 2.8, 0.6, m.gold),
    ...[-1, 1].map((k) => ringOf(1.8, 0.4, m.shell, x + k * 4, 4, 0)),
    ...[0, 1, 2, 3].map((k) => ellipsoid(x - 4 + k * 2.6, -8 + random() * 2, 3, 0.8, 0.8, 0.6, k % 2 ? m.dim : m.gold)),
  ]);
}

export function twinSuns(kind: number): Parts {
  const m = duskGlass();
  const random = createSeededRandom('suns ' + kind);
  const skins = [m.gem, m.rose, m.edge];
  if (kind === 0 || kind === 3)
    return Array.from({ length: 8 }, (_, i) =>
      shard(
        (i - 3.5) * 1.5,
        -21,
        (i % 3) - 1,
        (kind ? 24 : 31) * (1 - Math.abs(i - 3.2) * 0.17) * (0.75 + random() * 0.35),
        1 + random(),
        (3.5 - i) * 0.12,
        skins[(i + kind) % 3]!
      )
    );
  if (kind === 1)
    // A channel buoy with a lamp for each sun.
    return [
      ellipsoid(0, -16.4, 0, 6.4, 3, 5, m.coat),
      hoop(0, -15.4, 0, 6, 0.6, m.accent),
      ...[-1, 1].map((k) => strip(k * 4, -14.6, k * 1.2, 3, 0.8, 0, m.shell, 0.8)),
      ...[-10, -4].map((y) => strip(-3.4 - y * 0.02, y, 3.4 + y * 0.02, y, 0.5, 0, m.shell, 0.5)),
      drum(0, 2.4, 0, 2.4, 1.2, m.shell),
      ellipsoid(-1.8, 6.6, 0, 2.2, 2.2, 2.2, m.lamp),
      ellipsoid(2.6, 5.4, 0, 1.5, 1.5, 1.5, m.pink),
      ringOf(5, 0.34, m.edge, 0.2, 6.4),
    ];
  if (kind === 2)
    // Glass lotus. They open twice a day here.
    return [
      [-6, -13, 0.8],
      [5, -10, 1.15],
      [0, 0, 0.7],
    ].flatMap(([x, y, size], n) => [
      strip(x! * 0.7, -21, x!, y!, 0.6, -1, m.coat, 0.5),
      ...[-3, -2, -1, 0, 1, 2, 3].map((k) =>
        shard(x!, y!, 1.5 - Math.abs(k) * 0.5, 8.4 * size!, 1.3 * size!, -k * 0.38, k % 2 ? m.rose : m.gem)
      ),
      ellipsoid(x!, y! + 2 * size!, 2.6, 1.3 * size!, 1.7 * size!, 1, n % 2 ? m.lamp : m.pink),
    ]);
  // A drowned dial.
  return [
    ringOf(11, 1.4, m.shell),
    ringOf(7, 0.5, m.accent),
    ...Array.from({ length: 12 }, (_, i) => {
      const a = (i / 12) * Math.PI * 2;
      return strip(Math.cos(a) * 8, Math.sin(a) * 8, Math.cos(a) * 10, Math.sin(a) * 10, 0.7, 0.4, m.edge, 0.4);
    }),
    strip(0, 0, 5, 7, 1.2, 1, m.coat, 0.8),
    ellipsoid(0, 0, 1.4, 1.6, 1.6, 0.8, m.lamp),
  ];
}

export function migration(kind: number): Parts {
  const m = pearl();
  const random = createSeededRandom('migration ' + kind);
  if (kind === 0)
    // A cloud fan, ribbed like a wing.
    return [
      ...Array.from({ length: 11 }, (_, i) => {
        const a = (i / 10 - 0.5) * 1.9;
        const long = 30 - Math.abs(i - 5) * 2.2;
        return taper(
          [
            [0, -20, 0],
            [Math.sin(a) * long * 0.4, -20 + Math.cos(a) * long * 0.5, 0.6],
            [Math.sin(a) * long * 0.74, -20 + Math.cos(a * 0.8) * long, 0],
          ],
          (u) => 0.95 - u * 0.6,
          i % 2 ? m.nacre : m.pale
        );
      }),
      ...[12, 18, 24].map((r) =>
        taper(
          Array.from({ length: 9 }, (_, k) => {
            const a = (k / 8 - 0.5) * 1.5;
            return [Math.sin(a) * r * 0.86, -20 + Math.cos(a) * r, 0.3] as const;
          }),
          () => 0.3,
          m.accent
        )
      ),
      ...[-2, 0, 2].map((k) => ellipsoid(k * 3.6, 8.6 - Math.abs(k) * 1.6, 1, 0.8, 1.1, 0.7, m.lamp)),
    ];
  if (kind === 1)
    // A clutch in a bowl of shell. One is awake.
    return [
      ...Array.from({ length: 9 }, (_, i) => {
        const k = i / 4 - 1;
        return taper(
          [
            [k * 3, -20, 0],
            [k * 9, -15, 2],
            [k * 10, -6 - Math.abs(k) * -3, 1],
          ],
          (u) => 1.5 - u,
          i % 2 ? m.bone : m.nacre
        );
      }),
      ellipsoid(-4, -8.6, 0, 4, 5.6, 3.6, m.nacre),
      ellipsoid(4.4, -9, 0, 3.8, 5, 3.4, m.pale),
      ellipsoid(0.4, -5, -1, 4, 6, 3.4, m.bone),
      ellipsoid(4.4, -8.6, 3, 1.6, 2.2, 0.8, m.lamp),
      ...[-1, 0, 1].map((i) => ellipsoid(-4 + i * 1.5, -6 + Math.abs(i), 3.2, 0.5, 0.7, 0.4, m.dim)),
    ];
  if (kind === 2)
    // Tendrils. Their lights answer whoever goes by.
    return [-6, -2.6, 0.6, 4, 7].flatMap((x, i) => {
      const tall = [14, 27, 20, 30, 12][i]!,
        side = i % 2 ? 1 : -1;
      return [
        taper(
          [
            [x, -20, 0],
            [x + side * 1.6, -20 + tall * 0.4, 0],
            [x - side * 0.6, -20 + tall * 0.8, 0],
            [x + side * 2, -20 + tall, 0],
            [x + side * 3.6, -21.6 + tall, 0],
          ],
          (u) => 1 - u * 0.75,
          i % 2 ? m.hide : m.pale
        ),
        ellipsoid(x + side * 3.6, -22.4 + tall, 0.4, 1, 1.3, 1, m.lamp),
        ...[0.35, 0.6].map((u) => ellipsoid(x + side * (0.9 - u), -20 + tall * u, 1, 0.4, 0.5, 0.3, m.hot)),
      ];
    });
  if (kind === 3) {
    // A coiled shell older than the clouds.
    const spin = Array.from({ length: 34 }, (_, i) => {
      const a = i * 0.46;
      const r = 13 * Math.exp(-i * 0.062);
      return [Math.cos(a) * r, Math.sin(a) * r, i * 0.03] as const;
    });
    return [
      taper(spin, (u) => 4.2 * (1 - u * 0.84), m.nacre),
      ...spin.slice(0, 22).map(([x, y], i) => {
        const long = 3.6 * Math.exp(-i * 0.055),
          d = Math.hypot(x, y);
        return strip(
          x - (x / d) * long,
          y - (y / d) * long,
          x + (x / d) * long,
          y + (y / d) * long,
          0.5,
          4.4 - i * 0.12,
          m.accent,
          0.4
        );
      }),
      ellipsoid(0, 0, 2, 1.5, 1.5, 0.8, m.dim),
    ];
  }
  // Small ribs along a small spine.
  return [
    taper(
      [
        [-16, 6, 0],
        [-5, 9, 0],
        [7, 7, 0],
        [16, 1, 0],
      ],
      (u) => 1 + Math.sin(u * Math.PI) * 1.1,
      m.bone
    ),
    ...Array.from({ length: 8 }, (_, i) => {
      const x = -12 + i * 3.4,
        y = 8.6 - Math.abs(i - 2.6) * 0.6;
      return taper(
        [
          [x, y, 0],
          [x + 2.4, y - 5, 2],
          [x + 1.4, y - 12 - random() * 2, 1],
        ],
        (u) => 1 - u * 0.7,
        i % 3 ? m.bone : m.nacre
      );
    }),
  ];
}

export function dawnRoad(kind: number): Parts {
  const m = dawnStone();
  const random = createSeededRandom('dawn ' + kind);
  const petal = new THREE.MeshStandardMaterial({ color: '#ffb52e', roughness: 0.5 });
  const leaf = new THREE.MeshStandardMaterial({ color: '#7a6a3a', roughness: 0.8 });
  if (kind === 0)
    // A pilgrim's lamp house.
    return [
      box(0, -17, 0, 9, 2.4, 7, m.shell),
      drum(0, -16, 0, 2, 15, m.coat, 1.6),
      ...[-13, -3].map((y) => hoop(0, y, 0, 2, 0.5, m.gold)),
      box(0, 0, 0, 8, 1.4, 7, m.gold),
      ellipsoid(0, 5, 0, 2.2, 3.4, 2, m.hot),
      ...[-3.2, 3.2].map((x) => strip(x, 0.6, x, 10, 1, 0, m.shell, 2.4)),
      strip(-5, 10, 0, 15, 1.4, 0, m.accent, 4),
      strip(5, 10, 0, 15, 1.4, 0, m.accent, 4),
      box(0, 10, 0, 10, 1, 7, m.gold),
      ellipsoid(0, 16.6, 0, 0.8, 1.6, 0.8, m.gold),
    ];
  if (kind === 1)
    // A mirror on a stand that passes the light along.
    return [
      ...[-1, 0, 1].map((k) => strip(k * 6, -20, 0, -3, 0.9, k ? 0 : 2, m.coat, 0.9)),
      ellipsoid(0, -3, 0, 1.4, 1.4, 1.4, m.gold),
      strip(0, -3, 0, 0, 1, 0, m.gold, 1),
      ellipsoid(0, 7.4, 0, 6.6, 6.6, 1, m.prism),
      ringOf(7, 0.8, m.gold, 0, 7.4),
      ringOf(4, 0.3, m.gold, 0, 7.4, 1),
      ellipsoid(0, 7.4, 1.4, 2, 2, 0.5, m.hot),
      ...Array.from({ length: 12 }, (_, i) => {
        const a = (i / 12) * Math.PI * 2;
        const far = i % 2 ? 9.2 : 10.6;
        return strip(
          Math.cos(a) * 7.6,
          7.4 + Math.sin(a) * 7.6,
          Math.cos(a) * far,
          7.4 + Math.sin(a) * far,
          0.7,
          0,
          m.gold,
          0.5
        );
      }),
    ];
  if (kind === 2)
    // Morning wheels, all facing the first lamp.
    return [-5.6, 0.4, 6].flatMap((x, i) => {
      const tall = [15, 25, 19][i]!,
        lean = [-0.1, 0.06, 0.16][i]!;
      const tip = x + lean * tall,
        top = -18 + tall;
      return [
        ...blade(x, tall, lean, 0.8, 0, leaf),
        ...blade(x, tall * 0.55, lean + (i % 2 ? 0.7 : -0.7), 1.6, 0.4, leaf),
        ...Array.from({ length: 13 }, (_, k) => {
          const a = (k / 13) * Math.PI * 2;
          const wing = ellipsoid(tip + Math.cos(a) * 3, top + Math.sin(a) * 3, 0.4, 1.8, 0.75, 0.4, petal);
          wing.rotation.z = a;
          return wing;
        }),
        ellipsoid(tip, top, 0.9, 1.9, 1.9, 0.8, m.accent),
        ellipsoid(tip, top, 1.6, 1, 1, 0.4, m.lamp),
      ];
    });
  if (kind === 3)
    // A pavement sun.
    return [
      ringOf(12, 1.2, m.gold),
      ellipsoid(0, 0, -0.6, 11.6, 11.6, 0.5, m.coat),
      ...Array.from({ length: 16 }, (_, i) => {
        const a = (i / 16) * Math.PI * 2;
        const far = i % 2 ? 8 : 10.4;
        return strip(
          Math.cos(a) * 4.8,
          Math.sin(a) * 4.8,
          Math.cos(a) * far,
          Math.sin(a) * far,
          i % 2 ? 1.1 : 1.7,
          0.4,
          i % 2 ? m.prism : m.shell,
          0.5
        );
      }),
      ellipsoid(0, 0, 0.4, 4, 4, 0.8, m.gold),
      ellipsoid(0, 0, 1.2, 2.2, 2.2, 0.5, m.dim),
    ];
  // Temple steps, with one lamp niche still going.
  return [
    ...[0, 1, 2, 3].flatMap((row) =>
      Array.from({ length: 5 - row }, (_, i) =>
        box(-13 + i * 6.6 + row * 3.3, -9 + row * 5.6, random() * 0.8, 6.2, 5, 3, random() < 0.35 ? m.coat : m.shell)
      )
    ),
    ...lancet(0.2, -5.4, 2.4, 2.6, 6, m.gold, m.lamp),
  ];
}
