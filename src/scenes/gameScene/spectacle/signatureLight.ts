import type Phaser from 'phaser';
import type { ShipHullId } from '@/config/shipHulls';
import { shaderSource } from '@/config/shaderSource';
import { warmShader } from '@/utils/warmShader';
import { prefersReducedMotion } from '@/utils/device';
import type { SignatureCue } from '@/systems/EffectsManager';

/** Behind every ship, shot and mine, so the moment frames the fight and never hides it. */
const DEPTH = 2.95;
/** One GLSL unit is this many game units. */
const UNIT = 100;

interface Style {
  /** How long the light lasts. The ability itself keeps its own clock. */
  ms: number;
  /** Rides along with the hull instead of staying where it was fired. */
  follows?: boolean;
  /** Adds to `light` at `p`, measured from the hull with the nose along +y. `shade` darkens the sky behind. */
  paint: string;
}

const STYLES: Record<ShipHullId, Style> = {
  // Seven blades of light run ahead of the seven shots.
  vanguard: {
    ms: 900,
    follows: true,
    paint: `
  float front=t*15., fan=mix(.144,.0575,uBeat.z);
  for(int i=0;i<7;i++){
    float lane=float(i)-3.;
    if(uBeat.z>.5 && abs(lane)>1.5) continue;
    float bend=atan(lane*fan);
    vec2 way=vec2(sin(bend),cos(bend));
    float along=dot(p,way), across=abs(p.x*way.y-p.y*way.x);
    float wide=.035+.045*max(along,0.);
    if(along<.1 || along>front || across>wide*2.6) continue;
    float blade=exp(-across*across/(wide*wide))*smoothstep(.1,.5,along)*(1.-smoothstep(front-3.,front,along));
    light+=mix(uTint,vec3(1.,.86,.5),.65)*blade*(.5+.3*sin(along*5.-t*46.+lane));
    light+=vec3(1.,.94,.8)*exp(-across*across/(wide*wide*.05))*blade*.5;
  }
  float a=atan(p.x,p.y+.0001);
  light+=vec3(1.,.8,.42)*pow(max(0.,cos(a*4.)),24.)*exp(-r*1.5)*(1.-t)*1.4;
  light+=ring(r,t*7.,.16)*vec3(1.,.72,.3)*.5;`,
  },
  // Air piles up in cones along the dash and two rails of fire hang where the ship was.
  falcon: {
    ms: 650,
    paint: `
  vec2 path=-uLean; float span=max(length(path),.001); vec2 way=path/span;
  float along=dot(p,way), across=p.x*way.y-p.y*way.x;
  float inside=smoothstep(-.1,.1,along)*(1.-smoothstep(span,span+1.4,along));
  float rail=min(9.,abs(abs(across)-.1-.05*along*t)*30.);
  light+=vec3(1.,.55,.2)*exp(-rail*rail)*inside*1.5;
  light+=uTint*exp(-abs(across)*7.)*inside*.7;
  for(int i=0;i<4;i++){
    float at=span*(float(i)+.5)/4., age=max(0.,t-.05*float(3-i));
    vec2 q=vec2(across,(along-at)*3.4);
    float s=length(q), wide=.1+3.2*age/(1.+age);
    // The rim nearest the pilot burns brighter, so each disc reads as a ring in depth.
    light+=mix(uTint,vec3(1.,.8,.55),.45)*ring(s,wide,.03+.05*wide)*(.55+.45*q.y/max(s,.01))*(1.-t)*1.3;
    float near=min(9.,s/wide);
    light+=uTint*exp(-near*near*2.)*.1*(1.-t);
  }
  float streak=noise(vec2(across*9.,along*.7-t*9.));
  light+=uTint*smoothstep(.7,.95,streak)*exp(-abs(across)*.9)*(1.-smoothstep(0.,5.,abs(along)))*.55*(1.-t);`,
  },
  // Plates of light lock together outwards until the dome reaches its edge.
  bastion: {
    ms: 900,
    follows: true,
    paint: `
  float edge=uBeat.w, front=edge*(1.-pow(1.-min(1.,t*2.6),3.));
  vec3 cell=hexagon(p*3.2);
  float inside=1.-smoothstep(front-.04,front,r), bow=clamp(r/edge,0.,1.);
  float seam=(1.-smoothstep(.0,.07,cell.z)), wave=exp(-abs(r-front)*5.);
  light+=uTint*inside*(seam*(.16+.55*bow*bow)+.1*bow*bow*bow);
  light+=mix(uTint,vec3(1.),.4)*inside*step(.72,hash(cell.xy))*wave*.8;
  light+=mix(uTint,vec3(1.),.55)*(ring(r,front,.035)*1.5+ring(r,front,.22)*.5);`,
  },
  // The sky folds in on the hull and loses its colour until the ship is gone.
  spectre: {
    ms: 900,
    follows: true,
    paint: `
  float slice=floor(p.y*7.), slip=(hash(vec2(slice,floor(t*9.)))-.5)*(1.-t);
  vec2 q=vec2(p.x+slip*.5,p.y); float s=length(q);
  for(int i=0;i<3;i++){
    float closing=(6.4-float(i)*1.5)*(1.-t)*(1.-t);
    light+=uTint*ring(s,closing,.03+.02*closing)*(.95-.2*float(i));
  }
  float torn=step(.8,hash(vec2(slice,floor(q.x*2.)+floor(t*9.))));
  light+=mix(uTint,vec3(.5,.9,1.),.35)*torn*exp(-s*.55)*.2;
  shade=.46*smoothstep(.5,5.,s);`,
  },
  // A sweep looks for them, and brackets close where it listened.
  kestrel: {
    ms: 900,
    follows: true,
    paint: `
  float a=atan(p.x,p.y+.0001), cone=(1.-smoothstep(1.15,1.35,abs(a)));
  for(int i=0;i<3;i++){
    float at=t*9.-float(i)*1.15;
    if(at<=0.) continue;
    float dash=smoothstep(.2,.35,abs(fract(a*5.73+.5)-.5));
    light+=uTint*ring(r,at,.045)*cone*(i==0?1.3:.75*dash);
  }
  float bearing=mix(-1.2,1.2,smoothstep(0.,.85,t)), lag=bearing-a;
  light+=uTint*cone*step(0.,lag)*exp(-max(0.,lag)*4.5)*(.32+.2*(1.-smoothstep(.0,.1,abs(fract(r*1.2)-.5))))*(1.-smoothstep(1.,8.,r));
  light+=vec3(.9,1.,.95)*cone*exp(-abs(lag)*r*26.)*(1.-smoothstep(1.,8.,r))*.7;`,
  },
  // Lightning walks out through a wall of cloud. Each fork strikes twice and holds, so it never strobes.
  tempest: {
    ms: 750,
    paint: `
  float a=atan(p.x,p.y+.0001), strike=floor(min(t,.99)*2.), beat=fract(min(t,.99)*2.);
  float reach=uBeat.w*(1.+1.6*smoothstep(0.,.5,t));
  // Seven bolts, one to a slice. A pixel only ever sees its own slice and the two beside it.
  float slice=floor((a+3.1416)/.8976);
  for(int i=0;i<3;i++){
    float bolt=mod(slice+float(i)+6.,7.), seed=bolt*7.3+strike*3.1;
    float aim=(bolt+hash(vec2(seed,2.)))*.8976-3.1416;
    float off=(mod(a-aim+3.1416,6.2832)-3.1416)*r;
    if(abs(off)>1.05) continue; // A bolt strays .6 at most, and its glow is gone by there.
    off-=((wander(r*2.2+seed,seed)-.5)*.86+(wander(r*7.+seed,seed+4.)-.5)*.34)*smoothstep(0.,1.2,r);
    float live=smoothstep(.15,.4,r)*(1.-smoothstep(reach*.6,reach*1.3,r))*(1.-beat*.8);
    light+=(vec3(.86,.96,1.)*exp(-min(80.,off*off*900.))*1.3+uTint*exp(-abs(off)*9.)*.42)*live;
  }
  float wall=ring(r,reach,.75)*(1.-t);
  if(wall>.02){
  mat2 turn=mat2(.8,.6,-.6,.8);
  vec2 q=p*1.3+vec2(0.,t); float cloud=noise(q)*.45;
  q=turn*q*2.1; cloud+=noise(q)*.28; q=turn*q*2.1; cloud+=noise(q)*.27;
  light+=mix(uTint,vec3(.5,.62,1.),.35)*wall*cloud*cloud*1.7;
  }
  shade=.3*(1.-smoothstep(reach*.5,reach*2.,r));`,
  },
  // Two gates open on the wings and the escort's wake runs ahead in chevrons.
  leviathan: {
    ms: 900,
    follows: true,
    paint: `
  float side=abs(p.x), grow=smoothstep(0.,.25,t);
  vec2 q=vec2((side-.72)/.62,(p.y+.12)/.24);
  light+=uTint*ring(length(q),grow,.1)*(1.-smoothstep(.55,1.,t))*1.4;
  float beam=(side-.72)*4.2, column=exp(-beam*beam)*smoothstep(-.2,.4,p.y)*(1.-smoothstep(t*10.-2.5,t*10.,p.y));
  light+=mix(uTint,vec3(1.),.3)*column*(.45+.3*noise(vec2(side*22.,p.y*1.3-t*16.)));
  for(int i=0;i<3;i++){
    float d=p.y+side*.62-t*9.5+float(i)*.95;
    light+=uTint*exp(-d*d*42.)*(1.-smoothstep(.4,3.6,side))*(.85-.2*float(i));
  }`,
  },
  // A dawn comes up from behind the ship and draws the lanes it is about to burn.
  oriole: {
    ms: 900,
    paint: `
  float up=smoothstep(0.,.75,t), sun=1.35+.35*up;
  float y=p.y-t*7.5, band=exp(-y*y*.9), line=exp(-y*y*60.);
  light+=mix(vec3(1.,.42,.36),vec3(1.,.8,.4),smoothstep(-1.2,1.,y))*band*.42*(1.-smoothstep(1.,9.,abs(p.x)));
  light+=vec3(1.,.93,.72)*line*(1.-smoothstep(.5,8.,abs(p.x)))*1.1;
  float disc=1.-smoothstep(sun-.03,sun,r), stripe=smoothstep(.1,.24,abs(fract(p.y*4.+t)-.5)+max(0.,p.y)*.4);
  light+=mix(vec3(1.,.36,.3),vec3(1.,.82,.36),clamp(.5+p.y/sun*.5,0.,1.))*disc*stripe*.62;
  light+=vec3(1.,.78,.4)*ring(r,sun,.05)*.9;
  float lane=abs(p.x)/mix(.19,.45,uBeat.z), near=abs(lane-floor(lane+.5));
  float in5=1.-step(mix(1.5,2.5,uBeat.z),lane);
  light+=vec3(1.,.86,.55)*exp(-near*near*70.)*in5*smoothstep(.2,.8,p.y)*.55*up;`,
  },
  // The hands of a clock slow down and stop, and the corona keeps the hour.
  eclipse: {
    ms: 900,
    follows: true,
    paint: `
  float a=atan(p.x,p.y+.0001), slow=1.-pow(1.-t,3.), size=1.5*smoothstep(0.,.3,t);
  if(r>size-.06 && r<size+3.4){
    float flare=noise(vec2(a*3.,r*.6-t))*.6+noise(vec2(a*8.,r-t*2.))*.4;
    light+=uTint*exp(-max(0.,r-size)*(1.5+2.4*flare))*smoothstep(size-.06,size+.02,r)*(1.-smoothstep(size+2.,size+3.4,r))*.8;
  }
  light+=mix(uTint,vec3(1.),.5)*ring(r,size,.03);
  for(int i=0;i<3;i++){
    float at=1.9+float(i)*1.35, open=smoothstep(.06*float(i),.25+.06*float(i),t);
    float turn=a+slow*(i==1?-1.:1.)*(1.2-.3*float(i)), notch=abs(fract(turn*1.9099+.5)-.5);
    light+=uTint*ring(r,at,.02)*.55*open;
    light+=mix(uTint,vec3(1.),.35)*ring(r,at,.13)*(1.-smoothstep(.02,.05,notch))*open;
  }
  vec2 h=vec2(sin(slow*5.),cos(slow*5.));
  float hand=min(9.,abs(p.x*h.y-p.y*h.x)*37.4);
  light+=vec3(1.,.95,.85)*exp(-hand*hand)*step(0.,dot(p,h))*(1.-smoothstep(size+2.2,size+2.6,r))*smoothstep(.3,.6,r)*.8;
  shade=.62*(1.-smoothstep(size-.05,size+.02,r))+.26*(1.-smoothstep(2.,5.5,r));`,
  },
};

