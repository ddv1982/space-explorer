import * as THREE from 'three';
import { ringZ } from '../bossKit';
import { ellipsoid } from '../kit';
import { noseDown } from '../lightCraftParts';
import { loft, type Ring } from '../loft';

type Point = readonly [x: number, y: number, z: number];

/** Dark where the skin turns away, lit where it is thin, with ribs showing through. */
export function livingSkin(
  shader: Pick<THREE.WebGLProgramParametersWithUniforms, 'uniforms' | 'vertexShader' | 'fragmentShader'>,
  { userData }: THREE.Material
) {
  shader.uniforms.inner = { value: userData.inner };
  shader.uniforms.grain = { value: userData.grain ?? 1 };
  shader.vertexShader =
    'varying vec3 grown; uniform float grain;\n' +
    shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ngrown=position*grain;');
  shader.fragmentShader =
    'varying vec3 grown; uniform vec3 inner;\n' +
    shader.fragmentShader
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float facing=clamp(normalize(vNormal).z,0.,1.);
        float drift=sin(grown.x*.9+sin(grown.y*.7)*1.6)*.5+sin(grown.y*.53-grown.x*.31)*.7;
        float rib=pow(.5+.5*sin(grown.y*2.5+grown.x*1.1+drift*1.7),5.);
        diffuseColor.rgb=mix(diffuseColor.rgb*vec3(.12,.1,.24)+vec3(.008,.004,.03),diffuseColor.rgb,smoothstep(.3,.96,facing));
        diffuseColor.rgb*=1.-.42*rib;`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        totalEmissiveRadiance+=inner*(.04+smoothstep(.55,1.,facing)*(.16+1.5*rib));`
      );
}

/** The Veil grows its ships: one smooth skin, no two sides alike, and the light is on the inside. */
export function veil(paint: string, glow: string, hot = '#ffffff', { grain = 1, inside = 1, bone = '#d9d2ee' } = {}) {
  const light = (color: string, strength: number) =>
    new THREE.MeshStandardMaterial({ color: '#000', emissive: color, emissiveIntensity: strength });
  const skin = (color: string, inner: number) => {
    const material = new THREE.MeshPhysicalMaterial({
      color,
      metalness: 0.1,
      roughness: 0.34,
      clearcoat: 0.6,
      clearcoatRoughness: 0.22,
      iridescence: 0.5,
      iridescenceIOR: 1.6,
    });
    material.userData = { inner: new THREE.Color(glow).multiplyScalar(inner * inside), skin: livingSkin, grain };
    material.onBeforeCompile = (shader) => livingSkin(shader, material);
    material.customProgramCacheKey = () => 'veil';
    return material;
  };
  return {
    pearl: skin(bone, 0.16),
    flesh: skin(paint, 0.62),
    night: skin('#2a2560', 0.3),
    lamp: light(glow, 2.6),
    dim: light(glow, 0.9),
    hot: light(hot, 3.4),
  };
}
export type Veil = ReturnType<typeof veil>;

function launch(...parts: readonly (THREE.Object3D | readonly THREE.Object3D[])[]) {
  const hull = new THREE.Group();
  for (const part of parts) hull.add(...(Array.isArray(part) ? part : [part as THREE.Object3D]));
  return noseDown(hull);
}

/** A limb tapering through points, thickest at `swell` along its length. */
export function limb(points: readonly Point[], r: number, material: THREE.Material, swell = 0.4, flat = 0.7) {
  const spine = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const rings = spine.getPoints(18).map(({ x, y, z }, i): Ring => {
    const u = i / 18;
    const w = r * Math.sin(Math.PI * 0.5 * (u < swell ? u / swell : (1 - u) / (1 - swell))) ** 0.8;
    return [x, y, z, Math.max(0.05, w), Math.max(0.05, w * flat)];
  });
  return loft(rings, material, { power: 2, steps: 54, around: 24 });
}

/** A nerve of light under the skin. */
export function vein(points: readonly Point[], r: number, material: THREE.Material) {
  const path = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  return new THREE.Mesh(new THREE.TubeGeometry(path, points.length * 10, r, 8), material);
}

