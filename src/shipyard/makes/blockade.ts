import * as THREE from 'three';
import { cylZ, ringZ } from '../bossKit';
import { craftMaterials, gun, type CraftMaterials } from '../craft';
import { box, ellipsoid, mirrored, podY } from '../kit';
import { noseDown, onSide, polygon, strip, type Pt } from '../lightCraftParts';

/** The Blockade is one navy yard's work: faceted armour, one steel, one visor, parts that repeat. */
function blockade(paint: string, glow: string, hot = '#ffffff') {
  return craftMaterials({
    shell: '#a9b6c6',
    coat: '#2b3a55',
    accent: paint,
    glow,
    hot,
    wear: 0.22,
    metalness: 0.42,
    calm: 0.85,
  });
}

/** An armour block: an outline with its top face drawn in, so every flank is one flat facet. */
function facet(outline: readonly Pt[], z: number, height: number, inset: number, material: THREE.Material, shift = 0) {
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

/** Slot thruster: a flat armoured box with a bar of light. */
function thruster(m: CraftMaterials, x: number, y: number, z: number, w: number) {
  return [
    box(x, y + 1.1, z, w + 0.9, 2.4, 1.9, m.coat),
    box(x, y - 0.2, z, w + 0.4, 0.5, 1.4, m.steel),
    box(x, y - 0.9, z, w, 1.3, 1, m.lamp),
    box(x, y - 0.8, z + 0.4, w * 0.6, 0.9, 0.6, m.hot),
  ];
}

/** The one visor every Blockade hull wears. */
function visor(m: CraftMaterials, y: number, z: number, w: number) {
  return [
    box(0, y, z, w + 1, 1.5, 0.7, m.dark),
    box(0, y, z + 0.3, w, 0.55, 0.4, m.lamp),
    box(0, y, z + 0.42, w * 0.3, 0.55, 0.4, m.hot),
  ];
}

function launch(...parts: readonly (THREE.Object3D | readonly THREE.Object3D[])[]) {
  const hull = new THREE.Group();
  for (const part of parts) hull.add(...(Array.isArray(part) ? part : [part as THREE.Object3D]));
  return noseDown(hull);
}
const twin = (make: (side: 1 | -1) => (THREE.Object3D | THREE.Object3D[])[]) => [...make(1), ...make(-1)].flat();

/** Fighter: a stealth dart folded from eight plates. */
function buildFighter() {
  const m = blockade('#d43a22', '#ff5a2a');
  return launch(
    facet(
      mirrored([
        [0, 16],
        [15.4, -9],
        [9.4, -7],
        [5.6, -12.4],
        [0, -8.6],
      ]),
      0.6,
      1.5,
      0.12,
      m.coat
    ),
    twin((side) => [
      facet(
        onSide(
          [
            [1.4, 8.6],
            [13, -7.6],
            [8.8, -5.9],
            [2.4, -5.6],
          ],
          side
        ),
        2,
        0.9,
        0.16,
        m.accent
      ),
      facet(
        onSide(
          [
            [0.3, 14],
            [4.8, 3.8],
            [3.6, -9],
            [0.3, -7],
          ],
          side
        ),
        2,
        2.6,
        0.42,
        m.shell
      ),
      strip(side * 6.4, 5.2, side * 14, -7.4, 0.5, 2.5, m.lamp),
      facet(
        onSide(
          [
            [5, -5],
            [9.6, -13.4],
            [7, -14],
            [4.2, -8],
          ],
          side
        ),
        2.6,
        2.4,
        0.4,
        m.shell
      ),
      thruster(m, side * 3.2, -11.6, 1.6, 2.8),
      gun(m, side * 6.2, 5.4, 1.4, 5, 0.42),
    ]),
    visor(m, 4.4, 4.6, 3.2)
  );
}

/** Scout: a kite that is mostly radar. */
function buildScout() {
  const m = blockade('#b8173a', '#ff3b58');
  return launch(
    facet(
      mirrored([
        [0, 12.4],
        [10.8, 0.6],
        [4, -5.4],
        [2.4, -11],
        [0, -9.6],
      ]),
      0.6,
      1.3,
      0.14,
      m.coat
    ),
    twin((side) => [
      facet(
        onSide(
          [
            [4.2, 5.8],
            [9.6, 0.4],
            [5.6, -2.8],
            [4.8, 0.6],
          ],
          side
        ),
        1.8,
        0.8,
        0.2,
        m.accent
      ),
      strip(side * 1, 11.4, side * 10, 1.4, 0.45, 1.9, m.lamp),
    ]),
    cylZ(0, 0.6, 2.4, 4.4, 1.4, m.shell, 8),
    cylZ(0, 0.6, 3.2, 3.5, 0.3, m.dark, 8),
    box(0, 0.6, 3.6, 6.4, 0.8, 0.6, m.lamp),
    cylZ(0, 0.6, 3.8, 0.9, 0.8, m.edge, 8),
    visor(m, 7.2, 2.3, 2.4),
    thruster(m, 0, -10.8, 1.4, 2.4)
  );
}

/** Swarm: a hexagonal tile. The yard stamps them out by the thousand. */
function buildSwarm() {
  const m = blockade('#e0a90c', '#ffd02e');
  return launch(
    facet(polygon(0, 0, 7.4, 6, Math.PI / 6), 0.4, 1.6, 0.14, m.coat),
    twin((side) => [
      facet(
        onSide(
          [
            [0.8, 6.6],
            [5.6, 3.4],
            [5.6, -3.4],
            [0.8, -6.2],
          ],
          side
        ),
        2,
        1.2,
        0.3,
        m.accent
      ),
      facet(
        onSide(
          [
            [5.8, 5.2],
            [8.4, 3],
            [8.4, -5],
            [5.8, -3],
          ],
          side
        ),
        1,
        1.6,
        0.3,
        m.shell
      ),
    ]),
    box(0, 0, 2.6, 0.9, 11, 0.6, m.dark),
    cylZ(0, 0, 3.1, 2.4, 0.8, m.steel, 6),
    cylZ(0, 0, 3.6, 1.6, 0.4, m.lamp, 6),
    cylZ(0, 0, 3.9, 0.7, 0.3, m.hot, 6),
    thruster(m, 0, -7.4, 1.2, 2.6)
  );
}

/** Swarmling: the corner of a tile, still flying. */
function buildSwarmling() {
  const m = blockade('#d11d62', '#ff5c97');
  return launch(
    facet(
      mirrored([
        [0, 5.6],
        [5, -3.4],
        [1.8, -2.4],
        [0, -4.4],
      ]),
      0.6,
      1.6,
      0.24,
      m.accent
    ),
    facet(
      mirrored([
        [0, 4],
        [1.5, 0],
        [0, -2.6],
      ]),
      2.1,
      0.8,
      0.3,
      m.shell
    ),
    box(0, 0.6, 2.9, 0.7, 2.6, 0.4, m.hot),
    box(0, -4.4, 1.2, 1.8, 1.2, 0.9, m.lamp)
  );
}

/** Gunship: a floating casemate with missile boxes for shoulders. */
function buildGunship() {
  const m = blockade('#2a63c9', '#5cb2ff');
  return launch(
    facet(
      mirrored([
        [0, 13],
        [6, 11],
        [10, 3],
        [10, -10],
        [5, -15],
        [0, -15],
      ]),
      0.6,
      2,
      0.1,
      m.coat
    ),
    facet(
      mirrored([
        [0, 9.6],
        [4.6, 8],
        [7, 1.6],
        [6.4, -8.6],
        [0, -10.6],
      ]),
      2.6,
      1.8,
      0.2,
      m.shell
    ),
    twin((side) => [
      facet(
        onSide(
          [
            [9, 7.6],
            [17, 5],
            [17, -10],
            [9, -12.4],
          ],
          side
        ),
        1,
        3,
        0.1,
        m.accent
      ),
      box(side * 13, -2.6, 4.1, 6, 12, 0.4, m.dark),
      ...[0, 1, 2, 3].flatMap((i) => [
        box(side * 11.6, 1.6 - i * 2.9, 4.5, 2.2, 2.2, 0.6, m.steel),
        box(side * 14.5, 1.6 - i * 2.9, 4.5, 2.2, 2.2, 0.6, m.steel),
        box(side * 11.6, 1.6 - i * 2.9, 4.9, 0.9, 0.9, 0.3, m.lamp),
        box(side * 14.5, 1.6 - i * 2.9, 4.9, 0.9, 0.9, 0.3, m.lamp),
      ]),
      gun(m, side * 12.4, 11.2, 2.2, 11, 1),
      thruster(m, side * 13, -14, 1.8, 4),
      thruster(m, side * 3.4, -16.4, 1.6, 3.4),
    ]),
    cylZ(0, -2.4, 5, 4, 1.4, m.coat, 8),
    facet(polygon(0, -2.4, 3.4, 8, Math.PI / 8), 5.6, 1.4, 0.35, m.accent),
    gun(m, 0, 4.4, 5.8, 10, 0.9),
    visor(m, 9.2, 4.2, 5)
  );
}

/** Diver: an axe head. Later frames pitch into the dive. */
function buildDiver(frame: number) {
  const m = blockade('#b321a0', '#ff5fe0');
  const ship = new THREE.Group();
  ship.add(
    facet(
      mirrored([
        [0, 13],
        [6.6, 9],
        [8.6, 3.4],
        [3.4, 5],
        [0, 4],
      ]),
      0.8,
      2.2,
      0.16,
      m.shell
    ),
    facet(
      mirrored([
        [0, 7.6],
        [3, 5.4],
        [3.4, -9],
        [0, -10.6],
      ]),
      1,
      3.2,
      0.3,
      m.accent
    ),
    ...twin((side) => [
      strip(side * 0.4, 13, side * 6.6, 9, 0.55, 2.1, m.hot),
      strip(side * 6.8, 8.8, side * 8.6, 3.8, 0.5, 2, m.lamp),
      facet(
        onSide(
          [
            [3, 1],
            [9.4, -7],
            [9.4, -11],
            [3, -7],
          ],
          side
        ),
        0.8,
        1.4,
        0.2,
        m.coat
      ),
      strip(side * 4, -1.6, side * 9, -7.6, 0.45, 2.3, m.lamp),
    ]),
    ...visor(m, 2.4, 4.3, 2.6),
    ...thruster(m, 0, -11.8, 1.8, 3.6)
  );
  ship.rotation.x = -frame * 0.35;
  return launch(ship);
}

/** Dodger: a cross. It has a thruster on every arm and no front it cares about. */
function buildDodger() {
  const m = blockade('#109298', '#38f0e2');
  return launch(
    facet(
      mirrored([
        [0, 9.6],
        [2.4, 7],
        [2.4, 2],
        [2.4, -6],
        [0, -8],
      ]),
      0.8,
      2,
      0.12,
      m.coat
    ),
    twin((side) => [
      facet(
        onSide(
          [
            [1, 3.4],
            [12.6, 1.8],
            [12.6, -2.4],
            [1, -4],
          ],
          side
        ),
        1,
        1.6,
        0.14,
        m.accent
      ),
      facet(
        onSide(
          [
            [10.4, 5.4],
            [14, 4],
            [14, -5.6],
            [10.4, -7],
          ],
          side
        ),
        0.8,
        2.6,
        0.24,
        m.shell
      ),
      box(side * 14.2, -0.8, 2, 0.6, 5.6, 0.9, m.lamp),
      box(side * 12.2, 5.6, 2, 2, 0.8, 0.9, m.lamp),
      thruster(m, side * 12.2, -7.2, 1.8, 1.8),
      gun(m, side * 6, 4.6, 1.8, 5.4, 0.42),
    ]),
    facet(polygon(0, 0, 4, 8, Math.PI / 8), 2.6, 1.8, 0.3, m.shell),
    visor(m, 1.6, 4.4, 2.8),
    thruster(m, 0, -9, 1.6, 2)
  );
}

/** Lancer: a gun barrel behind its own shield. Frames part the shield to charge. */
function buildLancer(frame: number) {
  const m = blockade('#3a78dd', '#7cc8ff');
  const gap = 0.9 + frame * 0.9;
  return launch(
    facet(
      mirrored([
        [0, 4],
        [3.6, 1],
        [4.2, -13],
        [0, -16],
      ]),
      0.8,
      2.6,
      0.2,
      m.coat
    ),
    box(0, 8.6, 1.8, gap * 1.2, 18, 1, m.lamp),
    box(0, 8.6, 2.3, gap * 0.55, 17.4, 0.6, m.hot),
    twin((side) => [
      facet(
        onSide(
          [
            [gap, 18],
            [gap + 1.8, 15],
            [gap + 2.4, 0],
            [gap, -2],
          ],
          side
        ),
        1,
        2.2,
        0.16,
        m.shell
      ),
      facet(
        onSide(
          [
            [gap + 1.6, 9],
            [gap + 5.4, 5.6],
            [gap + 5.4, -4],
            [gap + 1.6, -1.6],
          ],
          side
        ),
        1.6,
        2,
        0.24,
        m.accent
      ),
      strip(side * (gap + 5.2), 5, side * (gap + 5.2), -3.4, 0.45, 2.6, m.lamp),
      facet(
        onSide(
          [
            [3.4, -7],
            [8.6, -12.6],
            [8.6, -16],
            [3.4, -13],
          ],
          side
        ),
        0.8,
        1.4,
        0.2,
        m.accent
      ),
      thruster(m, side * 2.2, -17, 1.6, 2.6),
    ]),
    visor(m, -6, 3.6, 3.2)
  );
}

/** Splitter: one hexagon, two crews. The cut runs corner to corner. */
function buildSplitter() {
  const m = blockade('#dc6414', '#ff9a34');
  const half: Pt[] = [
    [0.7, 10.4],
    [8.4, 7.4],
    [12.6, 0],
    [8.4, -7.4],
    [0.7, -10],
  ];
  return launch(
    twin((side) => [
      facet(onSide(half, side), 0.6, 2, 0.08, m.coat),
      facet(
        onSide(
          [
            [1.6, 8.6],
            [7.6, 6],
            [10.8, 0],
            [7.6, -5.6],
            [1.6, -7.8],
          ],
          side
        ),
        2.5,
        1.6,
        0.26,
        m.accent
      ),
      facet(
        onSide(
          [
            [3, 3.6],
            [6.6, 2.8],
            [7.6, 0],
            [6.6, -2.8],
            [3, -3.6],
          ],
          side
        ),
        4,
        0.8,
        0.2,
        m.shell
      ),
      cylZ(side * 5.2, 0, 5, 1.3, 0.5, m.lamp, 6),
      cylZ(side * 5.2, 0, 5.3, 0.55, 0.3, m.hot, 6),
      strip(side * 8.6, 7, side * 12.4, 0.4, 0.5, 2.5, m.lamp),
      thruster(m, side * 5, -10, 1.6, 3.4),
    ]),
    box(0, 0.2, 1.8, 0.9, 19, 0.9, m.lamp),
    box(0, 0.2, 2.2, 0.35, 18, 0.5, m.hot),
    [5, -4.6].map((y) => box(0, y, 3.4, 5, 1.9, 1.2, m.steel))
  );
}

/** Sower: a rack on engines. Eight cells, a mine in each. */
function buildSower() {
  const m = blockade('#6a37c8', '#c06cff');
  return launch(
    facet(
      mirrored([
        [0, 15],
        [6, 14],
        [13.4, 6],
        [13.4, -10],
        [10, -13],
        [0, -13],
      ]),
      0.4,
      1.6,
      0.06,
      m.coat
    ),
    twin((side) => [
      facet(
        onSide(
          [
            [10.4, 8.4],
            [15, 4],
            [15, -11],
            [10.4, -13],
          ],
          side
        ),
        1,
        3.2,
        0.24,
        m.accent
      ),
      facet(
        onSide(
          [
            [2.4, 14.4],
            [6.6, 13.2],
            [11, 8.4],
            [2.4, 8.4],
          ],
          side
        ),
        1.8,
        2,
        0.24,
        m.accent
      ),
      ...[5, 0.4, -4.2, -8.8].flatMap((y) => [
        box(side * 5.4, y, 2, 7.4, 4, 0.4, m.dark),
        cylZ(side * 5.4, y, 2.9, 1.75, 1.6, m.shell, 6),
        cylZ(side * 5.4, y, 3.9, 0.9, 0.4, m.lamp, 6),
        box(side * 5.4, y - 2.3, 2.7, 8, 0.5, 1.5, m.steel),
      ]),
      thruster(m, side * 7.6, -15, 1.4, 5),
    ]),
    box(0, -1.6, 2.8, 1.6, 18, 1.8, m.shell),
    box(0, -1.6, 3.8, 0.5, 17, 0.3, m.lamp),
    box(0, 12, 2.2, 3.8, 5, 0.5, m.dark),
    visor(m, 9.2, 4, 7)
  );
}

/** Bomber: a sawtooth wing cut from one billet. Frames slide the bay open. */
function buildBomber(frame: number) {
  const m = blockade('#c98410', '#ffb238');
  const gap = 1.4 + frame * 1.2;
  return launch(
    facet(
      mirrored([
        [0, 15],
        [4, 12.6],
        [20, -6],
        [18, -9.6],
        [13, -6],
        [8.6, -11],
        [4.4, -7.6],
        [0, -12],
      ]),
      0.6,
      1.8,
      0.05,
      m.coat
    ),
    twin((side) => [
      facet(
        onSide(
          [
            [4.6, 9.6],
            [17, -5.4],
            [13.2, -4.6],
            [8.8, -8.4],
            [4.6, -5.6],
          ],
          side
        ),
        2.2,
        1.6,
        0.14,
        m.accent
      ),
      facet(
        onSide(
          [
            [gap, 5],
            [gap + 3, 4],
            [gap + 3, -8],
            [gap, -8.6],
          ],
          side
        ),
        3,
        1.8,
        0.14,
        m.shell
      ),
      strip(side * 6, 10.6, side * 19.4, -5.4, 0.6, 2.5, m.lamp),
      box(side * 10.4, -2, 4, 2.6, 3.6, 0.6, m.dark),
      box(side * 10.4, -2, 4.3, 0.7, 3, 0.4, m.lamp),
      thruster(m, side * 8.6, -11.4, 1.6, 3.6),
      thruster(m, side * 15.4, -9.6, 1.4, 2.6),
    ]),
    box(0, -2, 2.8, gap * 2, 12.6, 0.4, m.dark),
    [2, -2, -6].flatMap((y) => [
      box(0, y, 3.1, gap * 1.3, 2.6, 0.7, m.lamp),
      box(0, y, 3.5, gap * 0.6, 1.4, 0.5, m.hot),
    ]),
    facet(
      mirrored([
        [0, 13],
        [3, 10.4],
        [3.6, 5.4],
        [0, 4.6],
      ]),
      2.4,
      2,
      0.3,
      m.shell
    ),
    visor(m, 8.6, 4.4, 2.8)
  );
}

/** Picket turret: a square casemate with paired guns. */
function buildTurret() {
  const m = blockade('#bd8312', '#ffc040');
  const corners = polygon(0, 0, 13, 4, Math.PI / 4);
  return launch(
    facet(corners, 0, 1.6, 0.1, m.coat),
    corners.map(([x, y]) => facet(polygon(x * 0.74, y * 0.74, 3.1, 4, Math.PI / 4), 1.4, 1.6, 0.3, m.accent)),
    cylZ(0, 0, 1.9, 6.6, 0.6, m.dark, 8),
    ringZ(0, 0, 2.2, 6, 0.3, m.lamp),
    facet(polygon(0, 0, 5.8, 8, Math.PI / 8), 2.2, 2.4, 0.24, m.shell),
    facet(
      mirrored([
        [0, 4.2],
        [2.8, 3],
        [2.8, -3.4],
        [0, -4],
      ]),
      4.4,
      1.2,
      0.3,
      m.accent
    ),
    visor(m, 1.6, 5.7, 2.6),
    twin((side) => [gun(m, side * 1.8, 6.6, 3.8, 8, 0.85)])
  );
}

/** Mine: a caltrop. It always lands point up. */
function buildMine() {
  const m = blockade('#c23a12', '#ff5a20');
  const mine = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const arm = new THREE.Group();
    arm.add(
      facet(
        [
          [-1.9, 2],
          [1.9, 2],
          [0, 7.4],
        ],
        0,
        2,
        0.3,
        m.accent
      ),
      strip(0, 3, 0, 6.2, 0.4, 2.1, m.lamp),
      podY(0, 6.9, 0.8, 0.3, 1, m.edge)
    );
    arm.rotation.z = (i * Math.PI) / 2;
    mine.add(arm);
  }
  mine.add(
    facet(polygon(0, 0, 4.5, 8, Math.PI / 8), -0.4, 3, 0.3, m.coat),
    facet(polygon(0, 0, 3, 4, 0), 2.5, 0.8, 0.2, m.shell),
    cylZ(0, 0, 3.4, 1.4, 0.4, m.lamp, 4),
    ellipsoid(0, 0, 3.6, 0.6, 0.6, 0.4, m.hot)
  );
  return mine;
}

export const BLOCKADE = {
  fighter: buildFighter,
  scout: buildScout,
  swarm: buildSwarm,
  swarmling: buildSwarmling,
  diver: buildDiver,
  dodger: buildDodger,
  lancer: buildLancer,
  splitter: buildSplitter,
  mine: buildMine,
  gunship: buildGunship,
  sower: buildSower,
  bomber: buildBomber,
  turret: buildTurret,
};
