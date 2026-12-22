import * as THREE from 'three';

/**
 * Shared parts for the light craft (player, helper and the small hostiles). Same conventions as
 * kit.ts: logical sprite pixels, +X right, +Y nose, +Z toward the camera.
 */

export type Pt = readonly [number, number];
export type Side = 1 | -1;
export const SIDES: readonly Side[] = [1, -1];

/** Mirrors a right-side point list onto `side`. */
export function onSide(points: readonly Pt[], side: Side): Pt[] {
  return points.map(([x, y]) => [side * x, y] as const);
}

/** A flat bar from (x1, y1) to (x2, y2): light strips, seams and edge trims. */
export function strip(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  width: number,
  z: number,
  material: THREE.Material,
  depth = 0.25
): THREE.Mesh {
  const length = Math.hypot(x2 - x1, y2 - y1);
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, length, depth), material);
  mesh.position.set((x1 + x2) / 2, (y1 + y2) / 2, z);
  mesh.rotation.z = Math.atan2(x1 - x2, y2 - y1);
  return mesh;
}

/** Regular polygon outline, first vertex at `rotation` radians from +X. */
export function polygon(cx: number, cy: number, radius: number, sides: number, rotation = 0): Pt[] {
  return Array.from({ length: sides }, (_, i) => {
    const angle = rotation + (i / sides) * Math.PI * 2;
    return [cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius] as const;
  });
}

/** A row of `count` vent slats across a w×h patch centred at (x, y). */
export function vents(x: number, y: number, z: number, w: number, h: number, count: number, material: THREE.Material) {
  const group = new THREE.Group();
  const pitch = h / count;
  for (let i = 0; i < count; i++) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, pitch * 0.5, 0.25), material);
    mesh.position.set(x, y + h / 2 - pitch * (i + 0.5), z);
    group.add(mesh);
  }
  return group;
}

/** Enemies fly toward the player: build nose-up, then turn the hull to point down the screen. */
export function noseDown(hull: THREE.Object3D): THREE.Group {
  const ship = new THREE.Group();
  hull.rotation.z = Math.PI;
  ship.add(hull);
  return ship;
}
