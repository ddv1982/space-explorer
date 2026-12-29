import * as THREE from 'three';
import { createSeededRandom } from '../utils/seededRandom';
import { screenPass, type Stage } from './stage';

/** World units. A fighter is about two units long; one storm arm is a hundred. */
const PLANET = 700;
const SPAN = 1000;
const TOP = 20;

const FIELD = /* glsl */ `
#define SPAN ${SPAN.toFixed(1)}
#define PLANET ${PLANET.toFixed(1)}
#define TOP ${TOP.toFixed(1)}
uniform sampler2D field; uniform highp sampler3D vapour; uniform float eye, clock, clear;
vec2 wind(vec2 p,float height){
  float a=clock*(.52+.023*height)/(26.+length(p));
  return mat2(cos(a),-sin(a),sin(a),cos(a))*p;
}
float billow(vec3 p){
  vec3 q=p/32.;
  float coarse=texture(vapour,q*.14).r;
  float mid=texture(vapour,q*.33+coarse*.037).r;
  float fine=texture(vapour,q*.83+mid*.043).r;
  return (coarse-.5)*8.+(mid-.5)*4.+(fine-.5)*1.9+(texture(vapour,q*2.1).r-.5)*.8;
}
// Cloud top above the base, 0–1. The open eye pushes the deck down and raises a wall around it.
float deck(vec2 p){
  float r=length(p); vec3 shape=textureLod(field,p/SPAN+.5,0.).rgb; float h=shape.r;
  if(eye>0.){
    r+=(shape.g-.68)*22.+(shape.b-.68)*6.;
    float e=(r-eye)/(eye*.32+3.);
    h=mix(clear>0.?-clear-.22:.06+.14*(shape.g-.5),h,smoothstep(-.95,.68,e));
    h+=.48*exp(-(e-.66)*(e-.66)*1.35)*min(1.,eye/12.)*(.4+shape.g);
  }
  return h;
}`;

/**
 * One continuous storm deck. The large shape and its sunlight are painted once;
 * each frame marches through that deck, so ships really sink into it.
 */
