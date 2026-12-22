import * as THREE from 'three';
import { box, slab } from '../kit';
import { strip, type Pt } from '../lightCraftParts';

/**
 * A gate spans the road on a surface drive. One unit is ten game units, +X runs along the road, +Y is up and
 * the road crosses at zero. `far` stands behind the road, `near` passes in front of the crawler.
 */
export const GATE_FRAME = { width: 96, height: 88, below: 30 };
export interface GateModel {
  far: () => THREE.Object3D;
  near: () => THREE.Object3D;
}

/** Bake at the frame's centre with the road at its own height. */
export function stand(parts: THREE.Object3D[]) {
  const root = new THREE.Group();
  root.add(...parts);
  root.position.y = GATE_FRAME.below - GATE_FRAME.height / 2;
  const frame = new THREE.Group();
  frame.add(root);
  return frame;
}

/** The same model with everything dark except its own light. Drawn additively, it keeps lamps lit at night. */
export function lightsOnly(model: THREE.Object3D) {
  const black = new THREE.MeshStandardMaterial({ color: '#000', roughness: 1, metalness: 0, envMapIntensity: 0 });
  model.traverse((part) => {
    if (!(part instanceof THREE.Mesh)) return;
    const { emissiveIntensity, emissive } = part.material as THREE.MeshStandardMaterial;
    if (!emissive || emissive.getHex() === 0 || emissiveIntensity < 0.5) part.material = black;
  });
  return model;
}

/** A square tower that narrows as it climbs, with a face turned a little towards the road. */
export function tower(x: number, y: number, z: number, wide: number, top: number, tall: number, skin: THREE.Material) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(top * Math.SQRT1_2, wide * Math.SQRT1_2, tall, 4, 1), skin);
  mesh.geometry.rotateY(Math.PI / 4);
  mesh.geometry.computeVertexNormals();
  mesh.position.set(x, y + tall / 2, z);
  return mesh;
}

/** Drum standing upright. */
export function drum(x: number, y: number, z: number, r: number, tall: number, skin: THREE.Material, top = r) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(top, r, tall, 40), skin);
  mesh.position.set(x, y + tall / 2, z);
  return mesh;
}

/** Ring lying flat around an upright drum. */
export function hoop(x: number, y: number, z: number, r: number, tube: number, skin: THREE.Material) {
  const mesh = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 8, 44), skin);
  mesh.rotation.x = Math.PI / 2;
  mesh.position.set(x, y, z);
  return mesh;
}

/** Lattice girder between two heights on the same line. */
export function truss(
  x0: number,
  x1: number,
  low: (x: number) => number,
  high: (x: number) => number,
  z: number,
  bays: number,
  chord: THREE.Material,
  brace: THREE.Material
) {
  const parts: THREE.Object3D[] = [];
  const at = (i: number) => x0 + ((x1 - x0) * i) / bays;
  for (let i = 0; i < bays; i++) {
    const a = at(i),
      b = at(i + 1);
    parts.push(
      strip(a, low(a), b, low(b), 1.1, z, chord, 1.6),
      strip(a, high(a), b, high(b), 1.1, z, chord, 1.6),
      strip(a, low(a), a, high(a), 0.6, z, brace, 0.8),
      i % 2 ? strip(a, low(a), b, high(b), 0.5, z, brace, 0.7) : strip(a, high(a), b, low(b), 0.5, z, brace, 0.7),
      box(a, low(a), z + 0.8, 1.6, 1.6, 0.7, brace),
      box(a, high(a), z + 0.8, 1.6, 1.6, 0.7, brace)
    );
  }
  return parts;
}

/** Round-headed opening with fire, daylight or stars inside. */
export function lancet(
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  frame: THREE.Material,
  fill: THREE.Material
) {
  const outline = (half: number, foot: number, head: number): Pt[] => {
    const points: Pt[] = [
      [x - half, foot],
      [x + half, foot],
    ];
    for (let i = 0; i <= 10; i++) {
      const a = (Math.PI * i) / 10;
      points.push([x + Math.cos(a) * half, head - half + Math.sin(a) * half]);
    }
    return points;
  };
  return [
    slab(outline(w / 2 + 0.5, y - 0.5, y + h + 0.5), 0.7, 0.12, frame, z),
    slab(outline(w / 2, y, y + h), 0.2, 0.02, fill, z + 0.8),
  ];
}
