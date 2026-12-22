import * as THREE from 'three';
import { box, ellipsoid, podY } from './kit';
import { bandY } from './bossKit';
import { loft, mirrorRings, type Ring } from './loft';
import { plated, type Plate } from './plating';
import type { Pt } from './lightCraftParts';

/**
 * Parts for flyable craft: aerofoil wings, intakes, nozzles, framed cockpits and guns.
 * They hold up at 40 pixels in combat and close to a film camera.
 */

export interface CraftPalette {
  /** Main skin. */
  shell: string;
  /** Second skin: nacelles, wing roots, dorsal spine. */
  coat: string;
  /** Livery flashes. */
  accent: string;
  glow: string;
  hot?: string;
  glass?: string;
  /** 0–1. Clean racing paint to scorched iron. */
  wear?: number;
  metalness?: number;
  /** 0 is industrial plating, 1 a smooth painted skin. */
  calm?: number;
}

export function craftMaterials({
  shell,
  coat,
  accent,
  glow,
  hot = '#f2ffff',
  glass = glow,
  wear = 0.35,
  metalness = 0.12,
  calm = 0.9,
}: CraftPalette) {
  const skin = (color: string, metal: number, roughness: number, plate: Plate) =>
    plated(
      new THREE.MeshPhysicalMaterial({ color, metalness: metal, roughness, clearcoat: 0.35, clearcoatRoughness: 0.3 }),
      { depth: 0.55, wear, calm, ...plate }
    );
  const light = (color: string, strength: number) =>
    new THREE.MeshStandardMaterial({ color: '#000', emissive: color, emissiveIntensity: strength });
  return {
    shell: skin(shell, metalness, 0.4, { bay: 6.4 }),
    coat: skin(coat, metalness + 0.15, 0.36, { bay: 5.4 }),
    accent: skin(accent, metalness, 0.38, { bay: 7 }),
    steel: plated(new THREE.MeshStandardMaterial({ color: '#69737f', metalness: 0.85, roughness: 0.34 }), {
      bay: 2.2,
      wear: wear * 0.8,
      depth: 0.7,
    }),
    dark: new THREE.MeshStandardMaterial({ color: '#0c1119', metalness: 0.4, roughness: 0.66 }),
    edge: new THREE.MeshStandardMaterial({ color: '#d3dae0', metalness: 0.55, roughness: 0.26 }),
    glass: new THREE.MeshPhysicalMaterial({
      color: '#07111a',
      metalness: 0.2,
      roughness: 0.05,
      clearcoat: 1,
      clearcoatRoughness: 0.03,
      envMapIntensity: 2.4,
      emissive: glass,
      emissiveIntensity: 0.14,
    }),
    lamp: light(glow, 2.8),
    dim: light(glow, 1),
    hot: light(hot, 3.6),
  };
}
export type CraftMaterials = ReturnType<typeof craftMaterials>;

/** Wing station: span, leading edge, trailing edge, height, thickness. */
export type Chord = readonly [x: number, lead: number, trail: number, z: number, thick: number];

function chordAt(chords: readonly Chord[], u: number): Chord {
  const at = Math.min(chords.length - 1.0001, Math.max(0, u * (chords.length - 1)));
  const i = Math.floor(at);
  return chords[i].map((v, k) => v + (chords[i + 1][k] - v) * (at - i)) as unknown as Chord;
}

/** Thickness along the chord: round nose, sharp tail. */
const camber = (c: number) => 2.9 * Math.sqrt(c) - 1.26 * c - 3.45 * c * c + 1.81 * c * c * c;

interface FoilOptions {
  side?: number;
  /** Part of the span and chord to cover, 0–1. */
  span?: readonly [number, number];
  chord?: readonly [number, number];
  /** Raise the skin above the wing. The rim folds down to meet it. */
  lift?: number;
  steps?: number;
}

