import * as THREE from 'three';
import { NOISE } from './sky';

/** A star close enough to have weather. `heat` 1 is a steady burn; `fall` 0–1 is its last second. */
export function createStar(radius: number, core: THREE.ColorRepresentation, edge: THREE.ColorRepresentation) {
  const uniforms = {
    core: { value: new THREE.Color(core) },
    edge: { value: new THREE.Color(edge) },
    heat: { value: 1 },
    fall: { value: 0 },
    clock: { value: 0 },
  };
  const surface = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 96, 64),
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader: `varying vec3 p, n, v; void main(){ p=normalize(position); vec4 e=modelViewMatrix*vec4(position,1.);
        n=normalize(normalMatrix*normal); v=normalize(-e.xyz); gl_Position=projectionMatrix*e; }`,
      fragmentShader: /* glsl */ `varying vec3 p, n, v; uniform vec3 core, edge; uniform float heat, fall, clock; ${NOISE}
        void main(){
          float t=clock*.05; vec3 w=vec3(fbm3(p*3.+t),fbm3(p*3.-t+9.),fbm3(p*3.+23.))-.5;
          float cell=fbm3(p*9.+w*3.+t), fine=n3(p*60.+w*20.), spot=smoothstep(.58,.74,fbm3(p*4.+w*2.+40.));
          float face=max(0.,dot(normalize(n),normalize(v)));
          float hot=smoothstep(.3,.72,cell)*(.75+.25*fine)*(1.-.8*spot);
          vec3 c=mix(edge*.55,core*2.4,hot*(.35+.65*face));
          c+=edge*pow(max(0.,1.-face),3.)*2.2;
          gl_FragColor=vec4(c*heat*(1.+fall*3.),1.);
        }`,
    })
  );
  const corona = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      uniforms: { ...uniforms, size: { value: radius * 4.2 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `uniform float size; varying vec2 q; void main(){ q=position.xy*4.2;
        vec4 e=modelViewMatrix*vec4(0.,0.,0.,1.); e.xy+=position.xy*size*length(modelMatrix[0].xyz); gl_Position=projectionMatrix*e; }`,
      fragmentShader: /* glsl */ `varying vec2 q; uniform vec3 core, edge; uniform float heat, clock; ${NOISE}
        void main(){ float r=length(q); if(r<.9||r>4.2) discard;
          vec2 d=q/r; float ray=fbm3(vec3(d*3.2,clock*.03)), thread=fbm3(vec3(d*17.,r*.7-clock*.05));
          float a=exp(-(r-1.)*(2.6-1.9*ray))*(.35+.9*thread)*(1.-smoothstep(2.6,4.2,r));
          gl_FragColor=vec4(mix(edge,core,exp(-(r-1.)*3.))*a*heat*1.5,1.); }`,
    })
  );
  corona.frustumCulled = false;
  return { root: new THREE.Group().add(surface, corona), uniforms };
}
