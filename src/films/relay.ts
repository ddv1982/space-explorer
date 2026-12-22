import * as THREE from 'three';
import { cylZ, ringZ } from '../shipyard/bossKit';
import { box, ellipsoid } from '../shipyard/kit';
import type { Ring } from '../shipyard/loft';
import { plateOf } from '../shipyard/plating';
import { civilMaterials, girder, hullOf, solarWing, thruster } from '../shipyard/works';
import { filmHull, flare, plume } from './hulls';
import { smooth } from './stage';

const SCALE = 0.1;
const SHARDS = 420;

const HULL: readonly Ring[] = [
  [0, -72, 0, 8, 7],
  [0, -52, 0, 14, 11],
  [0, -8, 0, 16, 12],
  [0, 34, 1, 13, 10],
  [0, 62, 1, 7.5, 6.5],
  [0, 76, 0, 2.4, 2.4],
];
/** Half width and height of the hull at a point along it. */
function girth(y: number) {
  const i = Math.max(1, HULL.findIndex(([, at]) => at >= y) || 1);
  const [a, b] = [HULL[i - 1], HULL[i]];
  const u = THREE.MathUtils.smoothstep(y, a[1], b[1]);
  return [a[3] + (b[3] - a[3]) * u, a[4] + (b[4] - a[4]) * u] as const;
}

