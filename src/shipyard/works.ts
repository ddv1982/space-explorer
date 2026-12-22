import * as THREE from 'three';
import { box, ellipsoid, podY } from './kit';
import { cylZ, ringZ } from './bossKit';
import { loft, shells, type Ring } from './loft';
import { plated } from './plating';

/** Civil engineering: stations, slips and traffic. Lived-in paint over dark structure, with lit windows for scale. */
export function civilMaterials({ coat = '#b4572a', lamp = '#ffbe6a', port = '#ffd79a', sign = '#69e3ff' } = {}) {
  const skin = (color: string, metalness: number, roughness: number, plate: Parameters<typeof plated>[1]) =>
    plated(new THREE.MeshStandardMaterial({ color, metalness, roughness }), { portColour: port, ...plate });
  const light = (color: string, strength: number) =>
    new THREE.MeshStandardMaterial({ color: '#000', emissive: color, emissiveIntensity: strength });
  return {
    /** Pressure hull with windows. */
    shell: skin('#c3cad0', 0.18, 0.46, { bay: 8, wear: 0.3, ports: 0.3, calm: 0.85, depth: 0.6 }),
    plain: skin('#d5dade', 0.14, 0.42, { bay: 9.5, wear: 0.26, calm: 0.95, depth: 0.5 }),
    coat: skin(coat, 0.22, 0.44, { bay: 8.5, wear: 0.42, calm: 0.85, depth: 0.6 }),
    steel: skin('#5a6673', 0.72, 0.42, { bay: 5, wear: 0.5, ports: 0.06, calm: 0.6 }),
    deep: skin('#29323d', 0.5, 0.6, { bay: 2.2, wear: 0.8, depth: 1.4, ports: 0.1 }),
    dark: new THREE.MeshStandardMaterial({ color: '#0d131b', metalness: 0.4, roughness: 0.7 }),
    cell: new THREE.MeshPhysicalMaterial({ color: '#12336f', metalness: 0.55, roughness: 0.2, clearcoat: 1 }),
    gold: new THREE.MeshPhysicalMaterial({
      color: '#ffb63d',
      metalness: 0.62,
      roughness: 0.24,
      clearcoat: 0.8,
      emissive: '#7a3a00',
      emissiveIntensity: 0.5,
    }),
    lamp: light(lamp, 2.8),
    sign: light(sign, 2.8),
    dim: light(lamp, 1),
    hot: light('#fff3d8', 4),
    burn: light('#ff6a26', 2.4),
  };
}
export type CivilMaterials = ReturnType<typeof civilMaterials>;

/** Stations along an arc in the XY plane, for one continuous pressure hull. */
export function arcRings(radius: number, w: number, h: number, a0 = 0, a1 = Math.PI * 2, z = 0): Ring[] {
  const n = Math.max(4, Math.ceil(Math.abs(a1 - a0) * 5));
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = a0 + ((a1 - a0) * i) / n;
    return [Math.cos(a) * radius, Math.sin(a) * radius, z, w, h] as const;
  });
}

/** Four chords and crossed braces between two points in space. */
export function girder(
  a: readonly [number, number, number],
  b: readonly [number, number, number],
  wide: number,
  chord: THREE.Material,
  brace: THREE.Material,
  bays = Math.round(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / (wide * 1.3))
) {
  const group = new THREE.Group();
  const from = new THREE.Vector3(...a);
  const span = new THREE.Vector3(...b).sub(from);
  const length = span.length();
  const pitch = length / bays;
  const thick = wide * 0.13;
  const bar = (p: THREE.Vector3, q: THREE.Vector3, r: number, material: THREE.Material) => {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, p.distanceTo(q), 6), material);
    mesh.position.copy(p).lerp(q, 0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), q.clone().sub(p).normalize());
    group.add(mesh);
  };
  const corner = (k: number, y: number) =>
    new THREE.Vector3(((k & 1) - 0.5) * wide, y, (((k ^ (k >> 1)) & 1 ? 1 : 0) - 0.5) * wide);
  const corners = [0, 1, 3, 2];
  for (const k of corners) bar(corner(k, 0), corner(k, length), thick, chord);
  for (let i = 0; i < bays; i++)
    for (let s = 0; s < 4; s++) {
      const [k, next] = [corners[s], corners[(s + 1) % 4]];
      const flip = (i + s) % 2;
      bar(corner(flip ? next : k, i * pitch), corner(flip ? k : next, (i + 1) * pitch), thick * 0.62, brace);
      bar(corner(k, i * pitch), corner(next, i * pitch), thick * 0.62, brace);
    }
  group.position.copy(from);
  group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), span.normalize());
  return group;
}

