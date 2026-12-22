import * as THREE from 'three';
import { box, ellipsoid, podY } from './kit';
import { bandY, cylZ, ringZ } from './bossKit';
import { loft } from './loft';
import { plated, type Plate } from './plating';

/** Parts of a capital ship that fight, break off and fall on their own. */
export const HULL_PARTS = ['core', 'drive', 'battery'] as const;

export interface CapitalPalette {
  /** Main armour. */
  shell: string;
  /** Identity colour on the raised plates. */
  coat: string;
  /** Trim and worn metal. */
  trim: string;
  glow: string;
  hot: string;
  ports?: string;
}

export function capitalMaterials({ shell, coat, trim, glow, hot, ports = glow }: CapitalPalette) {
  const metal = (color: string, metalness: number, roughness: number, plate: Plate) =>
    plated(new THREE.MeshStandardMaterial({ color, metalness, roughness }), plate);
  const light = (color: string, strength: number) =>
    new THREE.MeshStandardMaterial({ color: '#000', emissive: color, emissiveIntensity: strength });
  return {
    shell: metal(shell, 0.55, 0.46, { bay: 5.2, wear: 0.7, ports: 0.07, portColour: ports }),
    deep: metal(shell, 0.4, 0.62, { bay: 3.1, wear: 0.9, ports: 0.13, portColour: ports, depth: 1.5 }),
    coat: metal(coat, 0.3, 0.36, { bay: 7.4, wear: 0.62, depth: 0.8 }),
    trim: metal(trim, 0.85, 0.32, { bay: 3.6, wear: 0.5, depth: 0.7 }),
    dark: new THREE.MeshStandardMaterial({ color: '#0b0c10', metalness: 0.35, roughness: 0.74 }),
    glow: light(glow, 3),
    ember: light(glow, 1.15),
    hot: light(hot, 4.2),
    thrust: light('#74dcff', 2.6),
    flame: light('#e8fbff', 4),
  };
}
export type CapitalMaterials = ReturnType<typeof capitalMaterials>;

/** Twin or triple gun on an armoured ring, aimed along +Y. */
export function battery(
  m: CapitalMaterials,
  x: number,
  y: number,
  z: number,
  r: number,
  { barrels = 2, length = r * 2.6, angle = 0 } = {}
) {
  const gun = new THREE.Group();
  gun.add(
    cylZ(0, 0, 0, r * 1.12, r * 0.5, m.dark),
    ringZ(0, 0, r * 0.25, r * 1.02, r * 0.09, m.trim),
    // A sloped gun house, not a dome: facets catch the key light at play size.
    loft(
      [
        [0, -r * 1.05, r * 0.2, r * 0.5, r * 0.25],
        [0, -r * 0.5, r * 0.3, r * 0.86, r * 0.52],
        [0, r * 0.35, r * 0.32, r * 0.82, r * 0.56],
        [0, r * 0.98, r * 0.24, r * 0.56, r * 0.32],
      ],
      m.coat,
      { power: 5, steps: 12 }
    ),
    box(0, -r * 0.42, r * 0.84, r * 0.62, r * 0.4, r * 0.14, m.trim),
    box(-r * 0.5, r * 0.3, r * 0.82, r * 0.2, r * 0.2, r * 0.14, m.glow)
  );
  for (let i = 0; i < barrels; i++) {
    const bx = (i - (barrels - 1) / 2) * r * 0.5;
    const by = r * 0.8;
    gun.add(
      podY(bx, by + length * 0.26, r * 0.46, r * 0.19, length * 0.52, m.dark),
      podY(bx, by + length * 0.66, r * 0.46, r * 0.125, length * 0.68, m.trim),
      podY(bx, by + length * 0.96, r * 0.46, r * 0.18, length * 0.1, m.dark),
      ellipsoid(bx, by + length * 1.02, r * 0.46, r * 0.09, r * 0.05, r * 0.09, m.hot)
    );
  }
  gun.position.set(x, y, z);
  gun.rotation.z = angle;
  return gun;
}

