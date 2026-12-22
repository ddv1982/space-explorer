import * as THREE from 'three';
import { bandY, cylZ, ringZ } from './bossKit';
import { craftMaterials, type CraftMaterials } from './craft';
import { box, ellipsoid, podY, slab } from './kit';
import { strip } from './lightCraftParts';
import type { Pt } from './lightCraftParts';

/**
 * The two ground vehicles, seen from the roadside: +X is forward, +Y is up and +Z faces the camera.
 * `CRAWLER_FRAME` units span the sprite. The wheels are a separate sheet, because the suspension moves them.
 */
const YAW = 0.34;
const PITCH = 0.13;
export const CRAWLER_FRAME = 52;
/** The rover's axles stand 32 game units apart and its sprite is 126 wide. */
const AXLE = (32 / 126) * CRAWLER_FRAME;
const WHEEL = (12.5 / 126) * CRAWLER_FRAME;

function paint(m: { shell: string; coat: string; accent: string }) {
  return craftMaterials({
    ...m,
    glow: '#5fe9ff',
    hot: '#fff3d2',
    glass: '#2f8fb8',
    wear: 0.35,
    metalness: 0.1,
    calm: 0.96,
  });
}

/** A cabin window with a lit room behind it. */
function room(m: CraftMaterials, outline: readonly Pt[], z: number, glow: THREE.Material) {
  const [x0, x1] = [Math.min(...outline.map(([x]) => x)), Math.max(...outline.map(([x]) => x))];
  const [y0, y1] = [Math.min(...outline.map(([, y]) => y)), Math.max(...outline.map(([, y]) => y))];
  const lit = new THREE.MeshStandardMaterial({
    color: '#1a0f08',
    emissive: '#ff9a45',
    emissiveIntensity: 0.62,
    roughness: 0.04,
  });
  const parts: THREE.Object3D[] = [slab(outline, 0.5, 0.34, m.steel, z - 0.2), slab(outline, 0.3, 0.02, lit, z + 0.9)];
  // Consoles and a seat back read as dark shapes against the light.
  for (let x = x0 + 0.9; x < x1 - 0.5; x += 1.7)
    parts.push(box(x, y0 + (y1 - y0) * 0.24, z + 1.24, 1.1, (y1 - y0) * 0.3, 0.06, m.dark));
  parts.push(box((x0 + x1) / 2, y1 - 0.32, z + 1.26, (x1 - x0) * 0.62, 0.16, 0.06, glow));
  for (let x = x0 + 1; x < x1 - 0.5; x += 1.7)
    parts.push(box(x, y0 + (y1 - y0) * 0.34, z + 1.3, 0.6, 0.24, 0.05, m.lamp));
  return parts;
}

/** Grab rails, bolts and steps are what give the hull its scale. */
function rail(m: CraftMaterials, x0: number, x1: number, y: number, z: number, height: number) {
  const parts: THREE.Object3D[] = [strip(x0, y + height, x1, y + height, 0.24, z, m.edge, 0.24)];
  for (let x = x0; x <= x1 + 0.01; x += (x1 - x0) / Math.max(2, Math.round((x1 - x0) / 2.6)))
    parts.push(strip(x, y, x, y + height, 0.18, z, m.steel, 0.18));
  return parts;
}

function lampPod(m: CraftMaterials, x: number, y: number, z: number, r: number) {
  const pod = new THREE.Group();
  const shell = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.8, r * 1.5, 18), m.steel);
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.8, r * 0.8, 0.2, 18), m.hot);
  shell.rotation.z = glass.rotation.z = -Math.PI / 2;
  glass.position.x = r * 0.8;
  pod.add(shell, glass);
  pod.position.set(x, y, z);
  return pod;
}

function arch(m: CraftMaterials, x: number, y: number, z: number, r: number) {
  const points: Pt[] = [];
  for (let i = 0; i <= 12; i++) {
    const a = Math.PI * (i / 12);
    points.push([x + Math.cos(a) * r, y + Math.sin(a) * r]);
  }
  for (let i = 12; i >= 0; i--) {
    const a = Math.PI * (i / 12);
    points.push([x + Math.cos(a) * (r - 0.75), y + Math.sin(a) * (r - 0.75)]);
  }
  return slab(points, 1.6, 0.12, m.coat, z);
}

