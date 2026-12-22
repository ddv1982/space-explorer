import { library, lit } from './library';

/** Bastion Fall from above: a carrier split along its keel, with its rooms open to the frost. */
export const carcass =
  library +
  /* glsl */ `
const vec3 SUN=vec3(-.66,.40,.58), KEY=vec3(2.9,2.95,3.1), SKY=vec3(.16,.34,.62);
const float RISE=.22;
float keel(float y){ float t=y*3.14159265; return .5+.022*sin(t+.6)+.012*sin(3.*t); }
// Torn plate: long steps, then teeth where the metal gave way.
float torn(vec2 p, float seed){
  float s=sign(p.x-keel(p.y));
  vec2 q=vec2(s*.37+seed,p.y);
  return .05*(noise(q,5.)-.5)+.022*(noise(q+3.,17.)-.5)+.012*(abs(fract(p.y*38.+seed)-.5)-.25)*step(.4,noise(q+5.,11.));
}
float level_(vec2 p, out float tier){
  float d=abs(p.x-keel(p.y));
  float a=step(.0,d-.105-torn(p,1.)), b=step(0.,d-.185-torn(p,2.)), c=step(0.,d-.285-torn(p,3.)), e=step(0.,d-.385-torn(p,4.));
  tier=a+b+c+e;
  return .10*a+.13*b+.15*c+.19*e;
}
float hull(vec2 p){ // outer skin, thinning towards the breach
  vec4 a=panels(p,3.,3), b=panels(p+.2,10.,3);
  float h=.018*(a.y-.5)+.012*(b.y-.5)-.03*(1.-smoothstep(.0015,.004,a.x))-.012*(1.-smoothstep(.0008,.002,b.x));
  return h-.05*step(.94,b.y)*smoothstep(.002,.004,b.x);
}
float rooms(vec2 p, float tier, out float wall, out float id){
  vec4 a=panels(p+tier*.23,4.,4);
  wall=1.-smoothstep(.0035,.0048,a.x); id=a.y;
  float door=step(.36,a.z)*step(a.z,.5)*step(.6,fract(a.y*7.))+step(.3,a.w)*step(a.w,.45)*step(fract(a.y*7.),.4);
  wall*=1.-min(1.,door);
  // Racks, tanks and bunks left where they stood.
  vec4 b=panels(p+tier*.17,26.,3);
  float crate=step(.62,b.y)*smoothstep(.001,.002,b.x)*(.4+.6*fract(b.y*13.));
  vec2 g=p*18., c=floor(g); c.y=mod(c.y,LONG*18.);
  float drum=smoothstep(.36,.33,length(fract(g)-.5))*step(.9,hash(c+tier));
  return .085*wall+.03*crate*(1.-wall)+.055*drum*step(.3,fract(a.y*3.));
}
float frames(vec2 p){
  // The keel and its ladder of frames in the bottom of the breach.
  float x=p.x-keel(p.y), d=abs(x);
  float beam=1.-smoothstep(.020,.022,d);
  float lattice=step(.24,abs(fract(p.y*20.+sign(x)*x*18.)-.5));
  float rung=1.-smoothstep(.0035,.0045,abs(fract(p.y*12.)-.5)/12.);
  float pipe=sqrt(max(0.,1.-pow((d-.052)/.009,2.)));
  return max(max(beam*(.13+.03*step(.012,d)-.06*(1.-lattice)*step(d,.014)),rung*.09),pipe*.07)+.02*panels(p,30.,3).y;
}
float relief(vec2 p){
  float tier, wall, id; float base=level_(p,tier);
  float h=.05+base;
  if(tier<.5) return h+frames(p)-.02;
  if(tier>3.5) return h+.05+hull(p);
  return h+rooms(p,tier,wall,id);
}
vec3 glow(vec2 p, float h){
  float tier, wall, id; level_(p,tier);
  if(tier<.5){
    // Emergency lamps still burn along the keel.
    vec2 q=vec2(abs(p.x-keel(p.y))-.036,fract(p.y*12.)-.5);
    float lamp=smoothstep(.0045,.002,length(q*vec2(1.,1./12.)))*step(.3,hash(vec2(mod(floor(p.y*12.),24.),sign(p.x-keel(p.y)))));
    return vec3(3.4,1.05,.16)*lamp;
  }
  if(tier>3.5) return vec3(0.);
  rooms(p,tier,wall,id);
  // A few rooms never lost power.
  float live=step(.80,fract(id*23.7));
  vec4 a=panels(p+tier*.23,4.,4);
  float strip_=smoothstep(.30,.36,a.z)*smoothstep(.70,.64,a.z)*smoothstep(.10,.13,a.w)*smoothstep(.20,.17,a.w);
  vec3 lamp=fract(id*51.)<.5?vec3(1.9,.86,.24):vec3(.16,1.0,1.25);
  return lamp*live*(1.-wall)*(.05+.9*strip_);
}
vec4 paint(vec2 p, float h, vec3 n){
  float tier, wall=0., id=0.; level_(p,tier);
  float wear=fbm(p,22.), stain=fbm(p+3.,6.), frost=smoothstep(.50,.72,fbm(p+6.,7.))*smoothstep(.75,.97,n.z);
  vec3 c;
  if(tier<.5) c=mix(vec3(.030,.032,.040),vec3(.085,.070,.060),smoothstep(.10,.18,h));
  else if(tier>3.5){
    vec4 a=panels(p,3.,3);
    c=mix(vec3(.026,.085,.125),vec3(.045,.12,.16),a.y);
    // One pale band and a worn number block run the length of the ship.
    float band=smoothstep(.004,.0,abs(abs(p.x-.5)-.455)-.012);
    c=mix(c,vec3(.34,.33,.28),band*step(.3,wear));
    c=mix(c,vec3(.34,.12,.03),step(.93,fract(a.y*17.)));
  } else {
    rooms(p,tier,wall,id);
    c=mix(vec3(.050,.056,.066),vec3(.105,.098,.085),fract(id*9.));
    c=mix(c,vec3(.16,.075,.030),step(.82,fract(id*31.))*.8);
    c=mix(c,vec3(.20,.21,.22),wall);
  }
  // Burnt metal around every tear, frost where the air got out.
  float edge=0.; for(int i=0;i<8;i++){ float t, a=float(i)*.7854; level_(p+vec2(cos(a),sin(a))*.009,t); edge+=abs(t-tier); }
  c=mix(c,vec3(.018,.014,.014),min(1.,edge*.13));
  c=mix(c,vec3(.10,.050,.026),smoothstep(.58,.7,stain)*.6);
  c*=.55+.75*wear;
  c=mix(c,vec3(.30,.37,.44),frost*.55);
  c*=.42+.58*smoothstep(.04,.42,h);
  return vec4(c,.5*(1.-frost)*(tier>3.5?1.:.5));
}
vec3 sheet(vec2 p, float h){
  float soft=h*2.;
  for(int i=0;i<16;i++){ float a=float(i)*2.39996; soft+=relief(p+vec2(cos(a),sin(a))*(1.+float(i)*.2)/uSize.x); }
  return vec3(soft/18.,fbm(p+2.2,16.),fbm(p+8.,5.));
}
` +
  lit;

