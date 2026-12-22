import * as THREE from 'three';

/** A sheet of points in body coordinates. The shader folds it into a living shape. */
function sheet() {
  const uv: number[] = [],
    part: number[] = [],
    index: number[] = [];
  const grid = (across: number, along: number, side: number, kind: number) => {
    const first = part.length / 2;
    for (let j = 0; j <= along; j++)
      for (let i = 0; i <= across; i++) {
        uv.push((i / across) * 2 - 1, j / along);
        part.push(side, kind);
        if (i === across || j === along) continue;
        const k = first + j * (across + 1) + i;
        index.push(k, k + 1, k + across + 1, k + 1, k + across + 2, k + across + 1);
      }
  };
  // Back, belly and two streamers.
  grid(120, 40, 1, 0);
  grid(120, 40, -1, 0);
  grid(4, 60, 1, 1);
  grid(4, 60, -1, 1);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array((part.length / 2) * 3), 3));
  geometry.setAttribute('at', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setAttribute('part', new THREE.Float32BufferAttribute(part, 2));
  geometry.setIndex(index);
  return geometry;
}

const SHAPE = /* glsl */ `
  float sq(float x){ return x*x; }
  uniform float beat, strength, curl;
  float bulk(float s, float v){ return .2*exp(-s*s*60.)*pow(max(0.,sin(3.14159*clamp(v*.96+.02,0.,1.))),.62)+.035*(1.-s)*sin(3.14159*v)+.004; }
  // Nose along -Z, wings along X. Two units across.
  vec3 body(vec2 q, float side, float kind){
    if(kind>.5){
      float t=q.y, x=side*(.05+.13*t)+q.x*.026*(1.-t*.85);
      return vec3(x+.05*sin(t*5.-beat*.9+side)*t,.06*sin(t*6.-beat*1.1)*t+q.x*.02*sin(t*9.-beat),.52+t*1.5);
    }
    float s=abs(q.x), lead=-.86+1.32*pow(max(s,1e-5),1.35)-.2*exp(-sq((s-.085)/.03)), trail=.6-1.15*s*(1.-s)-.06*s;
    float z=mix(lead,trail,q.y);
    float wave=sin(beat-s*2.1-q.y*.7), lift=pow(max(s,1e-5),1.55)*(wave*.62*strength+.1-curl*.9*s);
    float x=q.x*(1.-.16*s*abs(wave)*strength-curl*.42*s);
    return vec3(x,side*bulk(s,q.y)+lift+.07*s*sin(beat-q.y*5.-s*3.)*strength*s,z);
  }`;