/** Six wells: dark behind, a fender in front, and the spring that the live wheel hangs from. */
function chassis(m: CraftMaterials, y: number, half: number, radius: number) {
  const parts: THREE.Object3D[] = [
    box(0, y + 2.4, 0, 38, 2.4, half * 1.7, m.dark),
    box(0, y + 3.4, 0, 40, 0.7, half * 1.94, m.steel),
  ];
  for (const x of [-AXLE, 0, AXLE].map((at) => at / Math.cos(YAW))) {
    parts.push(
      cylZ(x, y + 1.6, half - 1.9, radius * 0.9, 1.4, m.dark),
      arch(m, x, y + 0.5, half - 0.5, radius * 1.2),
      strip(x - 1.5, y + 3.6, x - 0.2, y + 0.6, 0.7, half - 0.3, m.steel, 0.7),
      strip(x + 1.5, y + 3.6, x + 0.2, y + 0.6, 0.7, half - 0.3, m.edge, 0.5)
    );
  }
  return parts;
}

function pose(frame: THREE.Object3D[], parts: THREE.Object3D[], half: number) {
  const model = new THREE.Group();
  const upper = new THREE.Group();
  upper.add(...parts);
  upper.scale.set(1.17, 1.16, 1.05);
  model.add(...frame, upper);
  // Turn the nose a little towards the camera, then put the near wheel wells back on their axles.
  model.rotation.set(PITCH, -YAW, 0);
  model.position.x = Math.sin(YAW) * (half - 2.6);
  const level = new THREE.Group();
  level.add(model);
  // Seen from above, a turned chassis climbs across the picture. Level the axles again.
  level.rotation.z = Math.atan(Math.tan(YAW) * Math.sin(PITCH));
  const root = new THREE.Group();
  root.add(level);
  return root;
}