/** Points along an arc, from one angle to another, with the radius drifting. */
export function arc(
  cx: number,
  cy: number,
  z: number,
  from: number,
  to: number,
  r0: number,
  r1 = r0,
  steps = 9
): Point[] {
  return Array.from({ length: steps }, (_, i) => {
    const u = i / (steps - 1);
    const a = from + (to - from) * u;
    const r = r0 + (r1 - r0) * u;
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r, z] as const;
  });
}

/** An eye: dark socket, lit iris, white pupil. */
export function eye(m: Veil, x: number, y: number, z: number, r: number) {
  return [
    ellipsoid(x, y, z, r * 1.35, r * 1.35, r * 0.8, m.night),
    ringZ(x, y, z + r * 0.62, r * 0.92, r * 0.13, m.pearl),
    ellipsoid(x, y, z + r * 0.45, r * 0.74, r * 0.74, r * 0.5, m.lamp),
    ellipsoid(x, y, z + r * 0.8, r * 0.3, r * 0.3, r * 0.24, m.hot),
  ];
}

/** A breath of drive light in place of an engine. */
export const wake = (m: Veil, x: number, y: number, z: number, r: number) => [
  ellipsoid(x, y, z, r, r * 2.1, r * 0.8, m.lamp),
  ellipsoid(x, y + r * 0.5, z + r * 0.4, r * 0.45, r * 1.1, r * 0.5, m.hot),
];

/** Fighter: a scythe moon with its eye off centre. */
function buildFighter() {
  const m = veil('#c22a3c', '#ff4a3c', '#fff0e4');
  return launch(
    limb(arc(0, 3, 1.6, Math.PI * 0.18, -Math.PI * 1.28, 12.6, 11.4, 13), 5, m.flesh, 0.46, 0.55),
    limb(arc(0, 3, 3.1, -Math.PI * 0.05, -Math.PI * 1.02, 12, 11, 11), 2.4, m.pearl, 0.5, 0.6),
    vein(arc(0, 3, 4.1, -Math.PI * 0.1, -Math.PI * 0.42, 9, 8.6, 6), 0.34, m.lamp),
    vein(arc(0, 3, 4.1, -Math.PI * 0.62, -Math.PI * 1.1, 8.6, 9, 6), 0.34, m.lamp),
    eye(m, 1.8, -7.6, 3.4, 2.7),
    limb(
      [
        [1, -5, 2],
        [0.4, 0, 2.2],
        [-0.4, 6, 1.8],
        [-0.8, 11, 1.2],
      ],
      1.5,
      m.night,
      0.3
    ),
    vein(
      [
        [0.8, -3.4, 3.2],
        [0.2, 1, 3.4],
        [-0.6, 7, 2.6],
      ],
      0.26,
      m.lamp
    ),
    wake(m, -3.4, -13.4, 1.4, 1.1),
    wake(m, 4.8, -13, 1.4, 0.8)
  );
}

/** Scout: a seed on one long wing. */
function buildScout() {
  const m = veil('#a81f4e', '#ff3f78');
  return launch(
    limb(
      [
        [0.6, 11.4, 1.6],
        [1, 6, 2],
        [0.6, 0, 2.2],
        [-0.4, -6, 1.8],
        [-2.4, -11.6, 1],
      ],
      3.6,
      m.flesh,
      0.4
    ),
    limb(
      [
        [0, 4, 1.8],
        [-5, 3.6, 1.8],
        [-9, 0.6, 1.4],
        [-11, -5.4, 0.8],
      ],
      1.9,
      m.pearl,
      0.2,
      0.4
    ),
    limb(
      [
        [1.4, 2, 1.8],
        [5.4, 1, 1.6],
        [8.4, -2, 1.2],
      ],
      1.4,
      m.night,
      0.2,
      0.4
    ),
    vein(
      [
        [-1.6, 3.6, 3],
        [-5.4, 3, 2.7],
        [-8.8, 0, 2.1],
        [-10.6, -4.6, 1.2],
      ],
      0.26,
      m.lamp
    ),
    vein(
      [
        [0.4, -1, 4.2],
        [-0.4, -5.6, 3.4],
        [-2.1, -10.6, 1.6],
      ],
      0.26,
      m.lamp
    ),
    eye(m, 0.9, 5, 3.4, 1.9),
    wake(m, 1.4, -8.4, 1.4, 0.7)
  );
}

