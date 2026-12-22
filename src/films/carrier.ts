import * as THREE from 'three';
import { plated } from '../shipyard/plating';
import { createSeededRandom } from '../utils/seededRandom';
import { flare, plume } from './hulls';

/** z, half width, deck height, belly depth, width of the flat belly. Bow at −z. */
const STATIONS = [
  [-74, 2.2, 1.4, -1.6, 1],
  [-70, 5.4, 2.4, -3.2, 3],
  [-52, 10.5, 4.2, -5.6, 7],
  [-30, 14, 5, -7, 9.5],
  [4, 16, 5.4, -7.6, 10.5],
  [34, 17.5, 6, -7.4, 10.5],
  [54, 15.5, 6.4, -6, 9],
  [64, 11.5, 5, -4, 7],
] as const;

const between = (z: number) => {
  let i = 0;
  while (i < STATIONS.length - 2 && z > STATIONS[i + 1]![0]) i++;
  const a = STATIONS[i]!,
    b = STATIONS[i + 1]!;
  const u = Math.min(1, Math.max(0, (z - a[0]) / (b[0] - a[0])));
  return a.map((v, k) => v + (b[k]! - v) * u) as [number, number, number, number, number];
};

function shell() {
  const rings = STATIONS.map(([z, wide, top, low, flat]) =>
    [
      [-flat, low],
      [-wide * 0.96, low * 0.38],
      [-wide, 0.4],
      [-wide * 0.8, top],
      [wide * 0.8, top],
      [wide, 0.4],
      [wide * 0.96, low * 0.38],
      [flat, low],
    ].map(([x, y]) => new THREE.Vector3(x, y, z))
  );
  const points: THREE.Vector3[] = [];
  const quad = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3) =>
    points.push(a, b, c, a, c, d);
  for (let i = 0; i < rings.length - 1; i++)
    for (let k = 0; k < 8; k++)
      quad(rings[i]![k]!, rings[i + 1]![k]!, rings[i + 1]![(k + 1) % 8]!, rings[i]![(k + 1) % 8]!);
  for (const [ring, flip] of [
    [rings[0]!, true],
    [rings[rings.length - 1]!, false],
  ] as const)
    for (let k = 1; k < 7; k++)
      points.push(...(flip ? [ring[0]!, ring[k]!, ring[k + 1]!] : [ring[0]!, ring[k + 1]!, ring[k]!]));
  const geometry = new THREE.BufferGeometry().setFromPoints(points);
  geometry.computeVertexNormals();
  return geometry;
}

const FLEET = 40;
/** The three that came home. */
const HOME = new Set([20, 26, 34]);

/**
 * Veyra's flagship. Built for the camera to pass under: machinery along the belly, lit decks down each side,
 * an open dock and forty lamps, one for each ship she sent into the Veil.
 */