/** A solar wing of framed blankets on a mast that runs along +X from the origin. */
export function solarWing(m: CivilMaterials, reach: number, length: number, width: number, blankets = 2) {
  const wing = new THREE.Group();
  wing.add(girder([0, 0, 0], [reach + width, 0, 0], 1.3, m.steel, m.dark));
  for (const side of [1, -1])
    for (let b = 0; b < blankets; b++) {
      const w = width / blankets;
      const x = reach + w * (b + 0.5);
      wing.add(box(x, side * (length / 2 + 1.4), 0, w - 0.7, length, 0.5, m.steel));
      const rows = Math.round(length / 2.4);
      for (let i = 0; i < rows; i++)
        for (const c of [-0.25, 0.25])
          wing.add(
            box(
              x + c * (w - 1.4),
              side * (1.4 + ((i + 0.5) * length) / rows),
              0.35,
              (w - 1.7) / 2,
              length / rows - 0.34,
              0.24,
              m.cell
            )
          );
    }
  return wing;
}

/** Pressure tank with banded ends. */
export function tank(x: number, y: number, z: number, r: number, m: CivilMaterials, skin: THREE.Material) {
  const group = new THREE.Group();
  group.add(
    ellipsoid(0, 0, 0, r, r, r, skin),
    ringZ(0, 0, 0, r * 1.02, r * 0.07, m.steel),
    cylZ(0, 0, r * 0.94, r * 0.34, r * 0.26, m.steel),
    cylZ(0, 0, r * 1.1, r * 0.16, r * 0.1, m.lamp)
  );
  group.position.set(x, y, z);
  return group;
}

/** Living green under a ribbed glass dome. */
export function garden(x: number, y: number, z: number, r: number, m: CivilMaterials) {
  const dome = new THREE.Group();
  const leaf = (color: string, glow: number) =>
    new THREE.MeshStandardMaterial({ color, roughness: 0.9, emissive: color, emissiveIntensity: glow });
  dome.add(cylZ(0, 0, 0, r * 1.18, r * 0.36, m.steel), cylZ(0, 0, r * 0.2, r, r * 0.1, leaf('#1c6b3a', 0.35)));
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4;
    const d = r * 0.8 * Math.sqrt((i + 0.4) / 9);
    const s = r * (0.2 + 0.09 * (i % 3));
    dome.add(
      ellipsoid(Math.cos(a) * d, Math.sin(a) * d, r * 0.34, s, s, s * 1.2, leaf(i % 2 ? '#4fc46a' : '#2c9a63', 0.4))
    );
  }
  dome.add(ellipsoid(r * 0.2, -r * 0.1, r * 0.42, r * 0.16, r * 0.16, r * 0.16, m.lamp));
  for (let i = 0; i < 3; i++) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(r, r * 0.05, 6, 28, Math.PI), m.plain);
    rib.rotation.set(Math.PI / 2, 0, 0);
    const turn = new THREE.Group();
    turn.add(rib);
    turn.rotation.z = (i * Math.PI) / 3;
    dome.add(turn);
  }
  dome.position.set(x, y, z);
  return dome;
}

/** Ship engine opening towards −Y. */
export function thruster(x: number, y: number, z: number, r: number, m: CivilMaterials) {
  return [
    podY(x, y, z, r, r * 1.7, m.dark),
    podY(x, y + r * 0.9, z, r * 1.14, r * 0.5, m.steel),
    podY(x, y - r * 0.8, z, r * 0.78, r * 0.2, m.sign),
    ellipsoid(x, y - r * 0.9, z, r * 0.46, r * 0.2, r * 0.46, m.hot),
  ];
}

/** Long hull with plate courses over a dark core. */
export function hullOf(rings: readonly Ring[], cuts: readonly number[], m: CivilMaterials, skins: THREE.Material[]) {
  return [loft(rings, m.deep, { power: 3.4, steps: 48 }), ...shells(rings, cuts, skins, { lift: 0.45, power: 3.6 })];
}