/** Swarm: a comma of light. */
function buildSwarm() {
  const m = veil('#c98f1c', '#ffc93a', '#fffbe8');
  return launch(
    limb(arc(0.6, 0.6, 1.4, Math.PI * 0.62, -Math.PI * 1.02, 5.2, 6.8, 13), 3.5, m.flesh, 0.28),
    vein(arc(0.6, 0.6, 3.1, Math.PI * 0.02, -Math.PI * 0.94, 5, 6.7, 9), 0.3, m.lamp),
    eye(m, 1.4, 5.2, 2.6, 1.9),
    ellipsoid(0.8, -0.4, 1, 1.5, 1.7, 1, m.lamp),
    ellipsoid(0.8, -0.2, 1.7, 0.7, 0.8, 0.5, m.hot)
  );
}

/** Swarmling: a drop that learned to swim. */
function buildSwarmling() {
  const m = veil('#c22a72', '#ff64a6');
  return launch(
    limb(
      [
        [0.4, 5.2, 1.2],
        [0.8, 2, 1.6],
        [0.2, -1.4, 1.4],
        [-1.4, -4, 1],
        [-0.6, -5.8, 0.6],
      ],
      2.9,
      m.flesh,
      0.36
    ),
    limb(
      [
        [1.6, 1.4, 1.2],
        [4, 0, 1],
        [4.6, -3.2, 0.6],
      ],
      1.1,
      m.pearl,
      0.2,
      0.5
    ),
    ellipsoid(0.6, 1.8, 2.8, 1.3, 1.5, 0.8, m.lamp),
    ellipsoid(0.6, 2.1, 3.4, 0.55, 0.65, 0.4, m.hot),
    vein(
      [
        [0.2, 0, 3],
        [-0.6, -2.6, 2.2],
        [-1.3, -4.2, 1.6],
      ],
      0.2,
      m.lamp
    )
  );
}

/** Gunship: a great lobe and a small one, holding a storm between their horns. */
function buildGunship() {
  const m = veil('#2f55c8', '#62a8ff');
  return launch(
    limb(
      [
        [-3, -15, 1.4],
        [-9.4, -10, 2],
        [-11.6, -2, 2.4],
        [-10, 7, 2.2],
        [-4.6, 15.6, 1.4],
      ],
      6,
      m.flesh,
      0.42
    ),
    limb(
      [
        [2, -13, 1.4],
        [8.4, -9.6, 1.9],
        [12, -2, 2.1],
        [11.6, 5, 1.9],
        [7.6, 12.4, 1.3],
      ],
      4.3,
      m.night,
      0.42
    ),
    limb(
      [
        [-9, -11, 4],
        [-12.8, -2, 5.4],
        [-10.6, 6, 4.4],
        [-6.6, 11.6, 2.8],
      ],
      2.4,
      m.pearl,
      0.4
    ),
    limb(
      [
        [-7, -9, 2],
        [0, -11.6, 2.4],
        [8, -8, 2],
      ],
      3,
      m.night,
      0.5
    ),
    vein(
      [
        [-7.6, -9, 5.6],
        [-8.6, -2, 6.4],
        [-7.6, 5, 5.2],
        [-5, 11.4, 2.9],
      ],
      0.4,
      m.lamp
    ),
    vein(
      [
        [8.4, -7.6, 4.2],
        [10.6, -1, 4.8],
        [10, 5, 4],
      ],
      0.34,
      m.lamp
    ),
    ellipsoid(0.6, 0.6, 1.6, 3.4, 5.6, 1.8, m.dim),
    ellipsoid(0.6, 1, 2.4, 2, 3.8, 1.4, m.lamp),
    ellipsoid(0.6, 1.6, 3.2, 0.9, 2, 0.9, m.hot),
    eye(m, -11.2, -1, 6.6, 1.9),
    wake(m, -5, -15.6, 1.4, 1.5),
    wake(m, 5, -14.4, 1.4, 1)
  );
}

