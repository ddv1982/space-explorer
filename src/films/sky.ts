import * as THREE from 'three';
import { screenPass } from './stage';

export const NOISE = /* glsl */ `
float h31(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float n3(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
    mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+1.),f.x),f.y),f.z); }
float fbm3(vec3 p){ float a=.5,s=0.; for(int i=0;i<6;i++){ s+=a*n3(p); p=p*2.03+17.1; a*=.5; } return s; }`;

/** Stars of one size and colour range per cell of a grid on the sky. Needs a `pixel` uniform. */
export const STARS = /* glsl */ `
vec3 h33(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.xxy+p.yxx)*p.zyx); }
vec3 field(vec3 d, float grid, float chance){
  vec3 p=d*grid, cell=floor(p), sum=vec3(0.);
  vec3 h=h33(cell); if(h.x>chance) return sum;
  vec3 s=normalize(cell+.25+.5*h33(cell+7.));
  float r=length(d-s)/max(pixel,.00035); float m=pow(fract(h.x/chance*7.7),7.);
  return mix(vec3(1.,.72,.5),vec3(.6,.78,1.),h.y)*(.05+2.6*m)*exp(-r*r*(.9-.55*m));
}`;

/** Dust clouds never move, so paint them once into a panorama. */
function paintNebula(renderer: THREE.WebGLRenderer) {
  const target = new THREE.WebGLRenderTarget(1536, 768, { type: THREE.HalfFloatType, depthBuffer: false });
  target.texture.wrapS = THREE.RepeatWrapping;
  const pass = screenPass(
    /* glsl */ `varying vec2 at; ${NOISE}
    void main(){
      float lon=at.x*6.28318, lat=(at.y-.5)*3.14159;
      vec3 d=vec3(cos(lat)*cos(lon),sin(lat),cos(lat)*sin(lon));
      vec3 w=vec3(fbm3(d*2.1+4.),fbm3(d*2.1+31.),fbm3(d*2.1+77.));
      float a=fbm3(d*2.6+w*2.2), b=fbm3(d*4.4-w*1.8+9.);
      float off=dot(d,normalize(vec3(.35,.86,.3)))*2.3+(a-.5)*1.1, band=exp(-off*off);
      float dust=smoothstep(.42,.78,a)*band, vein=smoothstep(.5,.74,b)*band;
      gl_FragColor=vec4(dust,vein,smoothstep(.45,.7,fbm3(d*7.+w*3.))*band,1.);
    }`,
    {}
  );
  pass.draw(renderer, target);
  renderer.setRenderTarget(null);
  pass.material.dispose();
  return target;
}

/** Stars, dust and a sun behind everything else. */
export function createSky(renderer: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera, sun: THREE.Vector3) {
  const nebula = paintNebula(renderer);
  const uniforms = {
    nebula: { value: nebula.texture },
    unproject: { value: new THREE.Matrix4() },
    sun: { value: sun },
    sunColour: { value: new THREE.Color(1, 0.72, 0.42) },
    dust: { value: new THREE.Color(0.05, 0.1, 0.2) },
    vein: { value: new THREE.Color(0.1, 0.32, 0.36) },
    stars: { value: 1 },
    pixel: { value: 0.001 },
  };
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      uniforms,
      depthTest: false,
      depthWrite: false,
      vertexShader: `uniform mat4 unproject; varying vec3 ray;
        void main(){ vec4 p=unproject*vec4(position.xy,1.,1.); ray=p.xyz/p.w; gl_Position=vec4(position.xy,1.,1.); }`,
      fragmentShader: /* glsl */ `
        varying vec3 ray; uniform sampler2D nebula; uniform vec3 sun, sunColour, dust, vein; uniform float stars, pixel;
        ${STARS}
        void main(){
          vec3 d=normalize(ray);
          vec3 n=texture2D(nebula,vec2(atan(d.z,d.x)/6.28318,asin(clamp(d.y,-1.,1.))/3.14159+.5)).rgb;
          vec3 c=vec3(.0016,.0026,.0056)+dust*n.r*(1.-.6*n.b)+vein*n.g*n.g*(.3+n.r);
          c+=stars*(field(d,38.,.09)*1.3+field(d,95.,.07)*.6+field(d,190.,.07)*.3)*(1.+n.r*2.5)*(1.-.7*n.b);
          float s=max(0.,dot(d,sun));
          c+=sunColour*(pow(s,9000.)*160.+pow(s,900.)*2.2+pow(s,60.)*.22+pow(s,8.)*.035);
          gl_FragColor=vec4(c,1.);
        }`,
    })
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  const turn = new THREE.Matrix4();
  return {
    mesh,
    uniforms,
    nebula: nebula.texture,
    update(height: number) {
      uniforms.unproject.value.multiplyMatrices(
        turn.extractRotation(camera.matrixWorld),
        camera.projectionMatrixInverse
      );
      uniforms.pixel.value = (THREE.MathUtils.degToRad(camera.fov) / height) * 1.0;
    },
    dispose: () => nebula.dispose(),
  };
}

/** What polished panels reflect: a low sun, a lit horizon and cold space above. */
export function reflections(
  renderer: THREE.WebGLRenderer,
  sun: THREE.Vector3,
  { warm, limb, below }: Record<'warm' | 'limb' | 'below', THREE.Color>
) {
  const width = 256,
    height = 128;
  const pixels = new Float32Array(width * height * 4);
  const d = new THREE.Vector3();
  for (let y = 0; y < height; y++) {
    const lat = ((y + 0.5) / height - 0.5) * Math.PI;
    for (let x = 0; x < width; x++) {
      const lon = ((x + 0.5) / width - 0.5) * Math.PI * 2;
      d.set(Math.cos(lon) * Math.cos(lat), Math.sin(lat), Math.sin(lon) * Math.cos(lat));
      const s = Math.max(0, d.dot(sun));
      const star = 46 * s ** 420 + 1.5 * s ** 12;
      const horizon = Math.exp(-Math.abs(d.y + 0.06) * 13) * (0.4 + 0.9 * s);
      const ground = Math.max(0, -d.y);
      for (const [i, key] of (['r', 'g', 'b'] as const).entries())
        pixels[(y * width + x) * 4 + i] =
          0.018 + 0.02 * i + star * warm[key] + horizon * limb[key] + ground * below[key];
      pixels[(y * width + x) * 4 + 3] = 1;
    }
  }
  const panorama = new THREE.DataTexture(pixels, width, height, THREE.RGBAFormat, THREE.FloatType);
  panorama.mapping = THREE.EquirectangularReflectionMapping;
  panorama.needsUpdate = true;
  const generator = new THREE.PMREMGenerator(renderer);
  const map = generator.fromEquirectangular(panorama);
  panorama.dispose();
  generator.dispose();
  return map;
}
