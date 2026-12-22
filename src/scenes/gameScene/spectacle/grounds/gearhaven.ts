import type { Ground } from './ground';

/** Drive gears stand on alternating sides of the shaft: centre in strip widths, radius, the pinion's bearing. */
const TRAINS = [
  [0.16, 0.25, 0.23, 0.35],
  [0.87, 0.82, 0.24, 3.5],
  [0.12, 1.32, 0.22, -0.42],
  [0.89, 1.74, 0.23, 2.75],
] as const;
const [WHEEL, PINION] = [24, 16];
/** Teeth of both gears share this line, as a fraction of the outer radius. */
const PITCH = 0.935;

/** Wheels and pinions stay in mesh: a tooth of one always meets a gap of the other. */
function turnGears(seconds: number, parts: number[]) {
  for (const [i, [x, y, r, bearing]] of TRAINS.entries()) {
    const turn = (i % 2 ? -1 : 1) * (seconds * 0.16 + i);
    const small = (r * PINION) / WHEEL;
    const reach = (r + small) * PITCH;
    const mesh = (Math.PI - WHEEL * (bearing - turn)) / PINION;
    parts.splice(i * 8, 4, x, y, r, turn);
    // A negative radius picks the pinion's half of the sheet.
    const [px, py] = [x + Math.cos(bearing) * reach, y + Math.sin(bearing) * reach];
    parts.splice(i * 8 + 4, 4, px, (py + 2) % 2, -small, bearing + Math.PI - mesh);
  }
}

/** A brass clockwork the size of a world. Its gears turn over the furnace shaft. */
export const gearhaven: Ground = {
  file: 'gearhaven',
  detail: '/assets/lowpass/gears.webp',
  veil: 0x17120c,
  ember: 0xffb040,
  move: turnGears,
  source: `
const float LEVEL=0., FLOOD=0., DEPTH=.24;
const vec3 AIR=vec3(.030,.052,.060), AIR_LIT=vec3(.030,.066,.074);
const vec3 VEIL_DARK=vec3(.034,.030,.032), VEIL_BODY=vec3(.25,.19,.13), VEIL_NEAR=vec3(.028,.024,.026);
const vec3 VEIL_LIT=vec3(.62,.42,.20), VEIL_FIRE=vec3(.40,.17,.03);
vec4 gearAt(vec2 q, vec4 part){
  float r=abs(part.z), a=part.w, s=sin(a), k=cos(a);
  vec2 u=vec2(k*q.x+s*q.y,k*q.y-s*q.x)/r/1.02*.5+.5;
  return texture2D(uDetail,vec2((u.x+step(part.z,0.))*.5,u.y));
}
vec3 surface(vec2 p, vec4 land, float h, float level, float lake, vec2 eye, out float shore){
  float time=uView.w;
  vec3 c=texture2D(uRock,strip(p)).rgb; c*=c;
  c*=.42+1.5*dot(c,vec3(.3,.5,.2));
  shore=1.-smoothstep(.02,.16,h);
  // Cold oil mist fills the shaft, so the furnaces below read as points of fire.
  float fire=smoothstep(.05,.3,c.r-c.b);
  c+=vec3(.004,.022,.027)*shore*(1.-fire)*(.5+smoke(p*vec2(9.,6.)+vec2(0.,time*.06)));
  c+=vec3(.55,.16,.02)*shore*fire*(.7+.5*sin(time*1.3+p.y*8.));
  if(uVeil.w<.5) return c;
  const vec3 SUN=vec3(-.56,.42,.71);
  vec2 high=vec2(.5,uView.z)+eye*.80;
  for(int i=0;i<8;i++){
    vec4 part=uPart[i];
    float r=abs(part.z);
    vec2 q=high-part.xy; q.y-=LONG*floor(q.y/LONG+.5);
    float d=length(q);
    vec2 below=q-vec2(.034,-.026);
    if(length(below)<r) c*=1.-.72*smoothstep(.1,.45,gearAt(below,part).b);
    if(d>r*1.01) continue;
    vec4 g=gearAt(q,part);
    float body=smoothstep(.16,.42,g.b);
    vec2 n=g.rg*2.-1.; float s=sin(part.w), k=cos(part.w);
    n=vec2(k*n.x-s*n.y,s*n.x+k*n.y);
    vec3 m=vec3(n,sqrt(max(.05,1.-dot(n,n))));
    float key=max(0.,dot(m,SUN)), shine=pow(max(0.,dot(m,normalize(SUN+vec3(0.,0.,1.)))),36.);
    float patina=smoothstep(.45,.7,smoke(q*9.+part.xy*7.));
    vec3 metal=mix(vec3(.105,.058,.020),vec3(.024,.062,.056),patina*.7)*(.55+.6*g.b);
    vec3 lit=metal*(vec3(.20,.26,.40)+vec3(2.6,1.75,.95)*key)+metal*vec3(5.,3.4,1.8)*shine*(1.-patina);
    // Fire from the shaft catches the undersides near the middle.
    lit+=metal*vec3(2.6,.8,.12)*(1.-smoothstep(.0,.30,abs(eye.x)))*max(0.,-m.y+.15);
    // A cold edge towards the sky lifts each wheel off the works.
    lit+=vec3(.10,.24,.30)*(1.-m.z)*(1.-m.z)*max(0.,.3+dot(m.xy,vec2(.5,.7)));
    c=mix(c,lit,body);
  }
  return c;
}`,
};
