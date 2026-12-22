import * as THREE from 'three';
import { box, ellipsoid, slab } from './kit';
import { cylZ, frustumZ, ringZ } from './bossKit';
import { loft, shells } from './loft';
import { conduit } from './capital';
import { arcRings, civilMaterials, garden, girder, solarWing, tank, type CivilMaterials } from './works';

const TURN = Math.PI * 2;

/** Hub, spokes and rim share one axis, so the wheel reads as something that turns. */
function wheel(m: CivilMaterials, radius: number, spans: readonly (readonly [number, number])[]) {
  const parts: THREE.Object3D[] = [];
  for (const [a0, a1] of spans) {
    const rim = arcRings(radius, 3.6, 3.2, a0, a1);
    const n = Math.max(2, Math.round(((a1 - a0) / TURN) * 12));
    const cuts = Array.from({ length: n + 1 }, (_, i) => i / n);
    parts.push(
      loft(rim, m.deep, { power: 3, steps: 96 }),
      ...shells(rim, cuts, [m.shell, m.plain, m.shell], { lift: 0.5, power: 3.2, steps: 14 }),
      // The walkway above the rim, lit along its length.
      loft(arcRings(radius, 0.45, 0.3, a0 + 0.03, a1 - 0.03, 4), m.lamp, { steps: 96, around: 8 }),
      loft(arcRings(radius + 4.3, 0.5, 1.3, a0, a1), m.steel, { steps: 96, around: 10 })
    );
  }
  return parts;
}

function hub(m: CivilMaterials) {
  return [
    cylZ(0, 0, -1, 6.4, 13, m.deep),
    cylZ(0, 0, 0, 7.4, 5, m.shell),
    ringZ(0, 0, 2.6, 7.2, 0.5, m.steel),
    frustumZ(0, 0, 6.4, 5.8, 3.6, 3, m.plain),
    ringZ(0, 0, 8, 3.5, 0.6, m.sign),
    cylZ(0, 0, 8, 2.8, 0.6, m.dark),
    ellipsoid(0, 0, 8.3, 1.1, 1.1, 0.5, m.hot),
  ];
}

function spoke(m: CivilMaterials, angle: number, from: number, to: number, lit = true) {
  const arm = new THREE.Group();
  arm.add(
    loft(
      [
        [from, 0, 0, 1.7, 1.7],
        [(from + to) / 2, 0, 0, 1.15, 1.15],
        [to, 0, 0, 1.8, 1.8],
      ],
      m.steel,
      { steps: 20 }
    )
  );
  if (lit) arm.add(box((from + to) / 2, 0, 1.3, (to - from) * 0.8, 0.5, 0.4, m.lamp));
  arm.rotation.z = angle;
  return arm;
}

/** A habitat wheel with gardens under glass. */
function habitat() {
  const m = civilMaterials({ coat: '#c65f28' });
  const group = new THREE.Group();
  group.add(...wheel(m, 27, [[0, TURN]]), ...hub(m));
  for (let i = 0; i < 6; i++) {
    const a = (i * TURN) / 6 + 0.26;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    group.add(spoke(m, a, 6, 24));
    // Garden domes sit where each spoke meets the rim.
    group.add(cylZ(c * 27, s * 27, 3.4, 3.9, 1.2, i % 3 ? m.plain : m.coat), garden(c * 27, s * 27, 4, 3.7, m));
  }
  for (const side of [0, Math.PI]) {
    const wing = solarWing(m, 33, 17, 9);
    wing.rotation.set(0.5, 0, side);
    wing.position.z = -5;
    group.add(wing);
  }
  group.rotation.set(-0.72, 0.3, -0.36);
  return group;
}

