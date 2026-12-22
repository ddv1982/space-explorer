import * as THREE from 'three';
import { bandY, cylZ, frustumZ, ringZ } from '../../bossKit';
import { craftMaterials, type CraftMaterials } from '../../craft';
import { box, ellipsoid, podY } from '../../kit';
import { noseDown } from '../../lightCraftParts';

/** The Foundry builds from scorched iron: riveted skins, open furnaces and pipework left outside the hull. */
export function foundry(paint: string, glow: string, hot = '#fff0cf') {
  return craftMaterials({
    shell: '#b3aba2',
    coat: '#5d6170',
    accent: paint,
    glow,
    hot,
    wear: 0.75,
    metalness: 0.24,
    calm: 0.72,
  });
}

/** Finish a hull that was built nose-up. */
export function launch(...parts: readonly (THREE.Object3D | readonly THREE.Object3D[])[]) {
  const hull = new THREE.Group();
  for (const part of parts) hull.add(...(Array.isArray(part) ? part : [part as THREE.Object3D]));
  return noseDown(hull);
}

/** An open furnace: a bolted collar around a grate with the fire under it. */
export function furnace(m: CraftMaterials, x: number, y: number, z: number, r: number, bars = 3) {
  const pit = new THREE.Group();
  pit.add(
    frustumZ(0, 0, 0, r, r * 1.16, r * 0.7, m.steel),
    cylZ(0, 0, r * 0.36, r * 0.84, 0.08, m.dark),
    cylZ(0, 0, r * 0.4, r * 0.74, 0.1, m.lamp),
    ellipsoid(0, 0, r * 0.38, r * 0.4, r * 0.4, r * 0.24, m.hot),
    ringZ(0, 0, r * 0.4, r * 0.88, r * 0.12, m.edge)
  );
  for (let i = 0; i < bars; i++)
    pit.add(box(0, (i - (bars - 1) / 2) * r * 0.48, r * 0.56, r * 1.62, r * 0.13, r * 0.18, m.dark));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.5;
    pit.add(cylZ(Math.cos(a) * r * 1.02, Math.sin(a) * r * 1.02, r * 0.34, r * 0.11, r * 0.2, m.edge, 6));
  }
  pit.position.set(x, y, z);
  return pit;
}

/** Pipework bent through points. */
export function pipe(
  points: readonly (readonly [x: number, y: number, z: number])[],
  r: number,
  material: THREE.Material
) {
  const path = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  return new THREE.Mesh(new THREE.TubeGeometry(path, points.length * 7, r, 8), material);
}

/** Straight gun or strut wrapped in cooling bands. */
export function banded(
  m: CraftMaterials,
  x: number,
  y: number,
  z: number,
  r: number,
  length: number,
  bands: number,
  skin: THREE.Material = m.steel
) {
  const tube = new THREE.Group();
  tube.add(podY(0, 0, 0, r, length, skin));
  for (let i = 0; i < bands; i++)
    tube.add(bandY(0, length * ((i + 0.5) / bands - 0.5), 0, r, r * 0.2, i % 2 ? m.edge : m.dark));
  tube.position.set(x, y, z);
  return tube;
}

/** Both sides at once. */
export function twin(make: (side: 1 | -1) => THREE.Object3D | THREE.Object3D[]) {
  return [make(1), make(-1)].flat();
}