/** A wing with a real section. With `lift` it becomes a panel laid over that same wing. */
export function aerofoil(chords: readonly Chord[], material: THREE.Material, options: FoilOptions = {}) {
  const { side = 1, span = [0, 1], chord = [0, 1], lift = 0, steps = (chords.length - 1) * 6 } = options;
  const across = 14;
  const position: number[] = [];
  const index: number[] = [];
  const skin = (top: 1 | -1) => {
    const start = position.length / 3;
    const rim = lift ? 1 : 0;
    for (let i = -rim; i <= steps + rim; i++)
      for (let j = -rim; j <= across + rim; j++) {
        const outer = i < 0 || j < 0 || i > steps || j > across;
        const u = span[0] + (span[1] - span[0]) * Math.min(1, Math.max(0, i / steps));
        const v = Math.min(1, Math.max(0, j / across));
        // Crowd the points into the curved leading edge.
        const c = lift ? chord[0] + (chord[1] - chord[0]) * v : v * v;
        const [x, lead, trail, z, thick] = chordAt(chords, u);
        position.push(
          side * x,
          lead + (trail - lead) * c,
          z + top * Math.max(0, camber(c)) * thick * 0.5 + (outer ? -0.12 : lift)
        );
      }
    const row = across + 1 + 2 * rim;
    for (let i = 0; i < steps + 2 * rim; i++)
      for (let j = 0; j < row - 1; j++) {
        const k = start + i * row + j;
        const quad = [k, k + row, k + 1, k + 1, k + row, k + row + 1];
        index.push(...(side * top > 0 ? quad.reverse() : quad));
      }
  };
  skin(1);
  if (!lift) {
    skin(-1);
    // Close the tip so a clipped wing shows its thickness.
    const row = across + 1;
    const top = steps * row,
      low = (steps + 1) * row + steps * row;
    for (let j = 0; j < across; j++) {
      const quad = [top + j, low + j, top + j + 1, top + j + 1, low + j, low + j + 1];
      index.push(...(side > 0 ? quad.reverse() : quad));
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return new THREE.Mesh(geometry, material);
}

/** Engine bell opening towards −Y: cooling bands, overlapping petals and a throat set back inside. */
export function nozzle(m: CraftMaterials, x: number, y: number, z: number, r: number, length = r * 3) {
  const bell = new THREE.Group();
  bell.add(podY(0, length * 0.62, 0, r, length * 0.8, m.steel));
  for (let i = 0; i < 3; i++)
    bell.add(bandY(0, length * (0.3 + 0.2 * i), 0, r * 1.02, r * 0.09, i === 1 ? m.lamp : m.edge));
  const petals = 14;
  for (let i = 0; i < petals; i++) {
    const a = (i / petals) * Math.PI * 2;
    const petal = box(0, 0, 0, r * 0.4, length * 0.42, r * 0.12, i % 2 ? m.steel : m.dark);
    const arm = new THREE.Group();
    petal.position.set(0, length * 0.08, r * 0.96);
    petal.rotation.x = 0.16;
    arm.add(petal);
    arm.rotation.y = a;
    bell.add(arm);
  }
  bell.add(
    podY(0, length * 0.1, 0, r * 0.8, length * 0.1, m.dim),
    ellipsoid(0, 0, 0, r * 0.62, r * 0.3, r * 0.62, m.hot)
  );
  // From above, the bell hides its own fire. Films draw a real plume instead.
  const flame = new THREE.Group();
  flame.name = 'flame';
  flame.add(
    ellipsoid(0, -r * 0.5, 0, r * 0.72, r * 1.7, r * 0.7, m.lamp),
    ellipsoid(0, -r * 0.35, r * 0.4, r * 0.38, r * 1.05, r * 0.4, m.hot)
  );
  bell.add(flame);
  bell.position.set(x, y, z);
  return bell;
}

/** Ram intake: a raked lip around a dark mouth with guide vanes. */
export function intake(m: CraftMaterials, x: number, y: number, z: number, w: number, h: number, depth = 3.4) {
  const mouth = new THREE.Group();
  const lip = loft(
    [
      [0, -depth, 0, w * 0.96, h * 0.96],
      [0, -depth * 0.4, 0, w * 1.04, h * 1.04],
      [0, 0, 0, w, h],
    ],
    m.steel,
    { power: 4, steps: 8 }
  );
  const hole = loft(
    [
      [0, -0.4, 0.02, w * 0.84, h * 0.8],
      [0, 0.06, 0.02, w * 0.86, h * 0.82],
    ],
    m.dark,
    { power: 4, steps: 2 }
  );
  mouth.add(lip, hole);
  for (let i = -1; i <= 1; i++) mouth.add(box(i * w * 0.42, 0.06, 0, w * 0.07, 0.24, h * 1.5, m.edge));
  mouth.position.set(x, y, z);
  return mouth;
}

/** Bubble canopy with hoops, a spine and a lit panel behind the glass. */
export function cockpit(m: CraftMaterials, y: number, z: number, w: number, length: number, h: number) {
  const cabin = new THREE.Group();
  const frame: Ring[] = [
    [0, -length * 1.05, -h * 0.12, w * 0.35, h * 0.3],
    [0, -length * 0.55, -h * 0.05, w * 1.1, h * 0.55],
    [0, length * 0.25, -h * 0.05, w * 1.16, h * 0.5],
    [0, length * 1.12, -h * 0.2, w * 0.3, h * 0.24],
  ];
  const bubble: Ring[] = [
    [0, -length * 0.94, 0, w * 0.2, h * 0.24],
    [0, -length * 0.45, h * 0.08, w * 0.9, h * 0.9],
    [0, length * 0.2, h * 0.06, w * 0.94, h * 0.94],
    [0, length * 0.72, 0, w * 0.55, h * 0.56],
    [0, length, -h * 0.06, w * 0.06, h * 0.12],
  ];
  cabin.add(loft(frame, m.dark, { power: 2.4 }), loft(bubble, m.glass, { power: 2.1, steps: 40, around: 36 }));
  for (const at of [-0.46, 0.18, 0.62]) {
    const u = (at + 0.94) / 1.94;
    const span = w * (at === -0.46 ? 0.93 : at === 0.18 ? 0.98 : 0.68);
    const rise = h * (at === -0.46 ? 0.95 : at === 0.18 ? 0.99 : 0.67);
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(1, 0.055, 6, 28, Math.PI), u > 0.5 ? m.edge : m.steel);
    hoop.scale.set(span, rise, w * 0.9);
    hoop.rotation.x = Math.PI / 2;
    hoop.position.set(0, length * at, h * 0.06);
    cabin.add(hoop);
  }
  cabin.position.set(0, y, z);
  return cabin;
}

/** Long gun in a shrouded barrel, firing towards +Y. */
export function gun(m: CraftMaterials, x: number, y: number, z: number, length: number, r = 0.42) {
  const barrel = new THREE.Group();
  barrel.add(
    podY(0, -length * 0.28, 0, r * 1.5, length * 0.44, m.steel),
    podY(0, length * 0.16, 0, r * 0.8, length * 0.6, m.dark),
    podY(0, length * 0.46, 0, r * 1.15, length * 0.12, m.edge),
    ellipsoid(0, length * 0.53, 0, r * 0.6, r * 0.35, r * 0.6, m.hot),
    bandY(0, -length * 0.08, 0, r * 1.55, r * 0.22, m.edge)
  );
  barrel.position.set(x, y, z);
  return barrel;
}

/** A canted fin standing on the hull. Points are along the hull and up. */
export function fin(
  m: THREE.Material,
  side: number,
  x: number,
  z: number,
  outline: readonly (readonly [y: number, up: number])[],
  cant = 0.45,
  thick = 0.36
) {
  const shape = new THREE.Shape(outline.map(([y, up]) => new THREE.Vector2(up, y)));
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: thick,
    bevelThickness: thick * 0.45,
    bevelSize: thick * 0.45,
    bevelSegments: 2,
  });
  geometry.translate(0, 0, -thick / 2);
  const blade = new THREE.Mesh(geometry, m);
  // Up the fin is +X in the shape: stand it upright, then lean it outward.
  const root = new THREE.Group();
  blade.rotation.y = -Math.PI / 2;
  root.add(blade);
  root.rotation.y = side * cant;
  root.position.set(side * x, 0, z);
  return root;
}

