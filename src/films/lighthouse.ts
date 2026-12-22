import * as THREE from 'three';
import { box, ellipsoid } from '../shipyard/kit';
import { battery, capitalMaterials } from '../shipyard/capital';
import { loft, type Ring } from '../shipyard/loft';
import { filmHull, flare } from './hulls';

/** Radius of the ring, in film units. */
const GATE = 9;

/** The first gate: a ring of stone and brass with a lamp that turns, built so that someone far away could see it. */
export function createLighthouse() {
  const m = capitalMaterials({
    shell: '#54607a',
    coat: '#d9cfb8',
    trim: '#b98f4e',
    glow: '#ffbf66',
    hot: '#fff3d2',
    ports: '#ffcf86',
  });
  const model = new THREE.Group();
  const parts = 20;
  const r = GATE * 10;
  for (let i = 0; i < parts; i++) {
    const a = (i / parts) * Math.PI * 2;
    const b = ((i + 0.9) / parts) * Math.PI * 2;
    const mid = (a + b) / 2;
    const arc = (radius: number, w: number, h: number, z = 0): Ring[] =>
      [0, 0.33, 0.66, 1].map((u) => {
        const t = a + (b - a) * u;
        return [Math.cos(t) * radius, Math.sin(t) * radius, z, w, h];
      });
    model.add(loft(arc(r, 7, 9), i % 2 ? m.shell : m.deep, { power: 5, steps: 8 }));
    model.add(loft(arc(r + 1, 4.6, 10.4), i % 5 ? m.coat : m.trim, { power: 5, steps: 8 }));
    model.add(loft(arc(r - 7.4, 0.7, 2.4), m.ember, { power: 3, steps: 8 }));
    const at = (d: number, z: number) => [Math.cos(mid) * d, Math.sin(mid) * d, z] as const;
    const house = box(...at(r + 9.5, 0), 9, 6, 8, m.shell);
    house.rotation.z = mid;
    const lamp = ellipsoid(...at(r + 14.6, 0), 1.2, 1.2, 1.2, m.hot);
    model.add(house, lamp);
    if (i % 5 === 0) {
      const horn = loft(
        [
          [...at(r + 8, 0), 7, 7],
          [...at(r + 20, 0), 4.6, 4.6],
          [...at(r + 38, 0), 0.6, 0.6],
        ],
        m.coat,
        { power: 3.4 }
      );
      model.add(horn, battery(m, ...at(r, 10), 3.4, { barrels: 2, length: 7, angle: mid }));
    }
  }
  const ring = filmHull(model, 0.1, 4);
  // The ring stands up, facing the road.
  ring.children[0].rotation.x = 0;

  const colour = new THREE.Color('#ffd79a');
  const power = { value: 1 };
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 9, 150, 40, 1, true).translate(0, -75, 0).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      uniforms: { colour: { value: colour }, power },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      vertexShader: `varying vec3 n, v; varying float u; void main(){ u=1.-uv.y; vec4 e=modelViewMatrix*vec4(position,1.); v=normalize(-e.xyz); n=normalize(normalMatrix*normal); gl_Position=projectionMatrix*e; }`,
      fragmentShader: `varying vec3 n, v; varying float u; uniform vec3 colour; uniform float power;
        void main(){ float core=pow(abs(dot(normalize(n),normalize(v))),2.6); gl_FragColor=vec4(colour*core*pow(max(0.,1.-u),1.7)*power*.62,1.); }`,
    })
  );
  const eye = flare('#ffd79a');
  eye.uniforms.size.value = 9;
  const lamp = new THREE.Group().add(beam);
  const root = new THREE.Group().add(ring, lamp, eye.mesh);
  return {
    root,
    lamp,
    /** `turn` is the bearing of the beam. The eye blazes when it looks down the lens. */
    light(turn: number, strength: number, camera: THREE.Camera) {
      lamp.rotation.set(0.05, turn, 0);
      power.value = strength;
      const way = new THREE.Vector3(0, 0, -1).applyEuler(lamp.rotation).applyQuaternion(root.quaternion);
      const seen = camera.position.clone().sub(root.position).normalize();
      eye.uniforms.power.value = strength * (0.35 + 3.4 * Math.max(0, way.dot(seen)) ** 24);
    },
  };
}