export function createCarrier() {
  const random = createSeededRandom('veyra flagship');
  const root = new THREE.Group();
  const steel = (color: string, metalness: number, roughness: number, bay: number) =>
    plated(new THREE.MeshStandardMaterial({ color, metalness, roughness }), { bay, wear: 0.5, depth: 0.5, calm: 0.35 });
  const hull = steel('#5d6674', 0.45, 0.46, 5);
  const armour = steel('#3c4450', 0.5, 0.42, 3.4);
  const trim = steel('#a8762f', 0.55, 0.36, 4);
  const dark = new THREE.MeshStandardMaterial({ color: '#12161d', metalness: 0.5, roughness: 0.6 });
  root.add(new THREE.Mesh(shell(), hull));

  const dummy = new THREE.Object3D();
  /** Thousands of parts, one draw call each kind. */
  function scatter(
    material: THREE.Material,
    places: [x: number, y: number, z: number, w: number, h: number, d: number][]
  ) {
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), material, places.length);
    places.forEach(([x, y, z, w, h, d], i) => {
      dummy.position.set(x, y, z);
      dummy.scale.set(w, h, d);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    root.add(mesh);
    return mesh;
  }
  const machinery: Parameters<typeof scatter>[1] = [],
    plates: typeof machinery = [],
    beams: typeof machinery = [],
    ports: typeof machinery = [],
    blind: typeof machinery = [];
  // The dock runs along the keel, so the belly parts leave it open.
  const DOCK = [-20, 22, 4.6] as const;
  for (let z = -66; z < 62; z += 1.7) {
    const [, wide, top, low, flat] = between(z);
    for (let x = -flat; x < flat; x += 1.5) {
      if (z > DOCK[0] - 2 && z < DOCK[1] + 2 && Math.abs(x + 0.7) < DOCK[2] + 1) continue;
      const roll = random();
      if (roll < 0.42) continue;
      const tall = 0.15 + random() ** 3 * 1.5;
      (roll > 0.8 ? plates : machinery).push([
        x + random() * 0.6,
        low - tall / 2 + 0.05,
        z + random() * 0.8,
        0.4 + random() * 1.5,
        tall,
        0.5 + random() * 2.3,
      ]);
    }
    // Decks: three rows of lit rooms each side.
    for (const side of [-1, 1]) {
      for (const [level, chance] of [
        [0.24, 0.6],
        [0.44, 0.42],
        [0.66, 0.55],
      ] as const)
        for (let k = 0; k < 2; k++) {
          const y = 0.4 + (top - 0.4) * level;
          const x = side * (wide - wide * 0.2 * level + 0.03);
          (random() < chance ? ports : blind).push([x, y, z + k * 0.85, 0.1, 0.24, 0.5]);
        }
      if (random() > 0.35) {
        const y = low * (0.1 + random() * 0.22);
        beams.push([side * wide * 0.985, y, z, 0.5 + random() * 0.9, 0.3 + random() * 0.7, 1 + random() * 3]);
      }
    }
    if (random() > 0.3) {
      const x = (random() - 0.5) * wide * 1.4;
      plates.push([x, top + 0.2, z, 1 + random() * 3, 0.4 + random() * 0.6, 1 + random() * 2.4]);
    }
  }
  // Frames cross the belly every few metres and give the pass its beat.
  for (let z = -60; z < 62; z += 7.4) {
    const [, wide, , low, flat] = between(z);
    if (z < DOCK[0] - 2 || z > DOCK[1] + 2) beams.push([0, low - 0.35, z, flat * 2, 0.9, 0.7]);
    for (const side of [-1, 1]) beams.push([side * wide, 0.4, z, 1.1, 1.8, 1]);
  }
  for (const side of [-1, 1])
    beams.push([side * (DOCK[2] + 0.7), -8.1, (DOCK[0] + DOCK[1]) / 2, 0.9, 1.3, DOCK[1] - DOCK[0] + 3]);
  scatter(armour, machinery);
  scatter(hull, plates);
  scatter(trim, beams);
  scatter(dark, blind);
  const rooms = scatter(new THREE.MeshBasicMaterial({ color: '#ffffff' }), ports);
  const lit = new THREE.Color();
  ports.forEach((_, i) => {
    const cool = random() > 0.8;
    rooms.setColorAt(i, lit.set(cool ? '#9fd4ff' : '#ffb866').multiplyScalar(0.5 + random() * 1.9));
  });

  // Dock: a bright floor seen from below, ribs across it, doors folded to the sides.
  const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffbe74').multiplyScalar(2.1) });
  const long = DOCK[1] - DOCK[0];
  const floor = new THREE.Mesh(new THREE.BoxGeometry(DOCK[2] * 2, 0.4, long), glow);
  floor.position.set(0, -7.5, 1);
  root.add(floor);
  scatter(
    dark,
    Array.from({ length: 15 }, (_, i) => [0, -7.95, DOCK[0] + 1.6 + i * 2.8, DOCK[2] * 2, 0.4, 0.55])
  );
  scatter(armour, [
    [-DOCK[2] * 0.5, -7.85, 1, 0.3, 0.3, long],
    [DOCK[2] * 0.5, -7.85, 1, 0.3, 0.3, long],
  ]);
  const dock = new THREE.PointLight('#ffb468', 0, 70, 1.4);
  dock.position.set(0, -13, 1);

  // Tower, with the bridge across its brow.
  const tower = new THREE.Group();
  tower.position.set(0, 6, 40);
  for (const [w, h, d, y, z, skin] of [
    [13, 5, 18, 2, 0, hull],
    [10, 4, 13, 6, 1.5, armour],
    [14.5, 2.4, 6, 8.8, -1, hull],
    [3, 5, 4, 12, 3, armour],
  ] as const) {
    const block = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), skin);
    block.position.set(0, y, z);
    tower.add(block);
  }
  const brow = new THREE.Mesh(new THREE.BoxGeometry(12.6, 0.7, 0.2), glow);
  brow.position.set(0, 9, -4.1);
  tower.add(brow);
  root.add(tower);

  // Forty lamps under the deck edge, twenty a side.
  const lampAt = Array.from({ length: FLEET }, (_, i) => {
    const z = -52 + Math.floor(i / 2) * 4.7;
    const [, wide] = between(z);
    return new THREE.Vector3((i % 2 ? 1 : -1) * (wide + 0.62), 0.55, z);
  });
  const lamps = lampAt.map((at) => {
    const lamp = flare('#ff9a45');
    lamp.uniforms.size.value = 3.6;
    lamp.uniforms.streak.value = 0.3;
    lamp.mesh.position.copy(at);
    root.add(lamp.mesh);
    return lamp;
  });

  const jets = [-1, 0, 1].map((side) => {
    const bell = new THREE.Mesh(new THREE.CylinderGeometry(3.1, 2.3, 4, 32, 1, true), dark);
    bell.rotation.x = Math.PI / 2;
    bell.position.set(side * 7.2, 0.4, 65);
    const jet = plume('#ff8f3e', 2.5, 34);
    jet.mesh.position.set(side * 7.2, 0.4, 66);
    root.add(bell, jet.mesh);
    return jet;
  });
  root.add(dock);
  return {
    root,
    /** `gone` runs 0–1 while the lamps of the lost ships go out, bow to stern. */
    update(clock: number, gone: number, door: number) {
      lamps.forEach(({ uniforms }, i) => {
        const order = ((i * 17) % FLEET) / FLEET;
        const out = HOME.has(i) ? 0 : Math.min(1, Math.max(0, (gone * 1.12 - order) * 14));
        // Each one flares a little before it dies.
        const flicker = out > 0 && out < 1 ? 1.6 + 0.8 * Math.sin(clock * 70 + i) : 1;
        uniforms.power.value = (1 - out) * flicker * (0.55 + 0.05 * Math.sin(clock * 1.4 + i));
      });
      for (const { uniforms } of jets) {
        uniforms.thrust.value = 0.8;
        uniforms.clock.value = clock * 0.3;
      }
      dock.intensity = 620 * door;
      glow.color.set('#ffbe74').multiplyScalar(0.25 + 1.9 * door);
    },
  };
}

