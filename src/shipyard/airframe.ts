import * as THREE from 'three';
import { MATERIALS, box, slab } from './kit';
import { onSide, strip, SIDES, vents, type Pt } from './lightCraftParts';

/** Loft an elliptical hull through cross sections along the flight axis. Offset the seam to
 * make a pair of facets catch the key light on opposite sides of the dorsal ridge. */
export function fairing(rows: [y: number, halfWidth: number, z: number, rise: number][], material: THREE.Material) {
  const vertices: number[] = [];
  const faces: number[] = [];
  const segments = 10;
  rows.forEach(([y, width, z, rise], row) => {
    for (let i = 0; i < segments; i++) {
      const angle = (i * Math.PI * 2) / segments;
      vertices.push(width * Math.sin(angle), y, z + rise * Math.cos(angle));
      if (row > 0) {
        const a = row * segments + i,
          b = row * segments + ((i + 1) % segments);
        faces.push(a, b, a - segments, b, b - segments, a - segments);
      }
    }
  });
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  shape.setIndex(faces);
  const panels = shape.toNonIndexed();
  panels.computeVertexNormals();
  return new THREE.Mesh(panels, material);
}

/** Swept split wings. The trailing feather has its own pitch, exposed spar and illuminated root. */
export function addVanes(
  hull: THREE.Group,
  span: number,
  root: number,
  tip: number,
  chord: number,
  z: number,
  colour: string
) {
  const paint = MATERIALS.armour(colour),
    rim = MATERIALS.edge(),
    light = MATERIALS.glow(colour),
    metal = MATERIALS.titanium();
  for (const side of SIDES) {
    const blade = new THREE.Group();
    const panel = (points: Pt[], depth: number, m: THREE.Material) => slab(onSide(points, side), depth, 0.12, m);
    const mid = (root + tip) * 0.5;
    blade.add(
      panel(
        [
          [0, root],
          [span * 0.68, mid + 1],
          [span, tip],
          [span * 0.94, tip - chord * 0.8],
          [span * 0.57, mid - chord],
          [0, root - chord],
        ],
        0.68,
        metal
      )
    );
    const leading = panel(
      [
        [0, root],
        [span * 0.66, mid + 0.6],
        [span * 0.95, tip],
        [span * 0.62, mid - chord * 0.43],
        [0, root - chord * 0.67],
      ],
      0.52,
      paint
    );
    leading.position.z = 0.76;
    blade.add(leading);
    blade.add(strip(0, root, side * span * 0.65, mid + 0.6, 0.46, 1.42, rim));
    blade.add(strip(side * span * 0.64, mid + 0.55, side * span * 0.94, tip, 0.54, 1.46, light));
    const fin = panel(
      [
        [span * 0.35, root - chord * 0.63],
        [span * 0.89, tip - chord * 0.75],
        [span * 0.78, tip - chord * 1.35],
        [span * 0.42, mid - chord],
      ],
      0.44,
      paint
    );
    fin.rotation.x = -0.14;
    blade.add(fin);
    // Sink the spar through the hull and lift only the outer blade into the key light.
    blade.position.z = z - Math.min(2.4, span * 0.17);
    blade.rotation.y = -side * 0.23;
    hull.add(blade);
  }
}

/** Armoured dorsal radiator pods for the large hulls. */
export function addRadiators(
  hull: THREE.Group,
  x: number,
  y: number,
  width: number,
  length: number,
  z: number,
  colour: string
) {
  for (const side of SIDES) {
    const pod = new THREE.Group();
    pod.add(
      fairing(
        [
          [length * 0.58, 0.1, 0, 0.2],
          [length * 0.21, width * 0.52, 0, 1.5],
          [-length * 0.34, width * 0.48, 0, 1.3],
          [-length * 0.5, width * 0.18, 0, 0.6],
        ],
        MATERIALS.armour(colour)
      )
    );
    pod.add(box(0, -length * 0.08, 1.55, width * 0.54, length * 0.5, 0.25, MATERIALS.recess()));
    pod.add(vents(0, -length * 0.08, 1.75, width * 0.46, length * 0.45, 5, MATERIALS.glow(colour, 2)));
    pod.add(strip(0, length * 0.49, side * width * 0.39, length * 0.17, 0.6, 1.21, MATERIALS.edge()));
    pod.position.set(x * side, y, z);
    pod.rotation.z = side * 0.16;
    hull.add(pod);
  }
}
