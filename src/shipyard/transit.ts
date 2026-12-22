import * as THREE from 'three';
import { MATERIALS, box, mirrored, podY, slab } from './kit';
import { cylZ, ringZ } from './bossKit';

// Traffic on the far side of the combat plane. Portholes and service decks give these hulls scale.
export function buildTransit(variant: number) {
  const root = new THREE.Group();
  const hull = MATERIALS.ceramic(),
    steel = MATERIALS.titanium(),
    dark = MATERIALS.recess();
  const copper = MATERIALS.armour('#b65b2b'),
    amber = MATERIALS.glow('#ffb552'),
    blue = MATERIALS.glow('#89eaff');
  if (variant === 0) {
    // An ark with two rows of pressure vessels and an elevated observation deck.
    root.add(
      slab(
        mirrored([
          [0, 52],
          [6, 42],
          [8, 20],
          [15, -14],
          [12, -42],
          [0, -46],
        ]),
        7,
        0.8,
        steel,
        -4
      )
    );
    for (const sign of [-1, 1]) {
      root.add(podY(sign * 12, -10, 0, 4.2, 68, dark), podY(sign * 12, -44, 0, 3.8, 3, blue));
      for (let j = 0; j < 8; j++) {
        const y = 20 - j * 8;
        root.add(
          podY(sign * 12, y, 0, 4.4, 6.8, j === 1 || j === 6 ? copper : hull),
          box(sign * 8, y, 3, 5, 3, 4, steel),
          box(sign * 13, y, 4.5, 0.8, 4, 0.7, amber)
        );
      }
      for (let i = 0; i < 5; i++) {
        const fin = box(sign * (17 + i * 1.6), -27 + i * 1.7, -1, 1, 18, 4, steel);
        fin.rotation.x = 0.36;
        root.add(fin);
      }
      root.add(box(sign * 4, 5, 5, 2, 70, 2, dark));
      for (let i = 0; i < 36; i++)
        if (i % 5 !== 0) root.add(box(sign * 4, 38 - i * 1.9, 6.1, 1.3, 0.64, 0.3, i % 4 ? blue : amber));
    }
    for (let i = 0; i < 8; i++) root.add(box(0, 39 - i * 10, 5, 6, 9, 4, i === 4 ? copper : hull));
    root.add(
      box(0, -18, 9, 7, 9, 8, steel),
      box(0, -18, 13, 16, 5, 2, blue),
      box(0, -18, 15, 17, 6, 1, hull),
      box(3, -18, 19, 0.6, 1, 8, steel)
    );
    root.rotation.set(0.33, 0.54, -1.16);
  } else if (variant === 1) {
    // Cargo train with external locks and paired container racks.
    root.add(podY(0, 0, 0, 6, 84, steel), podY(0, 36, 0, 8, 15, hull), podY(0, 40, 0, 8.2, 2, blue));
    for (const sign of [-1, 1]) {
      root.add(
        box(sign * 12, 0, 0, 3, 65, 5, steel),
        podY(sign * 9, -34, 1, 6, 18, dark),
        podY(sign * 9, -43, 1, 4, 2, blue)
      );
      for (let j = 0; j < 6; j++) {
        const y = 26 - j * 9;
        root.add(
          box(sign * 9, y, 1, 12, 8, 11, j % 3 ? copper : hull),
          box(sign * 9, y, 7, 8, 6, 1, steel),
          box(sign * 14, y, 7, 0.9, 4, 1, amber)
        );
      }
    }
    root.rotation.set(-0.49, 0.36, -1.24);
  } else if (variant === 2) {
    // Elevator terminal. The paired cables recede towards the surface.
    root.add(cylZ(0, 0, 0, 6, 82, steel));
    for (const sign of [-1, 1]) {
      root.add(
        cylZ(0, 0, sign * 25, 10, 9, hull),
        cylZ(0, 0, sign * 26, 10.4, 1, amber),
        cylZ(0, 0, sign * 38, 4, 11, dark),
        ringZ(0, 0, sign * 16, 22, 1.6, steel)
      );
    }
    for (let j = 0; j < 16; j++) {
      const deck = new THREE.Group();
      deck.rotation.z = (j * Math.PI) / 8;
      deck.add(
        box(23, 0, 0, 6, 8, 22, j % 4 ? hull : copper),
        box(26, 0, 0, 1, 7, 15, dark),
        box(27, 0, 0, 1, 5, 0.8, amber),
        box(21, 0, 0, 2, 4, 32, steel)
      );
      if (j % 4 === 0)
        deck.add(box(14, 0, 0, 16, 3, 4, steel), box(31, 0, 1, 10, 3, 5, steel), box(36, 0, 1, 2, 4, 6, blue));
      root.add(deck);
    }
    root.rotation.set(0.94, 0.24, 0.32);
  } else {
    // A slab of continental shelf or a raft of ice, with exposed strata on the underside.
    const ice = variant === 3;
    const shell = new THREE.IcosahedronGeometry(1, 20);
    const positions = shell.getAttribute('position');
    const colours = [];
    for (let i = 0; i < positions.count; i++) {
      const x = positions.getX(i),
        y = positions.getY(i),
        z = positions.getZ(i);
      const ridge = Math.sin(9 * x + 2 * y) * Math.sin(7 * y + z) + 0.4 * Math.cos(23 * y - 4 * x);
      const grain = Math.cos(33 * x + ridge * 5) * Math.sin(53 * y + 8 * z);
      const radius = 1 + 0.12 * ridge + 0.05 * grain;
      const stratum = z + 0.13 * ridge + 0.06 * grain;
      const heat = Math.exp(-Math.abs(stratum + 0.15) * 12) + Math.exp(-Math.abs(x + 0.15 * ridge + 0.35) * 24);
      const stone = 0.11 + 0.04 * ridge + 0.035 * grain;
      const colour = ice
        ? [stone * 2, stone * 4 + 0.17, stone * 5 + 0.38]
        : [stone + heat * 3, stone * 0.76 + heat * 0.42, stone * 0.68];
      colours.push(...colour);
      positions.setXYZ(i, 39 * x * radius, 28 * y * radius, 19 * Math.tanh(z * 1.6) + ridge * 3 + grain * 1.3);
    }
    shell.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
    shell.computeVertexNormals();
    root.add(
      new THREE.Mesh(
        shell,
        new THREE.MeshStandardMaterial({ vertexColors: true, roughness: ice ? 0.31 : 0.9, flatShading: true })
      )
    );
    root.rotation.set(0.65, -0.23, 0.4);
  }
  return root;
}