const source = (paint: string) =>
  shaderSource(`
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 outTexCoord;
uniform vec4 uSpan; // view size and the hull's place in it, from the bottom left
uniform vec4 uBeat; // progress, strength, commander variant, reach
uniform vec2 uLean; // where a dash began
uniform vec3 uTint;
float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y); }
float wander(float x,float seed){ float i=floor(x),f=x-i; return mix(hash(vec2(i,seed)),hash(vec2(i+1.,seed)),f*f*(3.-2.*f)); }
float ring(float r,float at,float wide){ float d=min(9.,abs(r-at)/wide); return exp(-d*d); }
// Cell centre, then the distance to its nearest seam.
vec3 hexagon(vec2 p){
  vec2 s=vec2(1.,1.7320508), a=mod(p,s)-s*.5, b=mod(p-s*.5,s)-s*.5;
  vec2 g=dot(a,a)<dot(b,b)?a:b, d=abs(g);
  return vec3(p-g,.5-max(d.x,dot(d,vec2(.5,.8660254))));
}
void main(){
  vec2 p=(outTexCoord*uSpan.xy-uSpan.zw)/${UNIT}.;
  float t=uBeat.x, r=length(p), shade=0.;
  vec3 light=vec3(0.);
${paint}
  light*=uBeat.y;
  light=light/(1.+light*.35);
  gl_FragColor=vec4(light,shade*uBeat.y);
}`);