/** One rib, root at the left: normal in red and green, height in blue. Zero blue is empty space. */
export const ribs =
  library +
  /* glsl */ `
float spine(float x){ return .46+.20*x*x-.05*x; }
float rib(vec2 u){
  float half_=mix(.30,.10,smoothstep(0.,1.,u.x)), y=(u.y-spine(u.x));
  float broken=.93+.05*noise(vec2(u.y*.5+.3,.3),24.)+.03*step(.5,fract(u.y*13.));
  float in_=smoothstep(0.,.010,half_-abs(y))*step(u.x,broken);
  float v=abs(y)/half_;
  float flange=smoothstep(.70,.74,v);
  float h=.44+.30*flange+.06*smoothstep(.98,.90,v);
  // Lightening holes, bigger near the root.
  float n=u.x*9., hole=length(vec2((fract(n)-.5)/9.*2.,y)/vec2(1.,1.));
  float r=min(.086,half_*.50);
  float open=smoothstep(r-.012,r,hole);
  h+=.10*(1.-smoothstep(r,r+.022,hole))*open;
  // Stiffeners between the holes, rivets along the flange.
  h+=.12*(1.-smoothstep(.006,.010,abs(fract(n+.5)-.5)/9.*2.))*(1.-flange);
  float rivet=length(vec2((fract(u.x*60.)-.5)/60.*2.,abs(y)-half_*.86)); h+=.07*(1.-smoothstep(.004,.007,rivet));
  // A torn strip of skin still hangs on.
  float cut=noise(u*vec2(.5,.5)+.7,9.); h-=.10*step(.66,cut)*(1.-flange);
  h+=.014*(noise(u*.5,60.)-.5);
  return h*in_*open;
}
void main(){
  vec2 u=vec2(gl_FragCoord.x/uSize.x, gl_FragCoord.y/uSize.y);
  float e=1.6/uSize.x;
  vec2 g=vec2(rib(u+vec2(e,0.))-rib(u-vec2(e,0.)),(rib(u+vec2(0.,e*2.))-rib(u-vec2(0.,e*2.))))/(4.*e);
  vec3 m=normalize(vec3(-g*.11,1.));
  ink=vec4(m.xy*.5+.5,rib(u),1.);
}`;