/** The same hull stations on both sides. */
export function pair(rings: readonly Ring[], material: THREE.Material, options?: Parameters<typeof loft>[2]) {
  return [1, -1].map((side) => loft(mirrorRings(rings, side), material, options));
}

/** An armour block: an outline with its top face drawn in, so every flank is one flat facet. */
export function facet(
  outline: readonly Pt[],
  z: number,
  height: number,
  inset: number,
  material: THREE.Material,
  shift = 0
) {
  const n = outline.length;
  const cx = outline.reduce((sum, p) => sum + p[0], 0) / n;
  const cy = outline.reduce((sum, p) => sum + p[1], 0) / n + shift;
  const top = outline.map(([x, y]) => [cx + (x - cx) * (1 - inset), cy + (y - cy) * (1 - inset)] as const);
  const position: number[] = [];
  const area = outline.reduce((sum, [x, y], i) => {
    const [u, v] = outline[(i + 1) % n];
    return sum + x * v - u * y;
  }, 0);
  const face = (a: readonly number[], b: readonly number[], c: readonly number[]) =>
    position.push(...a, ...(area > 0 ? b : c), ...(area > 0 ? c : b));
  const at = ([x, y]: Pt, up: number) => [x, y, z + up] as const;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    face(at(outline[i], 0), at(outline[j], 0), at(top[j], height));
    face(at(outline[i], 0), at(top[j], height), at(top[i], height));
  }
  // The triangulator always winds towards the camera, whichever way the outline runs.
  for (const triangle of THREE.ShapeUtils.triangulateShape(
    top.map((p) => new THREE.Vector2(...p)),
    []
  ))
    for (const corner of triangle) position.push(...at(top[corner], height));
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.computeVertexNormals();
  return new THREE.Mesh(geometry, material);
}