/** The same wheel after something went through it. */
function ruin() {
  const m = civilMaterials({ coat: '#8d4526', lamp: '#ff9a4a' });
  const group = new THREE.Group();
  const spans = [
    [0.35, 1.72],
    [2.5, 3.9],
    [4.75, 5.5],
  ] as const;
  group.add(...hub(m));
  for (const [i, [a0, a1]] of spans.entries()) {
    const piece = new THREE.Group();
    piece.add(...wheel(m, 25, [[a0, a1]]));
    for (const [end, out] of [
      [a0, -1],
      [a1, 1],
    ] as const) {
      const [c, s] = [Math.cos(end), Math.sin(end)];
      // Torn decks: bent stringers, a burning duct and plates that no longer hold.
      for (let k = 0; k < 6; k++) {
        const r = 22.4 + k;
        const bend = 0.06 + 0.05 * ((k * 5) % 3);
        const b = end + out * (bend + 0.05);
        piece.add(
          conduit(
            [
              [c * r, s * r, -1.6 + ((k * 2) % 4)],
              [Math.cos(end + out * bend) * r, Math.sin(end + out * bend) * r, -1 + ((k * 3) % 4)],
              [Math.cos(b) * (r + (k - 2.5) * 0.7), Math.sin(b) * (r + (k - 2.5) * 0.7), 1.6 - (k % 3) * 2],
            ],
            0.26,
            m.steel
          )
        );
      }
      piece.add(ellipsoid(c * 25, s * 25, 0.4, 2, 2, 1.5, m.burn));
    }
    piece.position.set([1.6, -2, 1][i], [1.4, 0.8, -3.4][i], [0, 1.5, -4][i]);
    piece.rotation.set([0, 0.1, -0.24][i], [0.06, 0, 0.3][i], [0, 0, 0.12][i]);
    group.add(piece);
  }
  group.add(spoke(m, 1, 6, 22), spoke(m, 3.1, 6, 23), spoke(m, 5.3, 6, 12, false), spoke(m, 0.05, 6, 15, false));
  const plate = [
    [-2, -1.4],
    [1.6, -2],
    [2.4, 0.8],
    [-0.6, 2.2],
  ] as const;
  for (let i = 0; i < 11; i++) {
    const a = i * 2.4;
    const r = 15 + ((i * 7) % 19);
    const chip = slab(plate, 0.4, 0.12, i % 3 ? m.plain : m.coat);
    chip.position.set(Math.cos(a) * r, Math.sin(a) * r, ((i * 5) % 9) - 3);
    chip.rotation.set(a, a * 1.7, a * 0.6);
    chip.scale.setScalar(0.45 + (i % 3) * 0.22);
    group.add(chip);
  }
  const wing = solarWing(m, 12, 15, 11);
  wing.rotation.set(-0.7, 0.3, 0.2);
  wing.position.set(16, 17, -3);
  group.add(wing);
  group.rotation.set(-0.62, -0.28, 0.5);
  return group;
}

/** A deep-space telescope: a folded gold mirror over a layered sunshade. */
function telescope() {
  const m = civilMaterials({ coat: '#5a3f8f', lamp: '#c79bff', sign: '#c79bff' });
  const foil = new THREE.MeshPhysicalMaterial({ color: '#8a6fc0', metalness: 0.7, roughness: 0.26, clearcoat: 0.8 });
  const group = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const s = 1 - i * 0.07;
    const shade = slab(
      [
        [0, 37 * s],
        [15 * s, 21 * s],
        [18 * s, -14 * s],
        [0, -32 * s],
        [-18 * s, -14 * s],
        [-15 * s, 21 * s],
      ],
      0.25,
      0.1,
      i % 2 ? m.plain : foil,
      -9 + i * 1.7
    );
    group.add(shade);
  }
  const hex = Array.from({ length: 6 }, (_, i) => [Math.cos((i * TURN) / 6), Math.sin((i * TURN) / 6)] as const);
  for (let q = -2; q <= 2; q++)
    for (let r = -2; r <= 2; r++) {
      if (Math.abs(q + r) > 2 || (!q && !r)) continue;
      const x = q * 6.3;
      const y = (r + q / 2) * 7.27;
      const d = Math.hypot(x, y);
      const tile = slab(
        hex.map(([a, b]) => [a * 3.95, b * 3.95]),
        0.7,
        0.18,
        m.gold
      );
      tile.position.set(x, y, 1.6 + d * d * 0.014);
      tile.rotation.set(-y * 0.026, x * 0.026, 0);
      const back = slab(
        hex.map(([a, b]) => [a * 4.12, b * 4.12]),
        0.5,
        0.1,
        m.dark
      );
      back.position.set(x, y, 0.9 + d * d * 0.014);
      group.add(back, tile);
    }
  group.add(cylZ(0, 0, 2.6, 2.7, 3.6, m.steel), ringZ(0, 0, 4.5, 2.4, 0.4, m.sign), cylZ(0, 0, 4.4, 1.9, 0.6, m.dark));
  for (const a of [0.52, 2.62, 4.71])
    group.add(
      girder([Math.cos(a) * 15, Math.sin(a) * 15, 3], [Math.cos(a) * 1.4, Math.sin(a) * 1.4, 25], 0.9, m.steel, m.dark)
    );
  group.add(
    cylZ(0, 0, 25, 2.8, 1.6, m.shell),
    ringZ(0, 0, 25.9, 2.2, 0.35, m.lamp),
    box(0, -25, -4, 11, 9, 5, m.shell)
  );
  group.add(tank(-7.5, -25, -3, 2.4, m, m.coat), tank(7.5, -25, -3, 2.4, m, m.coat));
  const wing = solarWing(m, 6, 11, 8);
  wing.position.set(4, -27, -5);
  const other = wing.clone();
  other.rotation.z = Math.PI;
  other.position.x = -4;
  group.add(wing, other);
  group.rotation.set(-0.5, 0.52, 0.26);
  return group;
}

export function buildOrbital(variant: number) {
  return [habitat, ruin, telescope][variant]();
}