/** Atlas: a rolling expedition house. High glass bridge, workshop window, roof cargo. */
function atlas() {
  const m = paint({ shell: '#e9e4d8', coat: '#3f4654', accent: '#ff6d1c' });
  const crate = craftMaterials({ shell: '#e2711d', coat: '#5b6068', accent: '#f3c552', glow: '#5fe9ff', wear: 0.8 });
  const half = 6;
  const y = -7.8;
  const body: Pt[] = [
    [-16.6, -2.6],
    [-17.6, -1.2],
    [-17.6, 5.4],
    [-16.2, 7.2],
    [8.2, 7.2],
    [9.6, 6.6],
    [9.6, -2.6],
  ];
  const cab: Pt[] = [
    [8.8, -2.6],
    [8.8, 7.8],
    [12.2, 7.8],
    [17.2, 1.6],
    [17.9, -0.4],
    [17.2, -2.6],
  ];
  const parts: THREE.Object3D[] = [
    slab(body, half * 2 - 1.4, 0.7, m.shell, -half + 0.7),
    slab(cab, half * 2 - 2.6, 0.6, m.coat, -half + 1.3),
    // Panels stand off the hull so their edges catch light.
    slab(
      [
        [-16.4, -1.6],
        [-16.4, 1.1],
        [7.8, 1.1],
        [7.8, -1.6],
      ],
      0.3,
      0.16,
      m.coat,
      half + 0.1
    ),
    slab(
      [
        [-16.4, 1.5],
        [-16.4, 5.4],
        [-15.2, 6.3],
        [-13, 6.3],
        [-13, 1.5],
      ],
      0.3,
      0.16,
      m.shell,
      half + 0.1
    ),
    slab(
      [
        [-3.4, 1.5],
        [-3.4, 6.3],
        [-1.2, 6.3],
        [-1.2, 1.5],
      ],
      0.3,
      0.16,
      m.shell,
      half + 0.1
    ),
    // Livery: one broad flash that climbs towards the bridge.
    slab(
      [
        [-12.4, 1.3],
        [-10.6, 1.3],
        [-6, -1.7],
        [-7.9, -1.7],
      ],
      0.22,
      0.06,
      m.accent,
      half + 0.42
    ),
    slab(
      [
        [-9.8, 1.3],
        [-9, 1.3],
        [-4.4, -1.7],
        [-5.2, -1.7],
      ],
      0.22,
      0.06,
      m.accent,
      half + 0.42
    ),
    box(12.6, -1.6, 0, 9.4, 1.4, half * 2 - 1.2, m.accent),
    ...room(
      m,
      [
        [-12.2, 2],
        [-12.2, 5.4],
        [-11.7, 5.9],
        [-4.6, 5.9],
        [-4.1, 5.4],
        [-4.1, 2],
        [-4.6, 1.6],
        [-11.7, 1.6],
      ],
      half,
      m.hot
    ),
    // Door with a porthole, handle and folding steps.
    slab(
      [
        [-0.4, -2.2],
        [-0.4, 5.8],
        [0.2, 6.4],
        [4, 6.4],
        [4.6, 5.8],
        [4.6, -2.2],
      ],
      0.5,
      0.2,
      m.steel,
      half
    ),
    slab(
      [
        [0.2, -1.8],
        [0.2, 5.5],
        [0.6, 5.9],
        [3.6, 5.9],
        [4, 5.5],
        [4, -1.8],
      ],
      0.4,
      0.14,
      m.shell,
      half + 0.4
    ),
    cylZ(2.1, 3.6, half + 0.9, 1.15, 0.3, m.steel),
    cylZ(2.1, 3.6, half + 1.1, 0.82, 0.2, m.lamp),
    strip(3.4, 0.4, 3.4, 1.8, 0.22, half + 1.05, m.edge),
    box(2.1, -3.6, half + 0.7, 3.4, 0.24, 1.2, m.edge),
    box(2.1, -4.7, half + 1, 3, 0.24, 1.2, m.edge),
    // Bridge: tall panes in heavy frames, with instruments glowing behind them.
    slab(
      [
        [5.8, 0.6],
        [5.8, 6.2],
        [8.4, 6.2],
        [8.4, 0.6],
      ],
      0.3,
      0.16,
      m.shell,
      half + 0.1
    ),
    ...room(
      m,
      [
        [9.6, 1.4],
        [9.6, 6.9],
        [11.8, 6.9],
        [15.6, 2.2],
        [15.2, 1.4],
      ],
      half - 1.1,
      m.lamp
    ),
    strip(12.4, 1, 12.4, 6.6, 0.4, half - 0.2, m.steel, 0.5),
    strip(9.6, 4, 14.4, 4, 0.3, half - 0.2, m.steel, 0.5),
    // Sloping windscreen, visible because the nose turns towards us.
    ...[-1, 0, 1].map((i) => {
      const pane = box(15.5, 5.25, i * 3, 0.3, 6.8, 2.5, m.glass);
      pane.rotation.z = 0.68;
      return pane;
    }),
    // Bumper, winch and lamps.
    box(18, -3.2, 0, 1.6, 1.8, half * 1.8, m.steel),
    cylZ(18.2, -3.2, 3.6, 0.7, 2.6, m.edge),
    lampPod(m, 18, -0.4, half - 2, 1.15),
    lampPod(m, 18, -0.4, -half + 2.6, 1.15),
    lampPod(m, 11.6, 9.1, half - 2.4, 0.75),
    lampPod(m, 11.6, 9.1, half - 5, 0.75),
    box(10.8, 8.6, 0, 1.2, 0.5, half * 1.7, m.steel),
    // Roof: rack, lashed cargo, a dish and two whips.
    box(-4.6, 7.9, 0, 22, 0.4, half * 1.8, m.steel),
    ...rail(m, -15.4, 6.2, 8, half - 0.6, 1.3),
    box(-12.2, 9.7, 1.6, 5.4, 3, 5.4, crate.shell),
    box(-6.4, 9.5, 1.4, 4.8, 2.6, 5, crate.coat),
    box(-1.7, 9.1, 1.8, 3.4, 1.8, 4.2, crate.accent),
    ...[-13.8, -10.6, -7.8, -5].map((x) => box(x, 9.7, 1.6, 0.3, 3.2, 5.7, m.dark)),
    ringZ(3.4, 10.7, 1, 1.6, 0.24, m.edge),
    ellipsoid(3.4, 10.7, 0.8, 1.5, 1.5, 0.4, m.shell),
    strip(3.4, 8, 3.4, 10.4, 0.34, 0.6, m.steel, 0.34),
    strip(6.8, 8, 7, 14.6, 0.16, 2, m.edge, 0.16),
    strip(8, 8, 8.2, 12.6, 0.16, -1, m.edge, 0.16),
    ellipsoid(7, 14.7, 2, 0.32, 0.32, 0.32, m.lamp),
    // Tail: exhaust stacks, a fuel drum and running lights.
    podY(-17.6, 5.2, 3.6, 0.62, 7.4, m.steel),
    bandY(-17.6, 8.6, 3.6, 0.62, 0.2, m.edge),
    podY(-17.4, 0.4, 4.4, 1.3, 4.2, crate.shell),
    bandY(-17.4, 1.7, 4.4, 1.32, 0.14, m.dark),
    bandY(-17.4, -0.9, 4.4, 1.32, 0.14, m.dark),
    strip(-16.6, -2.5, 8, -2.5, 0.26, half + 0.3, m.dim),
    box(-15.4, -0.2, half + 0.62, 1.2, 0.5, 0.1, m.hot),
    box(6.6, -0.2, half + 0.62, 1.2, 0.5, 0.1, m.hot),
  ];
  return pose(chassis(m, y, half, WHEEL), parts, half);
}

