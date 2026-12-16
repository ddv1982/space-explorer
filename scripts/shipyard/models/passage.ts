import * as THREE from 'three';
import type { ShipHullId } from '../../../src/config/shipHulls';
import { fleetModels } from './fleet';
import { buildBastionShip, buildKestrelShip, buildPlayerShip } from './playerShip';
import { MATERIALS, box, ellipsoid, podY, slab } from './kit';
import { bandY, ringZ } from './bossKit';

function interceptor() {
  const ship = buildPlayerShip();
  const chrome = MATERIALS.edge(),
    steel = MATERIALS.titanium(),
    glow = MATERIALS.glow('#6eefff');
  for (const side of [-1, 1]) {
    for (const [radius, depth, material] of [
      [2.08, -18, steel],
      [1.75, -18.54, chrome],
      [1.54, -18.9, steel],
      [1.32, -19.2, MATERIALS.recess()],
      [1.1, -19.3, glow],
      [0.62, -19.41, MATERIALS.glow('#defcff', 4)],
    ] as const) {
      ship.add(podY(side * 3.2, depth, 1.5, radius, 0.65, material));
    }
    ship.add(bandY(side * 3.2, -19.45, 1.5, 1.23, 0.09, glow));
    for (let j = 0; j < 5; j++) {
      const z = 3.67 - j * 0.26;
      ship.add(box(side * 5.49, -7.75 - j * 1.27, z, 2.33, 0.68, 0.44, j % 2 ? steel : chrome));
    }
    ship.add(
      box(side * 9.85, -7, 2.52, 1.7, 0.15, 0.15, chrome),
      box(side * 10.15, -7.62, 2.5, 1.2, 0.12, 0.17, chrome)
    );
    const fin = slab(
      [
        [0, 1],
        [0, -8],
        [4, -10],
        [3, -5],
      ],
      0.28,
      0.09,
      chrome
    );
    fin.add(
      box(1.2, -5, 0.34, 1.25, 4, 0.2, MATERIALS.armour('#143355')),
      box(2.4, -7, 0.45, 0.55, 2, 0.28, MATERIALS.armour('#ff6716')),
      box(3.48, -9.6, 0.24, 0.68, 0.48, 0.42, glow)
    );
    fin.position.set(6 * side, -6, 3);
    fin.rotation.y = -side * 1.25;
    ship.add(fin);
  }
  return ship;
}

// Sweep two continuous, ribbed fins from the spine to the hooked tips. Their light-bearing
// veins follow the same curved surface so the ray also holds up in the closing flyby.
function ray() {
  const group = new THREE.Group();
  const skin = new THREE.MeshStandardMaterial({
    vertexColors: true,
    side: THREE.DoubleSide,
    roughness: 0.48,
    metalness: 0.22,
  });
  const pearl = MATERIALS.armour('#23558f'),
    lit = MATERIALS.glow('#64ffea', 1.8);
  group.add(ellipsoid(0, 0, 0, 3.8, 8, 2, pearl));
  for (const side of [-1, 1]) {
    const surface = (u: number, v: number) => {
      const chord = 14 * (1 - u ** 1.8) + 0.22;
      return new THREE.Vector3(
        side * (1.35 + 15.3 * u - 1.6 * v * (1 - u)),
        7.4 - 13 * u ** 2 - v * chord + Math.sin(6 * u) * 1.6,
        1.65 * Math.sin(6 * u + 0.9) - 1.75 * v + 0.13 * Math.cos(88 * u + v * 5) + 0.78 * Math.sin(v * Math.PI)
      );
    };
    const points: number[] = [],
      colours: number[] = [],
      indices: number[] = [];
    for (let i = 0; i <= 140; i++)
      for (let j = 0; j <= 36; j++) {
        const u = i / 140,
          v = j / 36;
        const p = surface(u, v);
        points.push(...p.toArray());
        const vein = Math.max(0, Math.cos(88 * u + 5 * v)) ** 6;
        const edge = Math.exp(-v * 15) + 0.43 * Math.exp((v - 1) * 24);
        const colour = new THREE.Color('#212765')
          .lerp(new THREE.Color('#1486b6'), 0.2 + vein * 0.42 + 0.21 * Math.sin(u * 14 + v * 6))
          .lerp(new THREE.Color('#55fadd'), edge);
        colours.push(...colour.toArray());
        if (i && j) {
          const k = i * 37 + j;
          indices.push(k - 38, k - 37, k, k - 38, k, k - 1);
        }
      }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    group.add(new THREE.Mesh(geo, skin));
    for (let i = 0; i < 32; i++) {
      const u = (i + 1) / 34;
      const p = surface(u, 0.12 + 0.033 * Math.sin(i * 2));
      group.add(ellipsoid(p.x, p.y, p.z + 0.12, 0.14, 0.22, 0.11, lit));
    }
    for (let i = 0; i < 52; i++) {
      const t = i / 51;
      const x = side * (1.45 + 1.12 * Math.sin(t * 5) + t * 2.7),
        y = -4 - 12 * t;
      group.add(ellipsoid(x, y, 0.8, 0.39 - 0.3 * t, 0.48, 0.21, i % 7 ? pearl : lit));
    }
    for (let i = 0; i < 14; i++) {
      const y = 6 - i * 0.85;
      group.add(ellipsoid(side * (1.1 + 1.35 * Math.cos(y * 0.25)), y, 1.58, 0.2, 0.3, 0.2, lit));
    }
  }
  return group;
}

