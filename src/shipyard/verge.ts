import * as THREE from 'three';
import type { Surface } from '../config/surfaces';
import { createSeededRandom } from '../utils/seededRandom';
import { cog, drum, hoop } from './gates/kit';
import { wreck } from './gates/carrier';
import { coral, reef, shard } from './gates/lantern';
import { craftMaterials } from './craft';
import { box, ellipsoid } from './kit';
import { strip } from './lightCraftParts';

/**
 * What grows, stands and lies buried along each road. Three frames stand on the near shoulder with their feet at
 * y = -18; two lie in the bank and are worn into it by the baker. One unit is four game units.
 */
export const VERGE_FRAME = 40;
export const VERGE_KINDS = 5;
type Parts = THREE.Object3D[];

function group(parts: Parts) {
  const root = new THREE.Group();
  root.add(...parts);
  const frame = new THREE.Group();
  frame.add(root);
  return frame;
}

/** A tapering blade that bends with its height. */
function blade(x: number, tall: number, lean: number, wide: number, z: number, skin: THREE.Material) {
  const steps = 7;
  const at = (i: number) => {
    const t = i / steps;
    return [x + lean * tall * t * t, -18 + tall * t] as const;
  };
  return Array.from({ length: steps }, (_, i) => {
    const [x0, y0] = at(i),
      [x1, y1] = at(i + 1.15);
    return strip(x0, y0, x1, y1, wide * (1 - (i / steps) * 0.85), z, skin, 0.4);
  });
}

const brass = () =>
  craftMaterials({
    shell: '#c08a3e',
    coat: '#5a4038',
    accent: '#3f9c94',
    glow: '#ffb84c',
    hot: '#ffd98c',
    wear: 0.8,
    metalness: 0.4,
    calm: 0.4,
  });

function clockwork(kind: number): Parts {
  const m = brass();
  const skin = { rim: m.shell, web: m.coat, hub: m.edge, pin: m.dim };
  if (kind === 0)
    // Signal lamp with a wind vane.
    return [
      drum(0, -18, 0, 0.7, 24, m.coat, 0.5),
      drum(0, -18, 0, 2.6, 2, m.shell, 1.4),
      ...[-10, -3, 4].map((y) => hoop(0, y, 0, 0.8, 0.28, m.shell)),
      ellipsoid(0, 8.6, 0, 2, 2.6, 2, m.lamp),
      ...[-1.6, 0, 1.6].map((x) => strip(x, 6, x * 0.7, 11.2, 0.3, 2, m.shell, 0.3)),
      drum(0, 11, 0, 2.4, 1.6, m.accent, 0.4),
      strip(-4, 14, 4, 14, 0.4, 0, m.edge),
      drum(0, 12, 0, 0.2, 3, m.edge),
      ellipsoid(4.4, 14, 0, 0.9, 0.9, 0.4, m.accent),
    ];
  if (kind === 1) {
    // Two steam pipes with a gauge.
    return [
      drum(-3, -18, 0, 1.5, 17, m.shell),
      drum(2.4, -18, -1, 1.1, 22, m.coat),
      ...[-14, -7, -2].flatMap((y) => [hoop(-3, y, 0, 1.7, 0.34, m.edge), hoop(2.4, y + 3, -1, 1.3, 0.3, m.shell)]),
      drum(-3, -1, 0, 2.2, 1, m.accent),
      drum(2.4, 4, -1, 1.7, 0.8, m.accent, 2.1),
      strip(-3, -8, 2.4, -8, 1.1, 0, m.steel, 1),
      ellipsoid(-3, -9, 2, 2.1, 2.1, 0.4, m.shell),
      ellipsoid(-3, -9, 2.4, 1.6, 1.6, 0.3, m.dim),
      strip(-3, -9, -2, -7.9, 0.3, 2.9, m.dark, 0.1),
    ];
  }
  if (kind === 2) {
    // Copper reeds. The wind plays them.
    const random = createSeededRandom('reeds');
    return Array.from({ length: 13 }, (_, i) =>
      blade(-6 + i, 10 + random() * 14, (random() - 0.4) * 0.5, 0.8, i % 3, [m.accent, m.shell, m.coat][i % 3]!)
    ).flat();
  }
  const wheel = cog(kind === 3 ? 14 : 9, kind === 3 ? 20 : 14, kind === 3 ? 6 : 5, skin, 2);
  if (kind === 3) return [wheel];
  const small = cog(5.6, 10, 4, { ...skin, rim: m.accent }, 2);
  wheel.position.set(-4, -2, 0);
  small.position.set(9.6, 6.4, -0.6);
  small.rotation.z = 0.24;
  return [wheel, small];
}