/** One window of the bridge at night, from outside. Somebody small stands beside somebody tall. */
export function createBridgeWindow() {
  const root = new THREE.Group();
  const wall = plated(new THREE.MeshStandardMaterial({ color: '#46505e', metalness: 0.5, roughness: 0.42 }), {
    bay: 1.7,
    wear: 0.45,
    depth: 0.6,
    calm: 0.3,
  });
  const frame = new THREE.MeshStandardMaterial({ color: '#202730', metalness: 0.7, roughness: 0.34 });
  const slab = (x: number, y: number, z: number, w: number, h: number, d: number, skin: THREE.Material) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), skin);
    mesh.position.set(x, y, z);
    root.add(mesh);
    return mesh;
  };
  slab(0, 3.4, 0, 22, 4.4, 1.2, wall);
  slab(0, -3.3, 0, 22, 4.4, 1.2, wall);
  slab(-7.6, 0, 0, 7.6, 3, 1.2, wall);
  slab(7.6, 0, 0, 7.6, 3, 1.2, wall);
  for (const x of [-3.7, 3.7]) slab(x, 0, 0.5, 0.36, 2.7, 0.8, frame);
  for (const y of [-1.18, 1.26]) slab(0, y, 0.55, 7.7, 0.3, 0.9, frame);
  for (const x of [-1.3, 1.3]) slab(x, 0, 0.4, 0.13, 2.5, 0.3, frame);
  // Brow and sill lamps outside, and a rail across the gallery.
  slab(0, 1.75, 1, 9.4, 0.34, 1.3, wall);
  for (const x of [-9, -6.2, 6.2, 9])
    slab(x, 2.9, 0.7, 0.7, 0.16, 0.16, new THREE.MeshBasicMaterial({ color: '#ff9b48' }));
  const uniforms = { glow: { value: 1 }, small: { value: 1 }, clock: { value: 0 } };
  const room = new THREE.Mesh(
    new THREE.PlaneGeometry(7.4, 2.5),
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader:
        'varying vec2 q; void main(){ q=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: /* glsl */ `varying vec2 q; uniform float glow, small, clock;
        float ball(vec2 p, vec2 c, vec2 r){ return length((p-c)/r)-1.; }
        float blend(float a, float b, float k){ float h=max(k-abs(a-b),0.)/k; return min(a,b)-h*h*k*.25; }
        float person(vec2 p, float s){ p/=s;
          float head=ball(p,vec2(0.,.9),vec2(.118,.15))*.13;
          float neck=max(abs(p.x)-.045,abs(p.y-.72)-.12);
          float shoulders=ball(p,vec2(0.,.45),vec2(.285,.19))*.2;
          float coat=max(abs(p.x)-mix(.2,.27,(1.-smoothstep(-.5,.3,p.y))),p.y-.45);
          return blend(blend(shoulders,coat,.1),blend(head,neck,.05),.09)*s; }
        float limb(vec2 p, vec2 a, vec2 b, float r){ vec2 d=b-a; return length(p-a-d*clamp(dot(p-a,d)/dot(d,d),0.,1.))-r; }
        void main(){
          float lamp=exp(-length((q-vec2(1.9,.5))*vec2(.62,1.))*1.15);
          vec3 c=mix(vec3(.42,.14,.035),vec3(1.9,1.02,.42),lamp)*(.8+.2*smoothstep(-1.2,1.,q.y));
          // Shelves and a door at the back of the room.
          float back=step(.93,fract(q.y*1.7+.2))*step(q.x,-1.6)+step(abs(q.x-3.05),.42)*step(q.y,.72);
          c*=1.-.4*back;
          float sway=.012*sin(clock*.8);
          float tall=person(q-vec2(-.42+sway,-.92),1.5);
          float child=person(q-vec2(.36+sway*.5,-1.12),.98);
          // An arm around the smaller one.
          tall=blend(tall,blend(limb(q,vec2(-.1+sway,-.3),vec2(.06,-.62),.095),limb(q,vec2(.06,-.62),vec2(.4,-.6),.07),.08),.06);
          // Hair, tied back.
          child=min(child,limb(q,vec2(.44,-.2),vec2(.56,-.42),.045));
          float a=(1.-smoothstep(-.02,.02,tall)), b=(1.-smoothstep(-.02,.02,child))*small;
          float edge=exp(-abs(tall)*22.)*smoothstep(-.6,.1,q.x)+exp(-abs(child)*24.)*small*smoothstep(.2,.7,q.x);
          c=mix(c,vec3(.018,.012,.016),max(a,b)); c+=vec3(1.1,.5,.18)*edge*max(a,b)*.8;
          gl_FragColor=vec4(c*glow,1.);
        }`,
    })
  );
  room.position.z = 0.05;
  const spill = new THREE.PointLight('#ff9d4a', 7, 16, 1.5);
  spill.position.set(0.6, 0, 2.4);
  root.add(room, spill);
  return { root, uniforms, spill };
}
