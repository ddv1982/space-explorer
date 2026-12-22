import * as THREE from 'three';
import { plated, plateOf } from '../shipyard/plating';

/**
 * Turns a shipyard model into a film ship: one mesh per material instead of hundreds of parts,
 * with panel detail that holds up close to the camera. Nose along −Z, top along +Y.
 */
export function filmHull(model: THREE.Object3D, scale: number, bay = 2.3) {
  // Films burn a real plume where the sheets paint a flame.
  for (let flame; (flame = model.getObjectByName('flame'));) flame.removeFromParent();
  model.updateMatrixWorld(true);
  const groups = new Map<THREE.Material, { position: number[]; normal: number[] }>();
  const p = new THREE.Vector3();
  const normals = new THREE.Matrix3();
  model.traverse((part) => {
    if (!(part instanceof THREE.Mesh)) return;
    const source = part.geometry as THREE.BufferGeometry;
    const flat = source.index ? source.toNonIndexed() : source;
    const material = part.material as THREE.Material;
    let group = groups.get(material);
    if (!group) groups.set(material, (group = { position: [], normal: [] }));
    const position = flat.getAttribute('position');
    const normal = flat.getAttribute('normal');
    normals.getNormalMatrix(part.matrixWorld);
    // A mirrored part turns its triangles inside out.
    const order = part.matrixWorld.determinant() < 0 ? [0, 2, 1] : [0, 1, 2];
    for (let i = 0; i < position.count; i += 3)
      for (const k of order) {
        p.fromBufferAttribute(position, i + k).applyMatrix4(part.matrixWorld);
        group.position.push(p.x, p.y, p.z);
        p.fromBufferAttribute(normal, i + k)
          .applyMatrix3(normals)
          .normalize();
        group.normal.push(p.x, p.y, p.z);
      }
    if (flat !== source) flat.dispose();
    source.dispose();
  });
  const body = new THREE.Group();
  for (const [material, { position, normal }] of groups) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
    if (material instanceof THREE.MeshStandardMaterial) {
      const lit = material.emissiveIntensity > 0.3 && material.emissive.getHex() !== 0;
      const glass = material.roughness < 0.12;
      if (!lit && !glass && !material.userData.skin && !plateOf(material))
        plated(material, { bay, wear: 0.34, depth: 0.55, calm: 0.4 });
    }
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = mesh.receiveShadow = true;
    body.add(mesh);
  }
  body.rotation.x = -Math.PI / 2;
  body.scale.setScalar(scale);
  return new THREE.Group().add(body);
}

/** Light adds colour without covering what is behind it. */
export const GLOW = {
  transparent: true,
  depthWrite: false,
  blending: THREE.CustomBlending,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneFactor,
  blendSrcAlpha: THREE.ZeroFactor,
  blendDstAlpha: THREE.OneFactor,
} as const;

/** Exhaust seen from any side: bright where the line of sight runs through more of it. */
export function plume(colour: THREE.ColorRepresentation, radius: number, length: number) {
  const profile = Array.from({ length: 25 }, (_, i) => {
    const u = i / 24;
    return new THREE.Vector2(radius * (1 - u) ** 0.62 * (1 + 0.35 * Math.sin(u * 3.1)), u * length);
  });
  const uniforms = {
    colour: { value: new THREE.Color(colour) },
    thrust: { value: 1 },
    clock: { value: 0 },
    reach: { value: length },
  };
  const mesh = new THREE.Mesh(
    new THREE.LatheGeometry(profile, 28).rotateX(Math.PI / 2),
    new THREE.ShaderMaterial({
      uniforms,
      ...GLOW,
      vertexShader: `uniform float thrust; varying vec3 n, v; varying float u; uniform float reach;
        void main(){ vec3 p=position; u=p.z/reach; p.z*=.25+.75*thrust; p.xy*=.7+.3*thrust;
          vec4 e=modelViewMatrix*vec4(p,1.); v=normalize(-e.xyz); n=normalize(normalMatrix*normal); gl_Position=projectionMatrix*e; }`,
      fragmentShader: `varying vec3 n, v; varying float u; uniform vec3 colour; uniform float thrust, clock;
        void main(){ float left=1.-u; if(left<.01) discard; // The tip has no surface normal.
          float core=pow(abs(dot(normalize(n),normalize(v))),1.7);
          float beat=.86+.14*sin(u*34.-clock*60.)+.06*sin(clock*91.);
          float a=core*pow(left,1.5)*beat*thrust;
          gl_FragColor=vec4((colour*2.6+vec3(1.)*pow(core,3.)*pow(left,5.)*5.)*a,0.); }`,
    })
  );
  return { mesh, uniforms };
}

/** A light with a soft core, a halo and a thin cross. Size is in world units. */
export function flare(colour: THREE.ColorRepresentation) {
  const uniforms = {
    colour: { value: new THREE.Color(colour) },
    power: { value: 1 },
    size: { value: 1 },
    streak: { value: 1 },
  };
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      uniforms,
      ...GLOW,
      vertexShader: `uniform float size; varying vec2 q;
        void main(){ q=position.xy; vec4 e=modelViewMatrix*vec4(0.,0.,0.,1.); e.xy+=q*size; gl_Position=projectionMatrix*e; }`,
      fragmentShader: `varying vec2 q; uniform vec3 colour; uniform float power, streak;
        void main(){ float r=length(q), edge=(1.-smoothstep(.2,1.,r));
          float core=exp(-r*r*900.)*26.+exp(-r*26.)*3.+exp(-r*7.)*.22;
          float ray=exp(-abs(q.y)*150.)*exp(-abs(q.x)*4.2)*1.3+exp(-abs(q.x)*190.)*exp(-abs(q.y)*8.)*.7;
          gl_FragColor=vec4((colour*(core+ray*streak)+vec3(1.)*exp(-r*r*1500.)*18.)*edge*power,0.); }`,
    })
  );
  mesh.frustumCulled = false;
  return { mesh, uniforms };
}

/** The message itself: thin rings of light opening out from its source, one per beat. */
export function signalRings() {
  const uniforms = { power: { value: 0 }, size: { value: 1 } };
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      uniforms,
      ...GLOW,
      vertexShader: `uniform float size; varying vec2 q;
        void main(){ q=position.xy; vec4 e=modelViewMatrix*vec4(0.,0.,0.,1.); e.xy+=q*size; gl_Position=projectionMatrix*e; }`,
      fragmentShader: `varying vec2 q; uniform float power;
        void main(){ float r=length(q), a=0.;
          for(int i=0;i<3;i++){ float d=r-(.9-float(i)*.13); a+=(exp(-d*d*(d>0.?90000.:2600.))+.10*exp(-abs(d)*22.))*(1.-.27*float(i)); }
          gl_FragColor=vec4(vec3(1.,.6,.27)*a*(1.-smoothstep(.95,1.,r))*power,0.); }`,
    })
  );
  mesh.frustumCulled = false;
  return { mesh, uniforms };
}
