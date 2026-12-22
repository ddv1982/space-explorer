import * as THREE from 'three';
import { NOISE } from './sky';
import { screenPass } from './stage';

const WATER = -0.82;
const SUNS = [
  { yaw: -0.13, rise: 0.115, size: 0.1, colour: '#ffd9a0' },
  { yaw: 0.2, rise: 0.075, size: 0.056, colour: '#ff9cc4' },
] as const;
const place = ({ yaw, rise }: (typeof SUNS)[number]) =>
  new THREE.Vector3(Math.sin(yaw) * Math.cos(rise), Math.sin(rise), -Math.cos(yaw) * Math.cos(rise));

/** Ilyra at dusk: two suns that never quite set, and a sea so flat that every ship on it flies twice. */
export function createSea(renderer: THREE.WebGLRenderer) {
  // The clouds hardly move, so the sky is painted once and read again for its reflection.
  const clouds = new THREE.WebGLRenderTarget(2048, 512, { type: THREE.HalfFloatType, depthBuffer: false });
  clouds.texture.wrapS = THREE.RepeatWrapping;
  const paint = screenPass(
    /* glsl */ `varying vec2 at; ${NOISE}
    void main(){
      float lon=at.x*6.28318, h=at.y*at.y; vec3 d=vec3(cos(lon),0.,sin(lon));
      // A flat deck of cirrus, seen along its length.
      vec2 p=d.xz/(h+.09); vec3 w=vec3(fbm3(vec3(p*.35,1.)),fbm3(vec3(p*.35,7.)),0.)-.5;
      float streak=fbm3(vec3(p.x*.5+w.x*3.,p.y*1.6+w.y*2.,3.)), fine=fbm3(vec3(p*3.+w.xy*5.,9.));
      float bank=smoothstep(.42,.72,streak*.8+fine*.24)*smoothstep(.0,.05,h);
      float lit=smoothstep(.36,.7,fine)*bank;
      gl_FragColor=vec4(bank,lit,streak,1.);
    }`,
    {}
  );
  paint.draw(renderer, clouds);
  renderer.setRenderTarget(null);
  paint.material.dispose();

  const uniforms = {
    clouds: { value: clouds.texture },
    suns: { value: SUNS.map(place) },
    sizes: { value: SUNS.map(({ size }) => size) },
    colours: { value: SUNS.map(({ colour }) => new THREE.Color(colour)) },
    clock: { value: 0 },
    /** 0 is dusk, 1 the dark of a storm. */
    night: { value: 0 },
    flash: { value: 0 },
    /** 1 has left the air behind. */
    space: { value: 0 },
    /** How far the ships have come, and where their furrows open: x, strength, z. */
    run: { value: 0 },
    wake: { value: new THREE.Vector3(0, 0, 0) },
  };
  const HEAVEN = /* glsl */ `uniform sampler2D clouds; uniform vec3 suns[2], colours[2]; uniform float sizes[2]; uniform float night, flash;
    vec3 heaven(vec3 d){
      float h=max(d.y,0.); vec3 c=mix(vec3(1.05,.34,.3),vec3(.42,.12,.42),smoothstep(0.,.16,h));
      c=mix(c,vec3(.05,.05,.26),smoothstep(.08,.42,h)); c=mix(c,vec3(.012,.014,.07),smoothstep(.35,.95,h));
      vec3 glow=vec3(0.); float toward=0.;
      for(int i=0;i<2;i++){ float a=acos(clamp(dot(d,suns[i]),-1.,1.));
        glow+=colours[i]*(exp(-a*a*26.)*.5+exp(-a*3.2)*.34); toward+=exp(-a*2.4); }
      vec4 k=texture2D(clouds,vec2(atan(d.z,abs(d.x)<1e-5?1e-5:d.x)/6.28318,sqrt(clamp(h,0.,1.))));
      vec3 warm=mix(vec3(.95,.26,.44),vec3(1.5,.8,.42),min(1.,toward));
      c=mix(c+glow,warm*(.26+.95*k.g)*(.5+toward),k.r*.82);
      for(int i=0;i<2;i++){ float a=acos(clamp(dot(d,suns[i]),-1.,1.));
        c=mix(c,colours[i]*(3.4-1.1*smoothstep(0.,sizes[i],a)),(1.-smoothstep(sizes[i]*.98,sizes[i]*1.02,a))*(1.-.35*k.r)); }
      vec3 storm=vec3(.012,.016,.045)*(.5+k.b)+vec3(.62,.72,1.)*flash*(.12+1.1*k.b*k.b);
      return mix(c*.62,storm,night);
    }`;
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(1800, 48, 32),
    new THREE.ShaderMaterial({
      uniforms,
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
      vertexShader:
        'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec3 d; uniform float space; ${HEAVEN}
        void main(){ vec3 q=normalize(d); gl_FragColor=vec4(heaven(vec3(q.x,abs(q.y),q.z)),1.-smoothstep(.0,1.,space*1.6-.6*(1.-max(0.,q.y)))); }`,
    })
  );
  sky.renderOrder = -5;
  const surface = `varying vec3 w; void main(){ vec4 p=modelMatrix*vec4(position,1.); w=p.xyz; gl_Position=projectionMatrix*viewMatrix*p; }`;
  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(3600, 3600).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      vertexShader: surface,
      fragmentShader: /* glsl */ `varying vec3 w; uniform float clock, space, run; uniform vec3 wake; ${NOISE} ${HEAVEN}
        float swell(vec2 p){ return n3(vec3(p*vec2(.5,1.3),clock*.22))+.5*n3(vec3(p*vec2(1.4,3.4)+9.,clock*.4))+.22*n3(vec3(p*vec2(5.,11.),clock*.8)); }
        void main(){
          vec3 v=w-cameraPosition; float far=length(v); v/=far;
          float calm=1./(1.+far*.05); vec2 e=vec2(.06+far*.004,0.); vec2 p=w.xz-vec2(0.,run); float h=swell(p);
          vec2 g=vec2(swell(p+e.xy)-h,swell(p+e.yx)-h)/e.x*.034*calm;
          // Two furrows open behind the ships.
          float back=w.z-wake.z, side=abs(abs(w.x-wake.x)-back*.22);
          if(back>0.) g.x+=wake.y*sin(side*7.)*exp(-side*2.2)*exp(-back*.07)*.16*sign(w.x-wake.x);
          vec3 n=normalize(vec3(-g.x,1.,-g.y)), r=reflect(v,n); r.y=abs(r.y);
          float f=.1+.9*pow(max(0.,1.-max(0.,-dot(v,n))),4.);
          vec3 c=heaven(r)*mix(.5,.94,f)+mix(vec3(.01,.02,.09),vec3(.0,.002,.01),night)*(1.-f);
          float haze=smoothstep(200.,1500.,far); c=mix(c,heaven(normalize(vec3(v.x,.004,v.z))),haze);
          gl_FragColor=vec4(c,1.-smoothstep(0.,.55,space));
        }`,
    })
  );
  water.position.y = WATER;
  /** Lies over the mirrored ships, so they read as under glass. */
  const film = new THREE.Mesh(
    new THREE.PlaneGeometry(120, 120).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: surface,
      fragmentShader: `varying vec3 w; uniform float night, space, clock, run; ${NOISE}
        void main(){ float far=length(w.xz-cameraPosition.xz), k=n3(vec3((w.xz-vec2(0.,run))*vec2(1.2,4.),clock*.4));
          vec3 c=mix(vec3(.32,.12,.2),vec3(.01,.012,.03),night);
          gl_FragColor=vec4(c,(.3+.2*k)*(1.-smoothstep(14.,46.,far))*(1.-smoothstep(0.,.5,space))); }`,
    })
  );
  film.position.y = WATER;
  film.renderOrder = 5;
  return {
    far: new THREE.Group().add(sky, water),
    film,
    uniforms,
    suns: SUNS.map(place),
    dispose: () => clouds.dispose(),
  };
}

const FLIP = new THREE.Matrix4().makeTranslation(0, WATER * 2, 0).multiply(new THREE.Matrix4().makeScale(1, -1, 1));
/** The same ship under the surface. It shares every material, so its lamps burn with the real one. */
export function mirrored(ship: THREE.Object3D) {
  const copy = ship.clone();
  copy.traverse((part) => (part.castShadow = part.receiveShadow = false));
  copy.matrixAutoUpdate = false;
  return {
    copy,
    update() {
      ship.updateMatrix();
      copy.visible = ship.visible;
      copy.matrix.multiplyMatrices(FLIP, ship.matrix);
      copy.matrixWorldNeedsUpdate = true;
    },
  };
}