function shoal(kind: number): Parts {
  const m = reef();
  const random = createSeededRandom('verge ' + kind);
  if (kind === 0 || kind === 3)
    return Array.from({ length: 7 }, (_, i) =>
      shard(
        (i - 3) * 1.5,
        -20,
        (i % 3) - 1,
        (kind ? 26 : 30) * (1 - Math.abs(i - 2.6) * 0.2) * (0.7 + random() * 0.4),
        1.1 + random(),
        (3 - i) * 0.13,
        (i + kind) % 3 ? m.gem : m.rose
      )
    );
  if (kind === 1 || kind === 4) return coral(0, -20, 0, kind === 1 ? 9 : 7, kind === 1 ? 0.06 : -0.2, 1.7, random, m);
  // Lantern buds on long stems.
  return [-5, -1, 4, 7].flatMap((x, i) => {
    const tall = [15, 27, 20, 11][i]!,
      lean = [-0.2, 0.05, 0.16, 0.4][i]!;
    const tip = x + lean * tall,
      top = -18 + tall;
    return [
      ...blade(x, tall, lean, 0.7, 0, m.stem),
      ellipsoid(tip, top + 1.4, 0, 1.4, 2.1, 1.4, m.paper),
      ...[-1, 0, 1].map((k) => strip(tip + k * 0.8, top - 1, tip + k * 1.7, top + 3.2, 0.8, 1, m.twig, 0.3)),
    ];
  });
}

function graves(kind: number): Parts {
  const m = wreck();
  const random = createSeededRandom('graves ' + kind);
  const dry = new THREE.MeshStandardMaterial({ color: '#d9a066', roughness: 0.9 });
  const straw = new THREE.MeshStandardMaterial({ color: '#8c5b3a', roughness: 0.9 });
  if (kind === 0)
    return Array.from({ length: 15 }, (_, i) =>
      blade(-6 + i * 0.85, 8 + random() * 16, 0.2 + random() * 0.45, 0.6, i % 3, i % 3 ? dry : straw)
    ).flat();
  if (kind === 1)
    // A survey marker: pole, lamp and a torn pennant.
    return [
      drum(0, -18, 0, 0.45, 28, m.steel),
      drum(0, -18, 0, 2, 1.4, m.coat, 1),
      ellipsoid(0, 10.6, 0, 1.2, 1.5, 1.2, m.lamp),
      slabFlag(m.accent),
      box(0, -4, 0.7, 4.4, 2.6, 0.4, m.shell),
      ...[-1.2, 0, 1.2].map((x) => strip(x, -4.8, x, -3.2, 0.4, 1.1, m.dark, 0.2)),
    ];
  if (kind === 2)
    // An escape pod's fin and a loop of cable.
    return [
      strip(-6, -20, 3, 3, 6, 0, m.shell, 1.2),
      strip(-3.6, -20, 5, 2, 1.4, 0.9, m.accent, 0.6),
      strip(-9, -20, -2, -5, 2, -1, m.coat, 1),
      ...Array.from({ length: 11 }, (_, i) => {
        const at = (k: number) =>
          [6 + 4 * Math.cos((k * Math.PI) / 10), -18 + 7 * Math.sin((k * Math.PI) / 10)] as const;
        return strip(...at(i), ...at(i + 1), 0.6, 1, m.dark, 0.6);
      }).slice(0, 10),
      ellipsoid(1.4, -5, 1.2, 0.7, 0.7, 0.3, m.dim),
    ];
  if (kind === 3) {
    // Ship wheel strut and a round hatch.
    const hatch = new THREE.Mesh(new THREE.TorusGeometry(10, 1.8, 10, 54), m.shell);
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(9.4, 9.4, 0.8, 48), m.coat);
    plate.rotation.x = Math.PI / 2;
    return [
      hatch,
      plate,
      ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) =>
        ellipsoid(Math.cos(i * 0.785) * 10, Math.sin(i * 0.785) * 10, 1.7, 0.7, 0.7, 0.4, m.edge)
      ),
      strip(-6, 0, 6, 0, 1.4, 1, m.steel, 0.8),
      strip(0, -6, 0, 6, 1.4, 1, m.steel, 0.8),
    ];
  }
  return [-1, 0, 1].flatMap((i) => [
    strip(-15, i * 6 - 2, 15, i * 6 + 3, 4.6, i, i ? m.coat : m.shell, 0.8),
    ...[-10, -3, 4, 11].map((x) =>
      ellipsoid(x, i * 6 + x * 0.166 + 0.5, i + 0.8, 1, 1.2, 0.3, (x + i) % 2 ? m.dark : m.dim)
    ),
  ]);
}