export function createStorm(stage: Stage, sun: THREE.Vector3, towers = false) {
  const { renderer, camera } = stage;
  const random = createSeededRandom('storm');
  const vapour = new THREE.Data3DTexture(
    Uint8Array.from({ length: 32 ** 3 }, () => random() * 256),
    32,
    32,
    32
  );
  vapour.format = THREE.RedFormat;
  vapour.wrapS = vapour.wrapT = vapour.wrapR = THREE.RepeatWrapping;
  vapour.minFilter = vapour.magFilter = THREE.LinearFilter;
  vapour.needsUpdate = true;
  const map = (size: number) => {
    const target = new THREE.WebGLRenderTarget(size, size, {
      type: THREE.HalfFloatType,
      depthBuffer: false,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
    });
    target.texture.wrapS = target.texture.wrapT = THREE.MirroredRepeatWrapping;
    return target;
  };
  const size = renderer.capabilities.maxTextureSize >= 8192 && stage.width >= 900 ? 2048 : 1024;
  const shape = map(size);
  const lit = map(size);
  const paint = screenPass(
    /* glsl */ `varying vec2 at; uniform bool towers;
    float h21(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
    float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.);
      return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+1.),f.x),f.y); }
    float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<6;i++){ s+=a*n2(p); p=mat2(.8,.6,-.6,.8)*p*2.03+13.7; a*=.5; } return s; }
    // Rounded tops with creases between them, like towering cumulus.
    float cells(vec2 p){ vec2 i=floor(p),f=fract(p); float m=1.; for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){
      vec2 g=vec2(x,y), o=vec2(h21(i+g),h21(i+g+41.)); vec2 d=g+o-f; m=min(m,dot(d,d)); } return 1.-min(1.,m*1.15); }
    float tower(vec2 p){ float s=0.,a=.55; for(int i=0;i<5;i++){ s+=a*cells(p); p=mat2(.8,.6,-.6,.8)*p*2.17+5.3; a*=.47; } return s; }
    void main(){
      vec2 p=(at-.5)*${SPAN.toFixed(1)}; float r=length(p);
      float turn=-1.75*log(r/26.+1.); vec2 q=mat2(cos(turn),-sin(turn),sin(turn),cos(turn))*p;
      vec2 w=vec2(fbm(q*.014+3.),fbm(q*.014+51.))-.5;
      float arms=.5+.5*sin(atan(q.y,q.x)*3.+w.x*5.+fbm(q*.02)*2.);
      float broad=fbm(q*.0105+w*1.6);
      float near=exp(-r*r/(150.*150.));
      float h=broad*.72+arms*.30*(.35+near)-.16;
      float t=tower(p*.034+w*2.4), fine=tower(p*.15+w*5.);
      h=h*(.42+.86*t)+.12*(fine-.5)*smoothstep(.05,.4,h);
      h+=.22*near*(t-.3);
      // Keep a floor of thin cloud, or narrow troughs read as cracks.
      h=min(.2+max(0.,h)*.86,1.25);
      if(towers){
        // A broken eyewall. Bake its shadow with the deck, but leave a channel for the dive.
        float bank=smoothstep(64.,113.,r)*(1.-smoothstep(127.,185.,r));
        float updraft=tower(p*.012+w*1.35);
        float crest=smoothstep(.43,.88,updraft+.22*(t-.5));
        float notch=smoothstep(.03,.35,abs(p.x/max(1.,r)+.21));
        h+=bank*crest*(1.48+1.1*t+.26*fine)*(.36+.64*notch);
      }
      gl_FragColor=vec4(h,t,fine,1.);
    }`,
    { towers: { value: towers } }
  );
  const field = { value: shape.texture };
  const light = screenPass(
    /* glsl */ `varying vec2 at; uniform sampler2D field; uniform vec3 sun; uniform float pixel;
    void main(){
      float h=texture2D(field,at).r; float open=1.; vec2 dir=normalize(sun.xz); float rise=sun.y/length(sun.xz);
      for(int i=1;i<=56;i++){ float d=float(i)*float(i)*.028+float(i)*.35;
        float over=texture2D(field,at+dir*d/${SPAN.toFixed(1)}).r*${TOP.toFixed(1)}-h*${TOP.toFixed(1)}-d*rise;
        open=min(open,1.-smoothstep(-.6,2.6,over)); }
      // Hollows see less sky.
      float low=0.; for(int i=0;i<14;i++){ float a=float(i)*2.4, d=1.2+float(i)*.9;
        low+=max(0.,texture2D(field,at+vec2(cos(a),sin(a))*d/${SPAN.toFixed(1)}).r-h)*${TOP.toFixed(1)}/d; }
      vec2 e=vec2(pixel*1.5,0.);
      vec2 g=vec2(texture2D(field,at+e).r-texture2D(field,at-e).r,texture2D(field,at+e.yx).r-texture2D(field,at-e.yx).r)*${TOP.toFixed(1)}/(3.*pixel*${SPAN.toFixed(1)});
      vec3 n=normalize(vec3(-g.x,1.,-g.y));
      float wrap=clamp(dot(n,sun)*.8+.2,0.,1.);
      gl_FragColor=vec4(open*wrap,exp(-low*.34),n.x*.5+.5,n.z*.5+.5);
    }`,
    { field, sun: { value: sun }, pixel: { value: 1 / size } }
  );
  paint.draw(renderer, shape);
  light.draw(renderer, lit);
  renderer.setRenderTarget(null);
  paint.material.dispose();
  light.material.dispose();

  const lamps = Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, 0, 30));
  const lampColours = Array.from({ length: 4 }, () => new THREE.Color(0, 0, 0));
  const uniforms = {
    vapour: { value: vapour },
    field,
    lit: { value: lit.texture },
    depth: { value: stage.depth },
    unproject: { value: new THREE.Matrix4() },
    eyePoint: { value: new THREE.Vector3() },
    forward: { value: new THREE.Vector3() },
    range: { value: new THREE.Vector2(camera.near, camera.far) },
    sun: { value: sun },
    sunColour: { value: new THREE.Color(2.1, 1.12, 0.62) },
    shade: { value: new THREE.Color(0.042, 0.098, 0.21) },
    haze: { value: new THREE.Color(0.08, 0.14, 0.25) },
    core: { value: new THREE.Color(0, 0, 0) },
    eye: { value: 0 },
    dive: { value: 0 },
    /** How far the eye is swept clean, down to open water of this colour. */
    clear: { value: 0 },
    sea: { value: new THREE.Color(0, 0, 0) },
    clock: { value: 0 },
    lamps: { value: lamps },
    lampColours: { value: lampColours },
    steps: { value: 88 },
  };
  const march = screenPass(
    /* glsl */ `varying vec2 at; ${FIELD}
    uniform sampler2D lit, depth; uniform mat4 unproject; uniform vec3 eyePoint, forward, sun, sunColour, shade, haze, core, sea;
    uniform vec2 range; uniform vec4 lamps[4]; uniform vec3 lampColours[4]; uniform int steps; uniform float dive;
    void main(){
      vec4 far=unproject*vec4(at*2.-1.,1.,1.); vec3 d=normalize(far.xyz/far.w), o=eyePoint;
      vec3 c=o+vec3(0.,PLANET,0.); float b=dot(c,d), cc=dot(c,c);
      float near2=cc-b*b; float s=max(0.,dot(d,sun));
      // Air above the limb glows towards the sun.
      float air=sqrt(max(0.,near2))-PLANET; vec3 glow=vec3(0.);
      if(b<0.){ float edge=smoothstep(0.,140.,-b)*exp(-max(0.,air-4.)*.085); glow=(haze*1.5+sunColour*(.10+.95*pow(s,5.)))*edge*(.12+.88*pow(max(0.,.5+.5*dot(normalize(d.xz+1e-4),normalize(sun.xz))),2.)); }
      float rt=PLANET+TOP*${towers ? '5.' : '1.75'}, disc=b*b-cc+rt*rt;
      if(disc<=0.){ gl_FragColor=vec4(glow,1.); return; }
      float t=max(.05,-b-sqrt(disc)), end=-b+sqrt(disc);
      if(end<=0.){ gl_FragColor=vec4(glow,1.); return; }
      float df=b*b-cc+PLANET*PLANET; bool ground=df>0.&&-b-sqrt(df)>0.; if(ground) end=min(end,-b-sqrt(df));
      float z=texture2D(depth,at).r; float solid=z<1.?range.x*range.y/(range.y-z*(range.y-range.x))/max(.01,dot(d,forward)):1e6;
      end=min(end,solid);
      float jitter=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
      vec3 sum=vec3(0.); float T=1.;
      t+=jitter*.46;
      float phase=.55+1.5*pow(s,6.);
      for(int i=0;i<96;i++){
        if(i>=steps||t>end||T<.015) break;
        vec3 p=o+d*t; float alt=length(p+vec3(0.,PLANET,0.))-PLANET;
        vec2 flow=wind(p.xz,alt);
        float height=smoothstep(12.,45.,alt);
        vec3 cell=vec3(flow,alt-clock*.24);
        if(height>0.){
          vec3 curl=cell*.0028;
          flow+=height*vec2(texture(vapour,curl).r-.5,texture(vapour,curl+.31).r-.5)*17.;
        }
        float gap=alt-deck(flow)*TOP;
        if(gap>6.){ t+=max(.65+t*.004,(gap-4.)*.52); continue; }
        cell.xy+=vec2(.65,-.33)*clock*height;
        float depthInCloud=billow(cell)*(1.+height)-gap;
        float body=smoothstep(-.85,2.1,depthInCloud);
        float dt=.32+t*.0037+abs(depthInCloud)*.14;
        float a=1.-exp(-body*dt*1.3);
        if(a>.002){
          vec4 l=textureLod(lit,flow/SPAN+.5,0.);
          // Sample towards the sun in the moving volume, beyond the baked terrain shadows.
          float facing=billow(cell+sun.xzy*1.65)*(1.+height)-gap-sun.y*1.65;
          float light=exp(-max(0.,facing+.55)*1.3)*(.105+.895*l.r);
          light+=smoothstep(23.,68.,alt)*(.15+.34*l.g)*exp(-abs(facing)*.86);
          float deep=exp(-max(0.,depthInCloud)*.47);
          float r=length(p.xz);
          vec3 col=sunColour*phase*(light*1.9+.08*l.r)+shade*(.26+.74*l.g)*(.37+deep);
          if(eye>0.){
            float lip=exp(-abs(r-eye*.55)/(4.+eye*.26));
            col+=core*lip*(.1+.65*light)*exp(-abs(alt-6.)*.09);
            if(clear==0.) col+=core*exp(-r/(eye*.23+1.))*(.36+1.8*deep+2.*light);
          }
          for(int k=0;k<4;k++){
            vec3 q=p-lamps[k].xyz;
            float m=dot(q,q)/(lamps[k].w*lamps[k].w);
            float arc=0.;
            if(k>0&&m<1.){
              float kink=texture(vapour,vec3(q.y*.087,.46,.68)).r-.5;
              float line=q.x-q.y*.29+kink*4.+sin(q.y*1.8)*.41;
              arc=exp(-abs(line)*1.85)*(1.-smoothstep(.22,1.,m))*deep;
            }
            col+=lampColours[k]*(exp(-m*3.)*(.25+1.1*(1.-l.g)+.5*l.r)+arc*3.);
          }
          float fog=1.-exp(-t*.0019); col=mix(col,haze*.75+sunColour*.30*pow(s,4.),fog*fog*.94);
          sum+=T*a*col; T*=1.-a;
        }
        t+=dt;
      }
      // A ray that skims a ridge can spend its steps early. Close it on the cloud it was following.
      if(T>.015&&t<end){ vec3 p=o+d*t; vec4 l=texture2D(lit,p.xz/SPAN+.5); float fog=1.-exp(-t*.0019);
        vec3 lip=eye>0.?core*exp(-max(0.,length(p.xz)-eye*.75)/(7.+eye*.42))*.6:vec3(0.);
        sum+=T*mix(sunColour*l.r*phase*.7+shade*(.35+.65*l.g)+lip,haze*.75+sunColour*.30*pow(s,4.),fog*fog*.94); T=0.; }
      if(ground&&solid>1e5){ vec3 base=shade*.14;
        if(clear>0.&&eye>0.){ vec2 q=(o+d*min(t,end)).xz; float a=texture2D(field,q*.0061+clock*.00035).b, b=texture2D(field,q*.017-clock*.0006).b;
          float far=length(q), run=min(t,end);
          base=sea*(.35+1.3*smoothstep(.25,.75,a))+(sunColour*.22+core*(.5+2.4*exp(-far*.07)))*pow(max(0.,1.-2.6*abs(a*.55+b*.45-.5)),9.);
          // Spray hangs over the water below the wall.
          base=mix(base,haze*.9+shade*.5+core*.05,1.-exp(-smoothstep(eye*.30,eye*.86,far)*2.2-run*.0035)); }
        if(eye>0.){ vec3 p=o+d*min(t,end); base+=core*(clear>0.?.16:2.8)*exp(-length(p.xz)/(eye*.17+1.)); }
        sum+=T*base; T=0.; }
      if(dive>0.){
        vec2 q=at-.5;
        float r=length(q);
        vec3 mist=vec3(q/max(.04,r),r-clock*1.35);
        float spray=smoothstep(.56,.92,texture(vapour,mist*vec3(3.,3.,.45)).r);
        sum+=dive*smoothstep(.14,.6,r)*spray*(.24*sunColour+.35*shade);
      }
      gl_FragColor=vec4(sum+glow*T*(solid>1e5?.8:.05),T);
    }`,
    uniforms
  );
  const rotation = new THREE.Matrix4();
  // Shards cross the lens, in front of even the closest ship. Fade them at both ends of a gust.
  const gust = { value: 0 };
  const shards = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(),
    new THREE.ShaderMaterial({
      uniforms: { clock: uniforms.clock, gust, aspect: { value: 1 } },
      transparent: true,
      depthWrite: false,
      depthTest: false,
      vertexShader: /* glsl */ `
        uniform float clock, gust, aspect;
        varying vec2 q; varying float light, opacity;
        void main(){
          float i=float(gl_InstanceID)+1.;
          float seed=fract(i*.618034);
          float run=fract(clock*(.83+seed)+i*.173);
          float angle=i*2.4+.24*sin(clock*3.+i);
          float z=1./(1.13-run);
          vec2 dir=vec2(cos(angle),sin(angle));
          vec2 p=dir*z*(.17+.38*seed);
          p.x+=.12*sin(clock*4.+i)+.15*run;
          float spin=angle+cos(clock*9.+i)*.47;
          q=position.xy*2.;
          p+=mat2(cos(spin),sin(spin),-sin(spin),cos(spin))*q*vec2(.014,.0025)*z;
          gl_Position=vec4(p.x/aspect,p.y,0.,1.);
          light=pow(abs(sin(i+clock*5.)),5.);
          opacity=gust*smoothstep(0.,.32,run)*(1.-smoothstep(.76,1.,run));
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 q; varying float light, opacity;
        void main(){
          vec3 ice=mix(vec3(.012,.029,.048),vec3(1.6,2.,2.5),light);
          gl_FragColor=vec4(ice,opacity*(1.-smoothstep(.16,1.,length(q))));
        }`,
    }),
    86
  );
  shards.frustumCulled = false;
  shards.visible = false;
  shards.renderOrder = 8;
  stage.near.add(shards);
  /** Where the origin of the scene hangs over the storm. */
  const base = new THREE.Vector3();
  return {
    base,
    set gust(strength: number) {
      gust.value = strength;
      shards.visible = strength > 0;
    },
    uniforms,
    lamps,
    lampColours,
    draw(target: THREE.WebGLRenderTarget, clock: number) {
      shards.material.uniforms.aspect.value = camera.aspect;
      uniforms.clock.value = clock;
      uniforms.eyePoint.value.copy(camera.position).add(base);
      camera.getWorldDirection(uniforms.forward.value);
      rotation.extractRotation(camera.matrixWorld);
      uniforms.unproject.value.multiplyMatrices(rotation, camera.projectionMatrixInverse);
      march.draw(renderer, target);
    },
    dispose() {
      vapour.dispose();
      shape.dispose();
      lit.dispose();
      march.material.dispose();
    },
  };
}