/** Diver: a spear with streamers. Later frames pitch into the dive. */
function buildDiver(frame: number) {
  const m = veil('#a62a9c', '#ff66ea');
  const ship = new THREE.Group();
  ship.add(
    limb(
      [
        [0, 13.6, 1.8],
        [0.3, 7, 2.2],
        [0.5, 1, 2.4],
        [0, -5, 2],
        [-1, -9.6, 1.4],
      ],
      3.6,
      m.flesh,
      0.5
    ),
    limb(
      [
        [1.4, 4, 1.8],
        [5.6, 0.6, 1.6],
        [7.6, -5.6, 1.2],
        [5.6, -12.4, 0.8],
      ],
      1.8,
      m.pearl,
      0.3,
      0.4
    ),
    limb(
      [
        [-1.2, 2.4, 1.8],
        [-5.4, -1.4, 1.6],
        [-8.8, -5.6, 1.2],
        [-9, -9.6, 0.8],
      ],
      1.7,
      m.night,
      0.3,
      0.4
    ),
    limb(
      [
        [-0.6, -4, 1.6],
        [-3, -8.6, 1.2],
        [-2.4, -13, 0.8],
      ],
      1.1,
      m.pearl,
      0.3,
      0.5
    ),
    vein(
      [
        [0.1, 12, 2.9],
        [0.4, 7, 4.2],
        [0.5, 1.6, 4.9],
      ],
      0.32,
      m.hot
    ),
    vein(
      [
        [2.4, 3, 2.9],
        [5.8, 0, 2.6],
        [7.4, -5.6, 2],
        [5.8, -11.4, 1.3],
      ],
      0.26,
      m.lamp
    ),
    vein(
      [
        [-2.2, 1.4, 2.9],
        [-5.6, -1.8, 2.6],
        [-8.6, -6, 2],
      ],
      0.26,
      m.lamp
    ),
    ...eye(m, 0.4, -1.4, 4, 1.7),
    ...wake(m, 1, -10.6, 1.4, 0.9)
  );
  ship.rotation.x = -frame * 0.35;
  return launch(ship);
}

/** Dodger: a hoop with a bead that rides its rim. */
function buildDodger() {
  const m = veil('#178f92', '#3cf5dc');
  return launch(
    limb(arc(0, 0, 1.4, Math.PI * 0.72, -Math.PI * 1.14, 8.6, 8.4, 15), 2.6, m.flesh, 0.5, 0.8),
    ringZ(0, 0, 1.6, 6.3, 0.3, m.lamp),
    ellipsoid(-3.6, 7.4, 2.2, 3, 2.6, 2.2, m.pearl),
    eye(m, -3.6, 7.6, 3.6, 1.6),
    limb(
      [
        [8, 2.4, 1.6],
        [11.4, 0, 1.4],
        [13.6, -5, 0.8],
      ],
      1.6,
      m.night,
      0.2,
      0.5
    ),
    limb(
      [
        [-8, -1.4, 1.6],
        [-11.4, -4, 1.4],
        [-12.6, -8, 0.8],
      ],
      1.6,
      m.night,
      0.2,
      0.5
    ),
    vein(
      [
        [9, 2.4, 2.8],
        [11.6, 0, 2.4],
        [13.2, -4, 1.4],
      ],
      0.24,
      m.lamp
    ),
    vein(arc(0, 0, 3.4, -0.2, -Math.PI * 0.86, 8.8, 8.7, 9), 0.24, m.lamp),
    wake(m, 0.6, -9.8, 1.2, 0.8)
  );
}