/** Nomad: the light scout. Low, wedge-nosed, open rear deck and a turbine it is proud of. */
function nomad() {
  const m = paint({ shell: '#eee9de', coat: '#2f3a4d', accent: '#ff5a1f' });
  const half = 5.4;
  const y = -10.2;
  const tub: Pt[] = [
    [-17, -4.2],
    [-17.8, -1.6],
    [-15.6, 0.6],
    [16.4, -0.8],
    [18.4, -2.6],
    [17.4, -4.4],
  ];
  const cabin: Pt[] = [
    [-5.4, 0],
    [-3.6, 5.4],
    [4.4, 5.6],
    [12.6, 0.2],
  ];
  const parts: THREE.Object3D[] = [
    slab(tub, half * 2 - 1.4, 0.7, m.shell, -half + 0.7),
    slab(cabin, half * 2 - 3.4, 0.6, m.coat, -half + 1.7),
    slab(
      [
        [-15.8, -3.4],
        [-16.6, -1.6],
        [-14.8, 0],
        [-3, -0.6],
        [-3, -3.4],
      ],
      0.3,
      0.16,
      m.coat,
      half + 0.1
    ),
    slab(
      [
        [-2.2, -3.4],
        [-2.2, -0.6],
        [8.8, -1.1],
        [8.8, -3.4],
      ],
      0.3,
      0.16,
      m.shell,
      half + 0.1
    ),
    slab(
      [
        [9.6, -3.4],
        [9.6, -1.2],
        [15.8, -1.6],
        [17, -2.6],
        [16.4, -3.4],
      ],
      0.3,
      0.16,
      m.accent,
      half + 0.1
    ),
    slab(
      [
        [-1.6, -0.8],
        [0.6, -0.9],
        [4, -3.4],
        [1.8, -3.4],
      ],
      0.22,
      0.06,
      m.accent,
      half + 0.42
    ),
    slab(
      [
        [1.6, -0.9],
        [2.5, -1],
        [5.9, -3.4],
        [5, -3.4],
      ],
      0.22,
      0.06,
      m.accent,
      half + 0.42
    ),
    ...room(
      m,
      [
        [-3.4, 0.7],
        [-2.4, 4.4],
        [2.2, 4.6],
        [2.2, 0.7],
      ],
      half - 1.3,
      m.hot
    ),
    ...room(
      m,
      [
        [3, 0.7],
        [3, 4.6],
        [4.4, 4.6],
        [10.2, 0.7],
      ],
      half - 1.3,
      m.lamp
    ),
    // Roll cage over the glass.
    strip(-6, 0.2, -3.8, 6.2, 0.44, half - 0.7, m.edge, 0.44),
    strip(-3.8, 6.2, 4.8, 6.4, 0.44, half - 0.7, m.edge, 0.44),
    strip(4.8, 6.4, 14, 0.4, 0.44, half - 0.7, m.edge, 0.44),
    strip(2.6, 0.4, 2.6, 6.3, 0.4, half - 0.7, m.edge, 0.4),
    strip(4.8, 6.4, 14, 0.4, 0.44, -half + 1.6, m.edge, 0.44),
    ...[-1, 0, 1].map((i) => {
      const pane = box(9.1, 3.7, i * 2.4, 0.3, 8.6, 2, m.glass);
      pane.rotation.z = 0.98;
      return pane;
    }),
    // Light bar on the cage.
    ...[-3, -1, 1, 3].map((z) => lampPod(m, 5.6, 7.1, z, 0.66)),
    // Rear deck: turbine, spare wheel, water and a folded mast.
    podY(-10.6, 2.6, 0, 2.5, 1, m.dark),
    (() => {
      const turbine = new THREE.Group();
      turbine.add(
        podY(0, 0, 0, 2.3, 8.4, m.steel),
        bandY(0, 3.4, 0, 2.3, 0.34, m.accent),
        bandY(0, 1, 0, 2.3, 0.2, m.edge),
        bandY(0, -2.4, 0, 2.3, 0.26, m.edge),
        podY(0, -4.3, 0, 1.75, 0.5, m.lamp),
        podY(0, 4.3, 0, 1.9, 0.4, m.dark)
      );
      turbine.rotation.z = -Math.PI / 2;
      turbine.position.set(-12.4, 3, 1.4);
      return turbine;
    })(),
    cylZ(-7.2, 2.4, half - 2, 2.5, 1.2, m.dark),
    ringZ(-7.2, 2.4, half - 1.3, 1.6, 0.36, m.edge),
    cylZ(-7.2, 2.4, half - 1.3, 0.8, 0.4, m.accent),
    ...rail(m, -16.4, -9.6, 0, half - 0.6, 1.2),
    strip(-15.6, 1, -16.6, 11.4, 0.2, 2.6, m.edge, 0.2),
    ellipsoid(-16.6, 11.5, 2.6, 0.34, 0.34, 0.34, m.lamp),
    slab(
      [
        [-16.4, 10.8],
        [-16.2, 9],
        [-12.8, 9.6],
      ],
      0.08,
      0.02,
      m.accent,
      2.5
    ),
    lampPod(m, 18, -2.2, half - 1.6, 1.1),
    lampPod(m, 18, -2.2, -half + 2.2, 1.1),
    box(18.2, -4.4, 0, 1.4, 1, half * 1.7, m.steel),
    strip(-15.4, -3.9, 15.4, -3.9, 0.26, half + 0.3, m.dim),
    box(-15.2, -1, half + 0.62, 1.2, 0.5, 0.1, m.hot),
  ];
  return pose(chassis(m, y, half, WHEEL), parts, half);
}