/** A weather ship, three hundred years on station, and the ice that has kept its last message. */
export function createRelay() {
  const m = civilMaterials({ coat: '#2f7f86', lamp: '#ffb45e', sign: '#ffb45e' });
  const glass = new THREE.MeshPhysicalMaterial({ color: '#0b2a33', metalness: 0.4, roughness: 0.06, clearcoat: 1 });
  const model = new THREE.Group();
  model.add(
    ...hullOf(HULL, [0, 0.2, 0.42, 0.66, 0.86, 1], m, [m.plain, m.shell, m.coat, m.shell, m.plain]),
    // Bridge and observation dome.
    box(0, 40, 12, 12, 20, 7, m.shell),
    box(0, 50.4, 13, 9, 1, 3, glass),
    ellipsoid(0, 34, 17, 5.4, 5.4, 5, glass),
    ringZ(0, 34, 16.6, 5.6, 0.7, m.steel),
    // The dish that has listened to this storm, on its own mast.
    girder([0, -14, 10], [0, -14, 30], 3, m.steel, m.dark),
    cylZ(0, -14, 31, 4, 3, m.shell)
  );
  const dish = new THREE.Mesh(
    new THREE.LatheGeometry(
      Array.from({ length: 13 }, (_, i) => new THREE.Vector2(i * 1.7, (i * 1.7) ** 2 * 0.021)),
      48
    ).rotateX(Math.PI / 2),
    m.plain.clone()
  );
  (dish.material as THREE.Material).side = THREE.DoubleSide;
  const head = new THREE.Group().add(dish, ringZ(0, 0, 8.7, 20.4, 0.7, m.steel), cylZ(0, 0, 9, 0.7, 14, m.steel));
  head.add(ellipsoid(0, 0, 16.4, 1.5, 1.5, 1.5, m.steel));
  head.position.set(0, -14, 34);
  head.rotation.set(-0.5, 0.35, 0);
  model.add(head);
  for (const side of [-1, 1]) {
    model.add(girder([side * 9, -46, 0], [side * 27, -52, 0], 3.4, m.steel, m.dark));
    model.add(...thruster(side * 29, -58, 0, 6.4, m));
    const wing = solarWing(m, 14, 26, 15);
    wing.position.set(0, 14, -2);
    wing.rotation.z = side < 0 ? Math.PI : 0;
    model.add(wing, girder([side * 6, 66, 2], [side * 10, 104, 5], 1.2, m.steel, m.dark));
  }
  const root = new THREE.Group().add(filmHull(model, SCALE, 5));

  m.lamp.emissiveIntensity = 0;
  // Weathered smooth. Seen whole, a fine seam would only sparkle. The cabins are fitted below.
  for (const skin of [m.shell, m.plain, m.coat, m.steel, m.deep]) {
    skin.roughness = Math.max(0.62, skin.roughness);
    Object.assign(plateOf(skin)!, { bay: 13, depth: 0.22, ports: 0 });
  }

  /** Three rows of cabins. They wake from the stern forward. */
  const lit = { wake: { value: 0 }, flash: { value: 0 } };
  const places: THREE.Matrix4[] = [];
  const spot = new THREE.Object3D();
  for (const side of [-1, 1])
    for (let row = 0; row < 3; row++)
      for (let i = 0; i < 38; i++) {
        const y = -58 + i * 3.1;
        if ((i * 7 + row * 5) % 11 === 0) continue;
        const [w, h] = girth(y);
        const a = (row - 0.7) * 0.36;
        spot.position.set(side * (w * Math.cos(a) + 0.9), y, h * Math.sin(a) + 0.5);
        spot.rotation.set(0, side * (Math.PI / 2 - a), 0);
        spot.scale.set(0.62, 0.95, 1);
        spot.updateMatrix();
        places.push(spot.matrix.clone());
      }
  const windows = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1.5, 1.7),
    new THREE.ShaderMaterial({
      uniforms: lit,
      side: THREE.DoubleSide,
      vertexShader: `varying float along; varying vec2 q; void main(){ q=uv*2.-1.; vec4 p=instanceMatrix*vec4(position,1.);
        along=(p.y+60.)/122.; gl_Position=projectionMatrix*modelViewMatrix*p; }`,
      fragmentShader: `varying float along; varying vec2 q; uniform float wake, flash;
        void main(){ float on=smoothstep(along,along+.045,wake), first=exp(-pow((wake-along-.03)*16.,2.))*step(.001,wake);
          float pane=smoothstep(1.,.75,max(abs(q.x),abs(q.y)));
          gl_FragColor=vec4(vec3(1.,.62,.27)*pane*(.012+on*2.6+first*5.+flash*3.4),1.); }`,
    }),
    places.length
  );
  places.forEach((at, i) => windows.setMatrixAt(i, at));
  root.children[0].children[0].add(windows);

  // Ice: broken slabs clamped over the hull, longer where the wind has blown.
  const ice = new THREE.MeshPhysicalMaterial({
    color: '#6fb6dc',
    roughness: 0.07,
    metalness: 0,
    clearcoat: 1,
    clearcoatRoughness: 0.12,
    flatShading: true,
    transparent: true,
    opacity: 0.5,
    envMapIntensity: 1.7,
    specularIntensity: 1,
    emissive: '#ff9a3c',
    emissiveIntensity: 0,
  });
  const block = new THREE.IcosahedronGeometry(1, 1);
  const point = block.getAttribute('position');
  for (let i = 0; i < point.count; i++) {
    const [x, y, z] = [point.getX(i), point.getY(i), point.getZ(i)];
    // The same corner is stored once per face, so it moves by where it is.
    const k = 0.72 + 0.5 * Math.abs((Math.sin(x * 12.9 + y * 78.2 + z * 37.7) * 437.5) % 1);
    point.setXYZ(i, x * k, y * k, z * k);
  }
  const crust = new THREE.InstancedMesh(block, ice, SHARDS);
  crust.frustumCulled = false;
  const pieces = Array.from({ length: SHARDS }, (_, i) => {
    const r = (n: number) => Math.abs((Math.sin(i * 91.7 + n * 47.3) * 9631.7) % 1);
    const along = -70 + 142 * ((i * 0.618) % 1);
    const [w, h] = girth(along);
    const a = r(1) * Math.PI * 2;
    const out = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    const size = 1.5 + 6 * r(2) ** 3.4;
    return {
      at: new THREE.Vector3(Math.cos(a) * w * 0.96, along, Math.sin(a) * h * 0.96),
      out,
      size: new THREE.Vector3(size * (0.8 + r(3)), size * (0.9 + 1.4 * r(4)), size * (0.55 + 0.5 * r(5))),
      turn: new THREE.Euler(r(6) * 6, a, r(7) * 6),
      spin: r(8) - 0.5,
      late: r(9),
      drift: new THREE.Vector3(r(10) - 0.5, r(11) - 0.5, r(12) - 0.5),
    };
  });
  root.children[0].children[0].add(crust);

  const jets = [-1, 1].map((side) => {
    const jet = plume('#ffb45e', 0.52, 7);
    jet.mesh.position.set(side * 2.9, 0, 6.6);
    root.add(jet.mesh);
    return jet;
  });
  const beacon = flare('#ffa64a');
  beacon.mesh.position.set(0, 1.9, -3.4);
  root.add(beacon.mesh);

  return {
    root,
    beacon,
    /** `flash` lights every cabin at once. `wake` runs along the hull from 0 to 1. */
    light(flash: number, wake: number) {
      lit.flash.value = flash;
      lit.wake.value = wake * 1.1;
      m.lamp.emissiveIntensity = 2.8 * (flash + smooth(0, 0.3, wake));
      ice.emissiveIntensity = 0.1 * flash;
      beacon.uniforms.power.value = flash;
      beacon.mesh.visible = flash > 0.01;
    },
    burn(power: number, clock: number) {
      m.sign.emissiveIntensity = 2.2 * power;
      m.hot.emissiveIntensity = 4 * power;
      for (const { mesh, uniforms } of jets) {
        mesh.visible = power > 0.01;
        uniforms.thrust.value = power;
        uniforms.clock.value = clock;
      }
    },
    /** From 0, all ice still in place, to 1, when the last piece has gone. `tremble` shakes what is left. */
    thaw(amount: number, tremble: number, clock: number) {
      pieces.forEach(({ at, out, size, turn, spin, late, drift }, i) => {
        const free = Math.max(0, amount * 1.35 - late * 0.35);
        const shiver = tremble * 0.35 * Math.sin(clock * 61 + i * 2.4);
        spot.position
          .copy(at)
          .addScaledVector(out, shiver + 95 * free ** 1.25)
          .addScaledVector(drift, 80 * free);
        spot.position.z -= 30 * free * free;
        spot.rotation.set(turn.x + spin * free * 9, turn.y + spin * free * 6, turn.z);
        spot.scale.copy(size).multiplyScalar(1 - 0.75 * Math.min(1, free));
        spot.updateMatrix();
        crust.setMatrixAt(i, spot.matrix);
      });
      crust.instanceMatrix.needsUpdate = true;
      crust.visible = amount < 1;
    },
  };
}