/** One of the sky rays: a back like deep water, ribs that show when light is behind them, lamps along both wings. */
function createRay(sun: THREE.Vector3, geometry: THREE.BufferGeometry) {
  const uniforms = {
    beat: { value: 0 },
    strength: { value: 1 },
    /** 1 folds the wings in, the way they sleep. */
    curl: { value: 0 },
    glow: { value: 1 },
    /** Where the pulse of its song is, wing root 0 to tip 1. */
    song: { value: -1 },
    scar: { value: 0 },
    sun: { value: sun },
    tint: { value: new THREE.Color('#ffffff') },
    day: { value: 1 },
  };
  const mesh = new THREE.Mesh(
    geometry,
    new THREE.ShaderMaterial({
      uniforms,
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `attribute vec2 at, part; varying vec2 q, kind; varying vec3 n, v, w; ${SHAPE}
        void main(){ q=at; kind=part; vec3 p=body(at,part.x,part.y); float e=.006;
          vec3 a=body(at+vec2(e,0.),part.x,part.y)-body(at-vec2(e,0.),part.x,part.y), b=body(at+vec2(0.,e),part.x,part.y)-body(at-vec2(0.,e),part.x,part.y);
          vec3 up=cross(b,a)*(part.y>.5?1.:part.x); n=normalize(mat3(modelMatrix)*up);
          vec4 g=modelMatrix*vec4(p,1.); w=p; v=normalize(cameraPosition-g.xyz); gl_Position=projectionMatrix*viewMatrix*g; }`,
      fragmentShader: /* glsl */ `varying vec2 q, kind; varying vec3 n, v, w;
        uniform float beat, glow, song, scar, day; uniform vec3 sun, tint;
        float sq(float x){ return x*x; }
        float hash(vec2 p){ vec3 k=fract(vec3(p.xyx)*.1031); k+=dot(k,k.yzx+33.33); return fract((k.x+k.y)*k.z); }
        float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y); }
        void main(){
          vec3 m=normalize(n); float s=abs(q.x), belly=step(kind.x,0.)*(1.-kind.y);
          float grain=noise(vec2(q.x*26.,q.y*17.))*.6+noise(vec2(q.x*71.,q.y*60.))*.4;
          // Ribs fan out from the shoulder.
          float fan=atan(s*1.3,q.y+.16)*9.5, rib=(1.-smoothstep(.0,.13,abs(fract(fan)-.5)))*smoothstep(.06,.2,s)*(1.-smoothstep(.75,1.,s));
          float brow=(1.-smoothstep(.02,.13,q.y))*smoothstep(.08,.3,s), hem=smoothstep(.8,1.,q.y)*smoothstep(.05,.2,s);
          vec3 c=mix(vec3(.02,.055,.13),vec3(.045,.2,.3),smoothstep(.1,.8,q.y+grain*.3-.1));
          c=mix(c,vec3(.13,.46,.46),max(rib*.45,hem*.75)); c=mix(c,vec3(.78,.86,.72),max(brow*.9,exp(-s*s*900.)*.5));
          c=mix(c,vec3(.62,.78,.72)*(.75+.35*grain),belly*(1.-.75*smoothstep(.15,.6,s)));
          c*=.72+.5*grain; if(kind.y>.5) c=mix(vec3(.06,.3,.36),vec3(.5,.8,.74),q.y);
          // Pale scars where a clamp held, all on one side.
          vec2 k=vec2(q.x-.42,q.y-.46); float cut=0.;
          for(int i=0;i<3;i++){ float d=abs(k.x+k.y*.35+float(i)*.075-.07+.012*sin(k.y*22.)); cut=max(cut,(1.-smoothstep(.004,.016,d))*(1.-smoothstep(.16,.3,abs(k.y+float(i)*.03)))); }
          cut*=scar*step(0.,q.x)*(1.-kind.y);
          c=mix(c,vec3(.95,.66,.6),cut*.85);
          float lit=dot(m,sun), thin=smoothstep(.12,.5,s)+kind.y;
          vec3 col=c*(max(0.,lit)*2.5*vec3(1.,.95,.86)+vec3(.16,.26,.34)*(.65+.35*m.y))*day;
          // Light comes through the wing where there is no body behind it.
          col+=vec3(.1,.62,.58)*max(0.,-lit)*thin*(.55-.4*rib)*day*min(1.,1.6-s);
          float rim=pow(max(0.,1.-abs(dot(m,normalize(v)))),3.); col+=vec3(.2,.7,.74)*rim*(.2+.5*day);
          // A lamp between every two ribs, and a stripe down each side.
          float cell=floor(s*9.), row=abs(q.y-.17-.05*sin(cell*2.)); vec2 spot=vec2((fract(s*9.)-.5)*.14,row);
          float lamp=exp(-dot(spot,spot)*3600.)*step(1.,cell)*step(cell,8.)+exp(-sq((s-.115)*90.)-sq((fract(q.y*13.)-.5)*5.))*smoothstep(.14,.24,q.y)*(1.-smoothstep(.8,.94,q.y));
          float hum=exp(-sq((s-song)*5.)); lamp*=1.-kind.y;
          col+=vec3(.42,1.,.86)*lamp*glow*(1.6+7.*hum); col+=vec3(.12,.7,.6)*hum*(rib+brow*.5)*glow*.9;
          float eye=exp(-sq((s-.085)*120.)-sq((q.y-.17)*42.))*(1.-kind.y); col=mix(col,vec3(.9,1.6,1.4)*min(1.,glow*1.5),min(1.,eye));
          gl_FragColor=vec4(col*tint,1.);
        }`,
    })
  );
  mesh.frustumCulled = false;
  return { mesh, uniforms };
}

/** A family. They share one body and nothing else. */
export function createRays(sun: THREE.Vector3, count: number) {
  if (!count) return [];
  const shape = sheet();
  return Array.from({ length: count }, () => createRay(sun, shape));
}