interface Hull {
  x: number;
  y: number;
  engineTint: number;
  hullId: ShipHullId;
  variant: boolean;
}

/** The screen-wide light of the one signature this hull carries. */
export function createSignatureLight(scene: Phaser.Scene, hull: Hull) {
  const style = STYLES[hull.hullId];
  const quad = scene.add
    .shader({ name: `Signature-${hull.hullId}`, fragmentSource: source(style.paint) }, 0, 0, 1, 1)
    .setOrigin(0)
    .setDepth(DEPTH);
  const cold = warmShader(scene);
  const span = [1, 1, 0, 0],
    beat = [0, 0, Number(hull.variant), 1],
    lean = [0, 0],
    tint = [0, 0, 0];
  let age = Infinity,
    still = false;
  const upload = () =>
    quad.setUniform('uSpan', span).setUniform('uBeat', beat).setUniform('uLean', lean).setUniform('uTint', tint);
  upload();
  function place() {
    const { width, height } = scene.scale;
    const { scrollX, scrollY } = scene.cameras.main;
    quad.setPosition(scrollX, scrollY).setScale(width, height);
    span[0] = width;
    span[1] = height;
    span[2] = hull.x - scrollX;
    span[3] = height - (hull.y - scrollY);
  }
  return {
    fire({ reach = UNIT, from = hull }: SignatureCue = {}) {
      age = 0;
      still = prefersReducedMotion();
      beat[3] = reach / UNIT;
      lean[0] = (hull.x - from.x) / UNIT;
      lean[1] = (from.y - hull.y) / UNIT;
      for (let i = 0; i < 3; i++) tint[i] = ((hull.engineTint >> (16 - i * 8)) & 255) / 255;
      place();
    },
    update(delta: number) {
      age += delta;
      const t = age / style.ms;
      const live = t < 1;
      quad.setVisible(live || cold());
      if (!live) return;
      if (style.follows) place();
      // Reduced motion holds one pose that swells and fades, with nothing sudden in it.
      beat[0] = still ? 0.42 : t;
      beat[1] = still ? 0.42 * Math.sin(Math.PI * t) ** 2 : Math.min(1, t / 0.06) * Math.min(1, (1 - t) / 0.45);
      upload();
    },
    destroy: () => quad.destroy(),
  };
}