function harbour() {
  const ring = new THREE.Group(),
    silver = MATERIALS.edge(),
    navy = MATERIALS.armour('#36527a'),
    steel = MATERIALS.titanium(),
    light = MATERIALS.glow('#4bceff');
  for (const r of [9.5, 10, 12, 12.6]) ring.add(ringZ(0, 0, 0, r, 0.28, steel));
  for (let i = 0; i < 36; i++) {
    const block = new THREE.Group();
    block.rotation.z = (i * Math.PI) / 18;
    block.add(
      box(0, 11, 0, 1.78, 2.1, 1.4, navy),
      box(0.14, 11, 1, 1.22, 1.7, 0.78, silver),
      box(0, 9.7, 0.56, 1.44, 0.15, 0.4, light),
      box(-0.45, 11.3, 1.4, 0.15, 1, 0.08, steel)
    );
    if (i % 3 === 0) block.add(box(0, 12.6, 0.9, 0.42, 2.3, 0.65, steel), box(0, 13.7, 0.9, 0.28, 0.36, 0.7, light));
    if (i % 9 === 0) block.add(box(0, 10.8, 1.4, 3.8, 3.8, 1, navy), box(0, 10.8, 2.1, 2.7, 0.4, 0.2, light));
    // Service gantries sit above a recessed docking throat, alternating with radiator banks.
    for (const side of [-1, 1]) {
      block.add(box(side * 0.68, 11, 1.42, 0.12, 1.82, 0.26, steel));
      for (let j = 0; j < 4; j++)
        block.add(box(side * 0.42, 10.45 + j * 0.34, 1.47, 0.26, 0.16, 0.17, (i + j) % 5 ? navy : light));
    }
    if (i % 9 === 0) {
      block.add(box(0, 11.8, 2.18, 3, 0.8, 0.42, steel));
      for (let j = -3; j <= 3; j++) block.add(box(j * 0.4, 11.8, 2.46, 0.17, 0.42, 0.18, j % 3 ? light : silver));
      for (const side of [-1, 1]) {
        block.add(
          box(side * 1.6, 10.8, 2.13, 0.34, 3.55, 0.62, steel),
          box(side * 1.6, 9.33, 2.51, 0.21, 0.53, 0.34, light),
          box(side * 1.6, 12.4, 2.36, 0.32, 0.2, 0.35, silver)
        );
      }
      block.add(box(0, 10, 2.24, 2.57, 0.65, 0.22, steel));
      for (let j = -4; j <= 4; j++) block.add(box(j * 0.27, 10, 2.45, 0.12, 0.32, 0.3, j % 2 ? navy : silver));
    }
    ring.add(block);
  }
  return ring;
}

// The rear camera exposes the nozzle petals hidden in the overhead combat view.
const rearModels = {
  falcon: { build: fleetModels.falcon, x: 3.2, y: -19, z: 1.5, radius: 1.6 },
  spectre: { build: fleetModels.spectre, x: 3.2, y: -19, z: 1.5, radius: 1.6 },
  tempest: { build: fleetModels.tempest, x: 3.2, y: -19, z: 1.5, radius: 1.6 },
  leviathan: { build: fleetModels.leviathan, x: 3.2, y: -19, z: 1.5, radius: 1.6 },
  oriole: { build: fleetModels.oriole, x: 3.2, y: -19, z: 1.5, radius: 1.6 },
  eclipse: { build: fleetModels.eclipse, x: 3.2, y: -19, z: 1.5, radius: 1.6 },

  vanguard: { build: interceptor, x: 3.2, y: -19, z: 1.5, radius: 1.6 },
  kestrel: { build: buildKestrelShip, x: 3.05, y: -19.2, z: 1.4, radius: 1.53 },
  bastion: { build: buildBastionShip, x: 5.2, y: -19, z: 1.68, radius: 2.13 },
};

export function rearView(frame: number, hull: ShipHullId) {
  const { build, x, y, z, radius } = rearModels[hull];
  const ship = build();
  const steel = MATERIALS.titanium(),
    chrome = MATERIALS.edge();
  for (const side of [-1, 1]) {
    for (let i = 0; i < 14; i++) {
      const a = (i * Math.PI) / 7;
      const petal = box(
        x * side + radius * Math.cos(a),
        y,
        z + radius * Math.sin(a),
        radius * 0.275,
        radius * 0.625,
        0.26,
        i % 2 ? steel : chrome
      );
      petal.rotation.y = -a;
      ship.add(petal);
    }
  }
  ship.rotation.set(-1.11, (frame - 1) * 0.38, 0);
  return ship;
}

export function buildPassage(i: number) {
  return i < 3 ? rearView(i, 'vanguard') : i === 3 ? ray() : harbour();
}