function kiln(kind: number): Parts {
  const m = craftMaterials({
    shell: '#8a5f4c',
    coat: '#4a3f47',
    accent: '#d9601c',
    glow: '#ff7a24',
    hot: '#ffd98c',
    wear: 1,
    metalness: 0.3,
    calm: 0.3,
  });
  const glass = new THREE.MeshPhysicalMaterial({
    color: '#3a1712',
    roughness: 0.08,
    clearcoat: 1,
    emissive: '#c23508',
    emissiveIntensity: 0.4,
    flatShading: true,
  });
  const random = createSeededRandom('kiln ' + kind);
  if (kind === 0)
    // Slag glass, still warm at the root.
    return [
      ...Array.from({ length: 8 }, (_, i) =>
        shard((i - 3.5) * 1.6, -20, (i % 3) - 1, 9 + random() * 18, 0.8 + random() * 1.3, (3.5 - i) * 0.12, glass)
      ),
      ellipsoid(0, -17.6, 2, 5, 0.8, 0.6, m.dim),
    ];
  if (kind === 1)
    // A brazier the convoy left burning.
    return [
      ...[-1, 0, 1].map((k) => strip(k * 5, -18, k * -1.4, 2, 0.8, k, m.steel, 0.8)),
      drum(0, 1, 0, 2.4, 4, m.coat, 4.4),
      hoop(0, 5, 0, 4.4, 0.5, m.shell),
      hoop(0, -7, 0, 2.2, 0.3, m.steel),
      ...[-2, 0, 2].map((x) => ellipsoid(x, 6 + (x ? 0 : 1.6), 0, 1.5, 2.4, 1.2, x ? m.lamp : m.hot)),
    ];
  if (kind === 2)
    // Burnt stalks with an ember at each tip.
    return Array.from({ length: 9 }, (_, i) => {
      const x = -5 + i * 1.2,
        tall = 9 + random() * 14,
        lean = (random() - 0.45) * 0.5;
      return [
        ...blade(x, tall, lean, 0.55, i % 3, m.dark),
        ellipsoid(x + lean * tall, -18 + tall, i % 3, 0.55, 0.8, 0.5, m.lamp),
      ];
    }).flat();
  if (kind === 3)
    // A mould wheel, dropped and never fetched.
    return [
      cog(12, 16, 5, { rim: m.shell, web: m.coat, hub: m.steel, pin: m.dim }, 2),
      ...Array.from({ length: 9 }, (_, i) =>
        ellipsoid(-13 + i * 3.2, -9 + i * 0.7, 2, 1.9, 0.9, 0.5, i % 2 ? m.steel : m.coat)
      ),
    ];
  return [
    drum(-6, -9, 0, 5, 18, m.coat, 6.4),
    ...[-7, 0, 7].map((y) => hoop(-6, y, 0, 5.9, 0.6, m.shell)),
    ellipsoid(-6, 9, 1, 5.4, 1.4, 3, m.lamp),
    strip(0, 5, 14, -7, 2.2, 0.6, m.dim, 0.6),
    strip(0, 6, 14, -6, 0.7, 1.2, m.hot, 0.4),
  ];
}

function slabFlag(skin: THREE.Material) {
  const cloth = new THREE.Mesh(new THREE.PlaneGeometry(9, 5, 12, 4), skin);
  const at = cloth.geometry.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < at.count; i++) {
    const x = at.getX(i) + 4.5;
    at.setXYZ(i, x, at.getY(i) * (1 - x * 0.07) + 6 + Math.sin(x * 0.7) * 0.7, Math.sin(x * 1.1));
  }
  cloth.geometry.computeVertexNormals();
  return cloth;
}

const KINDS: Partial<Record<Surface['event'], (kind: number) => Parts>> = {
  embers: kiln,
  clock: clockwork,
  nursery: shoal,
  beacon: graves,
};
export const VERGES = Object.keys(KINDS) as Surface['event'][];
export const buildVerge = (event: Surface['event']) => (frame: number) => group(KINDS[event]!(frame % VERGE_KINDS));