/** Drive bell that opens towards −Y, with a hot throat set back inside it. */
export function drive(m: CapitalMaterials, x: number, y: number, z: number, r: number, length = r * 2.2) {
  const bell = new THREE.Group();
  bell.add(podY(0, length / 2, 0, r * 0.94, length, m.trim));
  for (let i = 0; i < 4; i++)
    bell.add(bandY(0, length * (0.1 + i * 0.22), 0, r * (1.02 - i * 0.02), r * 0.09, i % 2 ? m.dark : m.trim));
  bell.add(
    bandY(0, 0, 0, r * 0.9, r * 0.15, m.dark),
    ellipsoid(0, -r * 0.06, 0, r * 0.74, r * 0.34, r * 0.74, m.ember),
    ellipsoid(0, -r * 0.2, 0, r * 0.4, r * 0.32, r * 0.4, m.hot)
  );
  bell.position.set(x, y, z);
  return bell;
}

/** A ducted turbine seen from above. It marks the wing that moves the ship. */
export function turbine(m: CapitalMaterials, x: number, y: number, z: number, r: number) {
  const duct = new THREE.Group();
  duct.add(
    cylZ(0, 0, 0, r * 1.12, r * 0.7, m.shell, 40),
    ringZ(0, 0, r * 0.38, r * 1.02, r * 0.13, m.trim),
    cylZ(0, 0, r * 0.3, r * 0.9, r * 0.2, m.dark, 40),
    ringZ(0, 0, r * 0.42, r * 0.84, r * 0.05, m.thrust)
  );
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2;
    const fan = box(Math.cos(a) * r * 0.54, Math.sin(a) * r * 0.54, r * 0.44, r * 0.58, r * 0.15, r * 0.1, m.trim);
    fan.rotation.set(0.5, 0, a, 'ZXY');
    duct.add(fan);
  }
  duct.add(
    ellipsoid(0, 0, r * 0.42, r * 0.3, r * 0.3, r * 0.3, m.thrust),
    ellipsoid(0, 0, r * 0.6, r * 0.15, r * 0.15, r * 0.15, m.flame)
  );
  duct.position.set(x, y, z);
  return duct;
}

/** Bare structure behind a wing: girders and burning ducts that show once the wing is gone. */
export function stump(
  m: CapitalMaterials,
  side: number,
  x: number,
  y: number,
  z: number,
  height: number,
  reach: number
) {
  const root = new THREE.Group();
  for (let i = 0; i < 5; i++) {
    const at = (i / 4 - 0.5) * height;
    const length = reach * (0.62 + 0.38 * Math.abs(Math.sin(i * 2.3 + 1)));
    root.add(box(length / 2, at, 0, length, 0.72, 1, i % 2 ? m.trim : m.dark));
    if (i < 4) {
      const brace = box(length * 0.4, at + height / 8, 0.3, length * 0.7, 0.42, 0.5, m.trim);
      brace.rotation.z = i % 2 ? 0.5 : -0.5;
      root.add(brace, ellipsoid(length * 0.86, at + height / 9, -0.2, 1.1, 0.8, 0.8, i % 2 ? m.glow : m.ember));
    }
  }
  root.add(box(reach * 0.16, 0, -0.8, reach * 0.4, height * 0.94, 1.6, m.ember));
  root.position.set(side * x, y, z);
  root.scale.x = side;
  return root;
}

/** Pipes that sag between two points. */
export function conduit(points: readonly (readonly [number, number, number])[], radius: number, m: THREE.Material) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  return new THREE.Mesh(new THREE.TubeGeometry(curve, 26, radius, 8), m);
}

/** Named groups let the baker show one part and the films break the same ship. */
export function hullParts() {
  const ship = new THREE.Group();
  const parts = {} as Record<(typeof HULL_PARTS)[number], THREE.Group>;
  for (const name of HULL_PARTS) {
    parts[name] = new THREE.Group();
    parts[name].name = name;
    ship.add(parts[name]);
  }
  return { ship, ...parts };
}