/** One wheel, square to the camera so it can spin: a mesh tyre, eight spokes and a lit hub. */
function wheel() {
  const m = paint({ shell: '#b9c2cc', coat: '#262b35', accent: '#ff6d1c' });
  const root = new THREE.Group();
  root.add(cylZ(0, 0, -1, 17, 3, m.dark), ringZ(0, 0, 1.4, 14.6, 2.8, m.coat), ringZ(0, 0, 2.6, 11.4, 0.7, m.edge));
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const lug = box(Math.cos(a) * 16.8, Math.sin(a) * 16.8, 1, 2, 2.5, 4.2, i % 2 ? m.coat : m.steel);
    lug.rotation.z = a;
    root.add(lug);
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    root.add(
      strip(Math.cos(a) * 4, Math.sin(a) * 4, Math.cos(a + 0.24) * 11, Math.sin(a + 0.24) * 11, 1.7, 2.6, m.shell, 1.2)
    );
  }
  root.add(cylZ(0, 0, 3, 5, 1.8, m.steel), ringZ(0, 0, 4, 4.2, 0.5, m.accent), cylZ(0, 0, 4.2, 2.6, 0.8, m.lamp));
  return root;
}

/** Sheet order used by `surface-vehicle`: Nomad, then Atlas. The wheel bakes on its own. */
export function buildCrawler(frame: number) {
  return frame ? atlas() : nomad();
}
export const buildWheel = wheel;
