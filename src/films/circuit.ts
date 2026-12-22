import * as THREE from 'three';
import { flare } from './hulls';

/** The fourteen worlds in the order of the voyage, in the colours the pilot knows them by. */
const WORLDS = [
  '#4f8fd0',
  '#8fd6e8',
  '#d0562c',
  '#c8923e',
  '#2fb39a',
  '#8b93a5',
  '#8a5ad0',
  '#5b5688',
  '#e0a83c',
  '#d8d2ff',
  '#7ac46a',
  '#5fc8e0',
  '#46a884',
  '#ffe0a0',
] as const;
const CIRCUIT = 30;

/** A small world: weather in bands or continents, a day side and a thin bright air. */
const world = (colour: string, seed: number, sun: THREE.Vector3) =>
  new THREE.ShaderMaterial({
    uniforms: {
      tint: { value: new THREE.Color(colour) },
      seed: { value: seed * 7.31 },
      // Every third world is a giant with bands of cloud.
      bands: { value: seed % 3 === 1 ? 1 : 0 },
      sun: { value: sun },
    },
    vertexShader: `varying vec3 p, n, v; void main(){ p=normalize(position); n=normalize(mat3(modelMatrix)*normal);
      vec4 w=modelMatrix*vec4(position,1.); v=normalize(cameraPosition-w.xyz); gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `varying vec3 p, n, v; uniform vec3 tint, sun; uniform float seed, bands;
      float h(vec3 q){ q=fract(q*.1031); q+=dot(q,q.zyx+31.32); return fract((q.x+q.y)*q.z); }
      float noise(vec3 q){ vec3 i=floor(q), f=fract(q); f=f*f*(3.-2.*f);
        return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),
                   mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z); }
      float fbm(vec3 q){ float s=0., a=.5; for(int i=0;i<5;i++){ s+=a*noise(q); q=q*2.07+3.1; a*=.5; } return s; }
      void main(){
        vec3 q=p*2.4+seed+40.; float warp=fbm(q);
        float land=mix(smoothstep(.44,.6,fbm(q+warp*1.6)),.5+.5*sin(p.y*17.+warp*5.),bands);
        float cloud=smoothstep(.52,.74,fbm(p*vec3(3.,5.5,3.)+seed+60.+warp*2.));
        vec3 c=mix(tint*tint*.42,tint*1.05,land); c=mix(c,vec3(.92,.94,1.)*(.55+.45*tint),cloud*.6);
        float day=dot(n,sun), lit=smoothstep(-.12,.75,day), rim=pow(max(0.,1.-max(0.,dot(n,v))),3.2);
        gl_FragColor=vec4(c*(lit*2.1+.035)+mix(tint,vec3(1.),.35)*rim*(smoothstep(-.4,.6,day)*1.5+.05),1.); }`,
  });

/** Fourteen lights in a single circuit. The line between them is drawn one world at a time. */
export function createCircuit(sun: THREE.Vector3) {
  const root = new THREE.Group();
  const worlds = WORLDS.map((colour, i) => {
    const a = (i / WORLDS.length) * Math.PI * 2 - Math.PI / 2;
    const globe = new THREE.Mesh(new THREE.SphereGeometry(1.25 + ((i * 5) % 4) * 0.28, 48, 24), world(colour, i, sun));
    globe.position.set(Math.cos(a) * CIRCUIT, Math.sin(i * 2.1) * 1.4, Math.sin(a) * CIRCUIT);
    const light = flare(new THREE.Color(colour).lerp(new THREE.Color('#fff2d8'), 0.55));
    light.uniforms.size.value = 6.5;
    light.uniforms.streak.value = 0.7;
    light.mesh.position.copy(globe.position).add(new THREE.Vector3(0, 2.2, 0));
    root.add(globe, light.mesh);
    return { globe, light };
  });
  const path = new THREE.CatmullRomCurve3(
    worlds.map(({ light }) => light.mesh.position.clone()),
    true
  );
  const uniforms = { drawn: { value: 0 }, clock: { value: 0 } };
  const line = new THREE.Mesh(
    new THREE.TubeGeometry(path, 420, 0.055, 6, true),
    new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader:
        'varying float u; void main(){ u=uv.x; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying float u; uniform float drawn, clock;
        void main(){ float head=exp(-max(0.,drawn-u)*60.), pulse=pow(max(0.,.5+.5*sin((u*14.-clock*.9)*6.28318)),12.);
          gl_FragColor=vec4(vec3(1.,.78,.42)*step(u,drawn)*(.8+4.*head*step(drawn,.999)+1.8*pulse),1.); }`,
    })
  );
  root.add(line);
  return {
    root,
    worlds,
    /** `drawn` runs 0–1 around the circuit. `dark` counts worlds that have lost their light again. */
    draw(drawn: number, clock: number, dark = 0) {
      uniforms.drawn.value = drawn * (1 - dark * 0.6);
      uniforms.clock.value = clock;
      worlds.forEach(({ light }, i) => {
        const at = i / WORLDS.length;
        const on = Math.min(1, Math.max(0, (drawn - at) * 22));
        const beat = Math.max(0, Math.cos((clock * 0.9 - at * 14) * 0.449)) ** 40;
        light.uniforms.power.value =
          on * (0.34 + 0.4 * beat + 0.9 * Math.exp(-Math.max(0, drawn - at) * 40)) * (1 - dark);
      });
    },
  };
}
