import * as THREE from 'three';
import { box, slab } from './kit';

/**
 * Boss-only building blocks on top of kit.ts. Bosses are authored nose-up (+Y) in logical pixels
 * inside roughly ±42 × ±26 (the 88×56 frame minus its margin), then flipped by `noseDown`.
 */

export type Pt = readonly [number, number];

/** Scales x of an outline by `side` so one authored right-hand outline serves both sides. */
export function sided(side: number, points: readonly Pt[]): Pt[] {
  return points.map(([x, y]) => [x * side, y] as const);
}

/** A cylinder standing along Z (toward the camera), centred at (x, y, z). */
export function cylZ(
  x: number,
  y: number,
  z: number,
  radius: number,
  height: number,
  material: THREE.Material,
  segments = 28
) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, height, segments), material);
  mesh.rotation.x = Math.PI / 2;
  mesh.position.set(x, y, z);
  return mesh;
}

/** A cone/frustum standing along Z; `top` radius faces the camera. */
export function frustumZ(
  x: number,
  y: number,
  z: number,
  top: number,
  bottom: number,
  height: number,
  material: THREE.Material,
  segments = 28
) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(top, bottom, height, segments), material);
  mesh.rotation.x = Math.PI / 2;
  mesh.position.set(x, y, z);
  return mesh;
}

/** A torus lying flat in the XY plane. */
export function ringZ(
  x: number,
  y: number,
  z: number,
  radius: number,
  tube: number,
  material: THREE.Material,
  arc = Math.PI * 2,
  rotation = 0
) {
  const mesh = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 10, 48, arc), material);
  mesh.position.set(x, y, z);
  mesh.rotation.z = rotation;
  return mesh;
}

/** A torus wrapped around the Y axis (a band around a barrel lying nose-to-tail). */
export function bandY(x: number, y: number, z: number, radius: number, tube: number, material: THREE.Material) {
  const mesh = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 8, 24), material);
  mesh.rotation.x = Math.PI / 2;
  mesh.position.set(x, y, z);
  return mesh;
}

function strip(x: number, y: number, z: number, w: number, h: number, material: THREE.Material, rotation = 0) {
  const mesh = box(x, y, z, w, h, 0.35, material);
  mesh.rotation.z = rotation;
  return mesh;
}

/** A rotated strip running from (x0,y0) to (x1,y1). */
export function strand(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  z: number,
  width: number,
  material: THREE.Material
) {
  const length = Math.hypot(x1 - x0, y1 - y0);
  return strip((x0 + x1) / 2, (y0 + y1) / 2, z, width, length, material, Math.atan2(-(x1 - x0), y1 - y0));
}

export { slab };

/** Wraps a nose-up hull so the boss faces down the screen toward the player. */
export function noseDown(hull: THREE.Object3D): THREE.Group {
  const ship = new THREE.Group();
  hull.rotation.z = Math.PI;
  ship.add(hull);
  return ship;
}
