import * as THREE from 'three';
import { STARS } from './sky';

/** Clear width and spacing of the folds, in film units. */
export const FOLD = { mouth: 8.5, step: 27, count: 7 };
const COLOURS = ['#8f7dff', '#5aa8ff', '#e08bff', '#59e0d8', '#ff9ac0', '#ffc27a', '#fff0c8'] as const;

/** One lip of space. It curls away from its rim, so the next is always seen through it. */
function lip(seed: number) {
  const around = 200,
    out = 30;
  const at: number[] = [],
    uv: number[] = [],
    index: number[] = [];
  for (let j = 0; j <= out; j++) {
    const s = j / out;
    for (let i = 0; i <= around; i++) {
      const a = (i / around) * Math.PI * 2;
      const petal = Math.sin(a * 3 + seed * 1.7) * 0.13 + Math.sin(a * 5 - seed * 2.3) * 0.05 + Math.sin(a * 2) * 0.08;
      const r = FOLD.mouth * (1 + petal) * (1 + 0.1 * s + 3.4 * s ** 2.2);
      const ruffle = Math.sin(a * 7 + seed + s * 3) * 1.6 * s + Math.sin(a * 3 + seed * 3) * 1.3;
      at.push(Math.cos(a) * r, Math.sin(a) * r, -Math.sqrt(s) * 15 + ruffle);
      uv.push(i / around, s);
      if (i < around && j < out) {
        const k = j * (around + 1) + i;
        index.push(k, k + 1, k + around + 1, k + 1, k + around + 2, k + around + 1);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** Space folded over itself seven times. Each sheet still carries the stars of somewhere else. */
export function createFolds(nebula: THREE.Texture, pixel: THREE.IUniform<number>) {
  const root = new THREE.Group();
  const shared = { nebula: { value: nebula }, pixel, clock: { value: 0 }, pulse: { value: -1 }, light: { value: 1 } };
  const sheets = COLOURS.map((colour, i) => {
    const mesh = new THREE.Mesh(
      lip(i),
      new THREE.ShaderMaterial({
        side: THREE.DoubleSide,
        uniforms: {
          ...shared,
          colour: { value: new THREE.Color(colour) },
          next: { value: new THREE.Color(COLOURS[Math.min(i + 1, COLOURS.length - 1)]) },
          turn: { value: 1.3 + i * 1.9 },
          order: { value: i },
        },
        vertexShader: `varying vec2 at; varying vec3 n, v, ray; void main(){ at=uv; vec4 w=modelMatrix*vec4(position,1.);
          ray=w.xyz-cameraPosition; vec4 e=viewMatrix*w; v=normalize(-e.xyz); n=normalize(normalMatrix*normal); gl_Position=projectionMatrix*e; }`,
        fragmentShader: /* glsl */ `varying vec2 at; varying vec3 n, v, ray;
          uniform sampler2D nebula; uniform vec3 colour, next; uniform float pixel, clock, turn, pulse, order, light; ${STARS}
          void main(){
            vec3 d=normalize(ray); float face=abs(dot(normalize(n),normalize(v)));
            // The sheet bends the view of its own sky.
            float c=cos(turn), s=sin(turn); vec3 k=mat3(c,0.,s,0.,1.,0.,-s,0.,c)*normalize(d+normalize(n)*.35);
            k=vec3(k.x,k.y*c-k.z*s,k.y*s+k.z*c);
            vec3 cloud=texture2D(nebula,vec2(atan(k.z,abs(k.x)<1e-5?1e-5:k.x)/6.28318,asin(clamp(k.y,-1.,1.))/3.14159+.5)).rgb;
            vec3 col=colour*(.03+.5*cloud.r+.8*cloud.g*cloud.g)+field(k,46.,.1)*.8+field(k,120.,.08)*.4;
            // Light runs down the pleats to the rim.
            float pleat=pow(max(0.,.5+.5*sin(at.x*6.28318*42.+sin(at.x*6.28318*5.+order)*3.)),6.);
            float flow=.5+.5*sin(at.y*16.+clock*1.7+sin(at.x*6.28318*3.)*2.);
            col+=mix(colour,next,at.y)*pleat*(.08+.42*flow*flow)*exp(-at.y*2.4);
            col+=mix(next,colour,.5)*pow(max(0.,1.-face),3.)*.5;
            // The rim is where two places touch.
            float rim=exp(-at.y*120.); col+=mix(colour,vec3(1.),.4)*(rim*1.6+.22*exp(-at.y*16.))*(1.1+.5*sin(clock*2.+order));
            float hit=exp(-abs(pulse-order-at.y*.6)*5.); col+=mix(colour,vec3(1.,.9,.7),.6)*hit*(.2+.5*pleat+1.2*rim);
            gl_FragColor=vec4(col*light,1.);
          }`,
      })
    );
    mesh.position.z = -i * FOLD.step;
    root.add(mesh);
    return mesh;
  });
  return {
    root,
    sheets,
    uniforms: shared,
    /** Every sheet turns at its own speed, and no two agree on which way is up. */
    turn(clock: number) {
      shared.clock.value = clock;
      sheets.forEach((sheet, i) => (sheet.rotation.z = i * 0.7 + clock * (i % 2 ? -0.035 : 0.03)));
    },
  };
}
