import type { Ground } from './ground';

/** Eight pairs of ribs along the strip: the gap at the keel, what broke off one side, and the lean. */
const RIBS = [
  [0.05, 0, -0.05],
  [0.07, 0.16, 0.1],
  [0.05, 0, 0.03],
  [0.06, -0.22, -0.12],
  [0.05, 0, -0.03],
  [0.09, -0.1, 0.06],
  [0.05, 0.24, 0.14],
  [0.06, 0, 0.04],
] as const;

function swayRibs(seconds: number, parts: number[]) {
  for (const [i, [gap, broken, lean]] of RIBS.entries()) {
    // The broken ones hang by a few rivets and swing more than the rest.
    const swing = Math.sin(seconds * 0.55 + i * 1.7) * (broken ? 0.045 : 0.008);
    parts.splice(i * 4, 4, gap, 0.125 + i * 0.25, broken, lean + swing);
  }
}

/** A dead carrier, torn open along its keel. Its ribs still arch over the pilot. */
export const bastionFall: Ground = {
  file: 'bastion-fall',
  detail: '/assets/lowpass/ribs.webp',
  veil: 0x141b24,
  ember: 0xffa04a,
  move: swayRibs,
  source: `
const float LEVEL=0., FLOOD=0., DEPTH=.18;
const vec3 AIR=vec3(.040,.066,.090), AIR_LIT=vec3(.055,.050,.052);
const vec3 VEIL_DARK=vec3(.030,.040,.054), VEIL_BODY=vec3(.16,.21,.27), VEIL_NEAR=vec3(.024,.032,.044);
const vec3 VEIL_LIT=vec3(.42,.50,.58), VEIL_FIRE=vec3(.30,.13,.03);
vec4 ribAt(vec2 q, vec4 part){
  float x=abs(q.x), gap=part.x+abs(part.z)*step(0.,q.x*part.z), reach=.66-gap;
  vec2 u=vec2((.66-x)/reach,0.);
  u.y=(q.y+part.w*(x-.66)*(part.z==0.?1.:sign(q.x)))/.15+.5;
  if(u.x<.004||u.x>.996||u.y<.01||u.y>.99) return vec4(.5,.5,0.,1.);
  return texture2D(uDetail,u);
}
vec3 surface(vec2 p, vec4 land, float h, float level, float lake, vec2 eye, out float shore){
  float time=uView.w;
  vec3 c=texture2D(uRock,strip(p)).rgb; c*=c;
  float lum=dot(c,vec3(.3,.5,.2)), hot=max(0.,c.r-c.b*1.25), cool=max(0.,min(c.g,c.b)-c.r*1.7);
  c*=.34+1.25*lum;
  c=mix(c,c*vec3(.72,.95,1.3),.5);
  // Rooms that never lost power flicker, each on its own circuit.
  float flick=.75+.25*step(.12,noise(vec2(time*3.1,floor(p.y*8.)*3.7+floor(p.x*8.))));
  c+=(vec3(.85,.36,.07)*smoothstep(.10,.6,hot)+vec3(.02,.34,.44)*smoothstep(.10,.5,cool)*step(.10,h))*flick*1.05;
  shore=1.-smoothstep(.03,.2,h);
  if(uVeil.w<.5) return c;
  const vec3 SUN=vec3(-.60,.36,.71);
  vec2 high=vec2(.5,uView.z)+eye*.72;
  for(int i=0;i<8;i++){
    vec4 part=uPart[i];
    vec2 q=high-vec2(.5,part.y); q.y-=LONG*floor(q.y/LONG+.5);
    if(abs(q.y)>.2) continue;
    vec2 below=q-vec2(.040,-.034);
    c*=1.-.66*smoothstep(.1,.4,ribAt(below,part).b);
    vec4 g=ribAt(q,part);
    float body=smoothstep(.12,.34,g.b);
    if(body<=0.) continue;
    vec2 n=g.rg*2.-1.; n.x*=-sign(q.x);
    vec3 m=vec3(n,sqrt(max(.05,1.-dot(n,n))));
    float key=max(0.,dot(m,SUN)), rust=smoothstep(.46,.66,smoke(q*7.+part.xy*9.));
    vec3 metal=mix(vec3(.040,.066,.088),vec3(.115,.046,.020),rust*.75)*(.5+.8*g.b);
    vec3 lit=metal*(vec3(.24,.36,.55)+vec3(1.7,1.75,1.8)*key);
    lit+=vec3(.16,.22,.27)*smoothstep(.55,.8,m.z)*smoothstep(.55,.75,smoke(q*13.+3.))*.35;
    lit+=vec3(.12,.24,.34)*max(0.,m.y)*(1.-m.z);
    c=mix(c,lit,body);
  }
  // Frost still falls through the hull, near and far.
  for(int i=0;i<2;i++){
    float k=float(i);
    vec2 s=(vec2(0.,uView.z*(1.3+k*.5))+eye*(1.-.25*k))*(26.-9.*k)+vec2(time*(.5+.3*k),time*.4);
    vec2 cell=floor(s); float seed=fract(sin(dot(cell,vec2(12.9,78.2)))*437.5);
    vec2 o=fract(s)-.5-.3*vec2(seed-.5,fract(seed*7.)-.5);
    c+=vec3(.30,.36,.42)*step(.72,seed)*(1.-smoothstep(.0,.07+.03*k,length(o)))*(.3+.3*k);
  }
  return c;
}`,
};
