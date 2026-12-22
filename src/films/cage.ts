import * as THREE from 'three';
import { capitalMaterials, turbine } from '../shipyard/capital';
import { box, ellipsoid } from '../shipyard/kit';
import { loft, shells, type Ring } from '../shipyard/loft';
import { filmHull } from './hulls';

const RING = 72;
const ARMS = 8;

/** Eight arms as long as a street, closed around something that weighs less than one of their bolts. */
export function createCage() {
  const m = capitalMaterials({
    shell: '#26343f',
    coat: '#cfc7ab',
    trim: '#8f6a4a',
    glow: '#3dffb0',
    hot: '#eafff2',
    ports: '#a8ffd0',
  });
  const root = new THREE.Group();
  /** Models here face the camera, not the sky. */
  const upright = (model: THREE.Object3D, bay: number) => {
    const hull = filmHull(model, 0.1, bay);
    hull.children[0]!.rotation.x = 0;
    return hull;
  };
  const arc = (r: number, a: number, b: number, z: number, w: number, h: number): Ring[] =>
    [0, 0.33, 0.66, 1].map((u) => {
      const t = a + (b - a) * u;
      return [Math.cos(t) * r, Math.sin(t) * r, z, w, h];
    });

  const frame = new THREE.Group();
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const b = ((i + 0.92) / 16) * Math.PI * 2;
    frame.add(
      loft(arc(RING, a, b, 0, 7, 8), i % 2 ? m.shell : m.deep, { power: 5, steps: 8 }),
      loft(arc(RING + 2, a + 0.03, b - 0.03, 5, 4, 5), i % 4 ? m.coat : m.trim, { power: 5, steps: 8 }),
      loft(arc(RING - 7.6, a, b, 1, 0.6, 2), m.glow, { power: 3, steps: 8 })
    );
  }
  for (let i = 0; i < ARMS; i++) {
    const a = (i / ARMS) * Math.PI * 2;
    const x = Math.cos(a),
      y = Math.sin(a);
    const motor = turbine(m, x * (RING + 15), y * (RING + 15), 2, 9);
    const block = box(x * (RING + 15), y * (RING + 15), -4, 22, 20, 14, m.shell);
    block.rotation.z = a;
    frame.add(motor, block);
  }
  root.add(upright(frame, 5));

  // An outer wheel turns behind it, and nobody has greased it for a long time.
  const wheel = new THREE.Group();
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const tooth = box(Math.cos(a) * 124, Math.sin(a) * 124, -22, 9, 13, 9, i % 3 ? m.shell : m.trim);
    tooth.rotation.z = a;
    wheel.add(tooth, loft(arc(114, a, a + 0.24, -22, 5, 7), i % 2 ? m.deep : m.shell, { power: 5, steps: 6 }));
    if (i % 6 === 0) {
      const spoke = box(Math.cos(a) * 98, Math.sin(a) * 98, -20, 30, 5, 5, m.trim);
      spoke.rotation.z = a;
      wheel.add(spoke);
    }
  }
  const turning = upright(wheel, 5);
  root.add(turning);

  const claw: Ring[] = [
    [0, 0, 0, 6.4, 6],
    [15, 15, 0, 6, 5.6],
    [15, 36, 0, 5, 4.8],
    [1, 52, 0, 3.8, 3.8],
    [-22, 58, 0, 2.4, 2.6],
    [-39, 50, 0, 0.5, 0.6],
  ];
  const model = new THREE.Group();
  model.add(
    loft(claw, m.deep, { power: 3.4, steps: 60 }),
    ...shells(claw, [0.02, 0.2, 0.4, 0.6, 0.78], [m.coat, m.shell], { lift: 0.8, power: 3.4 }),
    loft(
      claw.map(([x, y, z, w]) => [x - w * 0.95, y - w * 0.4, z, 0.5, 0.9] as const),
      m.glow,
      { power: 2, steps: 60 }
    ),
    ellipsoid(-39, 50, 0, 0.8, 0.8, 0.8, m.hot)
  );
  const pattern = upright(model, 4);
  const arms = Array.from({ length: ARMS }, (_, i) => {
    const spoke = new THREE.Group();
    spoke.rotation.z = (i / ARMS) * Math.PI * 2;
    const hinge = new THREE.Group();
    hinge.position.x = RING / 10;
    // The claw is drawn flat. Stand it up along the axis.
    hinge.rotation.x = Math.PI / 2;
    const swing = i ? pattern.clone() : pattern;
    hinge.add(swing);
    spoke.add(hinge);
    root.add(spoke);
    return swing;
  });

  // Whatever it takes runs down these.
  const flow = { clock: { value: 0 }, power: { value: 1 } };
  const lines = new THREE.ShaderMaterial({
    uniforms: flow,
    vertexShader: `varying float u; varying vec3 n, v; void main(){ u=uv.x; vec4 e=modelViewMatrix*vec4(position,1.); n=normalize(normalMatrix*normal); v=normalize(-e.xyz); gl_Position=projectionMatrix*e; }`,
    fragmentShader: `varying float u; varying vec3 n, v; uniform float clock, power;
      void main(){ float beat=pow(max(0.,.5+.5*sin((u*9.-clock*.55)*6.28318)),10.), face=abs(dot(normalize(n),normalize(v)));
        gl_FragColor=vec4(vec3(.02,.03,.035)*(.4+face)+vec3(.24,1.,.7)*(beat*3.4+.07)*power*(.35+.65*face),1.); }`,
  });
  for (let i = 0; i < ARMS; i++) {
    const a = (i / ARMS) * Math.PI * 2;
    const x = Math.cos(a) * 8.8,
      y = Math.sin(a) * 8.8;
    const path = new THREE.CatmullRomCurve3([
      new THREE.Vector3(x, y, -1),
      new THREE.Vector3(x * 1.3, y * 1.2 - 2, -6),
      new THREE.Vector3(x * 0.8, -26, -14),
      new THREE.Vector3(x * 0.25, -80, -40),
      new THREE.Vector3(x * 0.2 - 30, -330, -150),
    ]);
    root.add(new THREE.Mesh(new THREE.TubeGeometry(path, 140, 0.34, 10), lines));
  }
  return {
    root,
    /** `open` runs 0–1, one arm after another. `power` is what the machine still draws. */
    update(clock: number, open: number, power: number) {
      flow.clock.value = clock;
      flow.power.value = power;
      m.glow.emissiveIntensity = 0.12 + 1.3 * power;
      turning.rotation.z = clock * 0.05 * Math.min(1, power * 1.4);
      arms.forEach((arm, i) => {
        const late = ((i * 3) % ARMS) / ARMS;
        const own = Math.min(1, Math.max(0, open * 1.7 - late * 0.7));
        arm.rotation.z = -1.15 * own * own * (3 - 2 * own) + 0.012 * Math.sin(clock * 1.9 + i);
      });
    },
  };
}