/** Lancer: a thorn of two strands. Frames unwind them to charge. */
function buildLancer(frame: number) {
  const m = veil('#3d6bd6', '#86c8ff');
  const wide = 1 + frame * 0.55;
  const strand = (phase: number): Point[] =>
    Array.from({ length: 13 }, (_, i) => {
      const u = i / 12;
      const a = phase + u * Math.PI * 2.4;
      const r = (2.6 * (1 - u) + 0.35) * wide;
      return [Math.cos(a) * r, -5 + u * 23, 2 + Math.sin(a) * r * 0.6] as const;
    });
  return launch(
    limb(
      [
        [1.6, -16, 1.2],
        [2.6, -11, 2],
        [1, -5.6, 2.4],
        [0, 1, 2],
      ],
      4.1,
      m.flesh,
      0.45
    ),
    limb(
      [
        [-0.6, -5, 2],
        [-5, -8, 1.8],
        [-8.4, -13, 1.2],
        [-7.4, -17, 0.8],
      ],
      2,
      m.pearl,
      0.3,
      0.45
    ),
    limb(
      [
        [2.4, -6, 2],
        [6.4, -9, 1.6],
        [7.4, -13, 1],
      ],
      1.4,
      m.night,
      0.3,
      0.45
    ),
    ellipsoid(0, 7, 1.8, 0.7 + frame * 0.4, 11.4, 0.7, m.lamp),
    ellipsoid(0, 7, 2.3, 0.3 + frame * 0.2, 10.8, 0.4, m.hot),
    limb(strand(0), 1.5, m.pearl, 0.2),
    limb(strand(Math.PI), 1.5, m.night, 0.2),
    vein(
      [
        [-2.4, -5.8, 3.2],
        [-5.6, -8.4, 2.8],
        [-8, -13, 1.9],
      ],
      0.26,
      m.lamp
    ),
    eye(m, 1.7, -9, 4.1, 1.9),
    wake(m, 1.4, -16.6, 1.2, 0.9)
  );
}

/** Splitter: two commas turning about each other. */
function buildSplitter() {
  const m = veil('#cc5a1c', '#ff9340', '#fff6ea');
  const half = (flip: 1 | -1) => {
    const turn = (points: Point[]) => points.map(([x, y, z]) => [x * flip, y * flip, z] as const);
    return [
      limb(
        turn([
          [-2, 8.6, 1.8],
          [4.4, 8.8, 2.2],
          [10, 3.6, 2.2],
          [10.4, -3, 1.6],
          [7, -8.6, 1],
        ]),
        4.7,
        flip > 0 ? m.flesh : m.pearl,
        0.4
      ),
      vein(
        turn([
          [2.6, 7.4, 4.8],
          [8, 4, 5],
          [9.6, -1.4, 3.4],
          [7.6, -7, 1.8],
        ]),
        0.32,
        m.lamp
      ),
      ...eye(m, 3.2 * flip, 6.4 * flip, 4.6, 1.7),
    ];
  };
  return launch(
    half(1),
    half(-1),
    ellipsoid(0, 0, 1.4, 4.6, 3.6, 1.4, m.dim),
    ellipsoid(0, 0, 2.2, 2.6, 2.1, 1.1, m.lamp),
    ellipsoid(0, 0, 3, 1.2, 1, 0.7, m.hot)
  );
}

/** Sower: a seed head. Five petals, and the front one has opened. */
function buildSower() {
  const m = veil('#6b3cc4', '#c47cff');
  const petals = Array.from({ length: 5 }, (_, i) => Math.PI / 2 + ((i + 0.62) / 5) * Math.PI * 2);
  return launch(
    ellipsoid(0, 0, 0.8, 8.6, 8.6, 1.6, m.night),
    petals.flatMap((a, i) => {
      const tilt = i % 2 ? 0.34 : 0.26;
      const at = (r: number, turn: number, z: number): Point => [Math.cos(a + turn) * r, Math.sin(a + turn) * r, z];
      return [
        limb(
          [at(3, 0, 1.8), at(7.4, tilt * 0.3, 2.8), at(11.6, tilt * 0.8, 2.4), at(15, tilt * 1.7, 1)],
          i === 2 ? 3.4 : 4.3,
          i % 2 ? m.pearl : m.flesh,
          0.5,
          0.42
        ),
        vein([at(5, 0.02, 4), at(8.4, tilt * 0.4, 4.7), at(12.4, tilt * 0.95, 3.6)], 0.3, m.lamp),
      ];
    }),
    petals.flatMap((a) => {
      const x = Math.cos(a + 0.68) * 7.6;
      const y = Math.sin(a + 0.68) * 7.6;
      return [ellipsoid(x, y, 2.4, 1.9, 1.9, 1.5, m.lamp), ellipsoid(x, y, 3.6, 0.8, 0.8, 0.5, m.hot)];
    }),
    eye(m, 0, 0, 4, 3.2)
  );
}

/** Bomber: a ray, with its ribs lit from within. Frames open the gill slits. */
function buildBomber(frame: number) {
  const m = veil('#c07a1a', '#ffb347', '#fff8e6');
  const wing = (side: 1 | -1, reach: number, sweep: number) => [
    limb(
      [
        [0, 6, 2],
        [side * 7, 5, 2.4],
        [side * 14, 0, 2],
        [side * reach, sweep, 0.8],
      ],
      6.4,
      m.flesh,
      0.24,
      0.5
    ),
    ...[0, 1, 2, 3].map((i) =>
      vein(
        [
          [side * (5 + i * 3), 8.6 - i * 2.4, 3.2 - i * 0.2],
          [side * (5.4 + i * 3), 3.6 - i * 1.5, 5.3 - i * 0.7],
          [side * (4.8 + i * 3), -1.4 - i * 1.1, 3.6 - i * 0.4],
        ],
        0.32 + frame * 0.14,
        m.lamp
      )
    ),
  ];
  return launch(
    limb(
      [
        [0, 14.6, 1.6],
        [0.6, 8, 2.6],
        [0.4, 0, 3],
        [-0.6, -8, 2],
        [1, -14, 1],
        [2.6, -16.4, 0.6],
      ],
      5,
      m.night,
      0.42
    ),
    wing(1, 19, -8),
    wing(-1, 20.4, -11.4),
    limb(
      [
        [0.4, 10, 4.4],
        [0.6, 4, 6],
        [0, -4, 5],
      ],
      1.9,
      m.pearl,
      0.4
    ),
    [-0.4, -4, -7.4].flatMap((y, i) => [
      ellipsoid(0.2 - i * 0.2, y, 5.2 - i * 0.6, 1.5 + frame * 0.75, 1.3, 0.8, m.lamp),
      ellipsoid(0.2 - i * 0.2, y, 5.8 - i * 0.6, 0.6 + frame * 0.4, 0.6, 0.5, m.hot),
    ]),
    eye(m, 2.6, 9.4, 4.1, 1.5),
    eye(m, -1.6, 9.8, 4.1, 1.1),
    wake(m, -3, -11.6, 1.4, 1)
  );
}

/** Picket turret: an anemone. It watches, and every arm leans the way it looks. */
function buildTurret() {
  const m = veil('#b98218', '#ffc34d', '#fffae8');
  return launch(
    ellipsoid(0, 0, 0.4, 7.4, 7.4, 2, m.night),
    Array.from({ length: 9 }, (_, i) => {
      const a = (i / 9) * Math.PI * 2 + 0.2;
      const at = (r: number, turn: number, z: number): Point => [
        Math.cos(a + turn) * r,
        Math.sin(a + turn) * r + z * 0.3,
        z,
      ];
      return limb(
        [at(4, 0, 1.8), at(7.4, 0.14, 2.4), at(10, 0.42, 1.4), at(10.8, 0.76, 0.4)],
        2,
        i % 3 ? m.flesh : m.pearl,
        0.3
      );
    }),
    limb(
      [
        [0.4, 2, 3],
        [0.8, 6.4, 3.2],
        [0.2, 10.4, 2.2],
      ],
      1.9,
      m.pearl,
      0.2
    ),
    vein(
      [
        [0.6, 4.6, 4.8],
        [0.8, 7, 4.5],
        [0.4, 9.8, 3],
      ],
      0.34,
      m.lamp
    ),
    ellipsoid(0.2, 10.2, 2.4, 0.7, 0.9, 0.6, m.hot),
    eye(m, 0.2, -0.6, 3.4, 3.5)
  );
}

/** Mine: an urchin breathing in the dark. */
function buildMine() {
  const m = veil('#b8401e', '#ff6a38', '#fff0e2');
  const mine = new THREE.Group();
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    const reach = i % 3 ? 6 : 7.4;
    const at = (r: number, turn: number, z: number): Point => [Math.cos(a + turn) * r, Math.sin(a + turn) * r, z];
    mine.add(limb([at(2.4, 0, 1), at(4.4, 0.16, 1.4), at(reach, 0.5, 0.6)], 1.05, i % 3 ? m.flesh : m.pearl, 0.2));
  }
  mine.add(ellipsoid(0, 0, 0.6, 3.5, 3.5, 2.6, m.night), ...eye(m, 0, 0, 2.4, 2.1));
  return mine;
}

export const VEIL = {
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
