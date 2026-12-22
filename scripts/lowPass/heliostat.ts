import { library, lit } from './library';

/** Solenne from above: dark sails of the solar array on golden trusses, with the star burning through the gaps. */
export const heliostat =
  library +
  /* glsl */ `
const vec3 SUN=vec3(.36,.56,.60), KEY=vec3(1.55,1.35,1.30), SKY=vec3(.24,.20,.30);
const float RISE=.22, TAU=6.2831853;
/** Collector rings: where, and radius. */
const vec3 DISHES[4]=vec3[4](vec3(.155,.33,.088),vec3(.850,.82,.100),vec3(.150,1.33,.100),vec3(.845,1.79,.082));
struct Sail { vec2 u; float id, hole, edge, lane; };
Sail sail(vec2 p){
  Sail s; float f=5.; vec2 g=vec2(p.x*f,p.y*f*.5);
  // The central lane is one long unbroken wing. Beside it the panels stagger.
  s.lane=step(abs(p.x-.5),.1);
  float col=floor(g.x); g.y+=.5*mod(col,2.)*(1.-s.lane);
  vec2 c=vec2(col,mod(floor(g.y),LONG*f*.5)); s.u=fract(g); s.id=hash(c+17.);
  float far_=smoothstep(.12,.45,abs(p.x-.5));
  s.hole=(1.-s.lane)*step(s.id,.24+.26*far_);
  vec2 d=min(s.u,1.-s.u)*vec2(1.,2.)/f; s.edge=min(d.x,d.y);
  return s;
}
float dish(vec2 p, out vec2 q, out float r0){
  float best=9.; q=vec2(0.); r0=1.;
  for(int i=0;i<4;i++){ vec2 o=p-DISHES[i].xy; o.y-=LONG*floor(o.y/LONG+.5); float d=length(o)/DISHES[i].z; if(d<best){ best=d; q=o/DISHES[i].z; r0=DISHES[i].z; } }
  return best;
}
bool truss(vec2 p){
  // Four booms run the whole length, tied together every fifth of the way.
  float a=min(abs(p.x-.300),abs(p.x-.700)), b=abs(p.x-.5);
  float tie=abs(fract(p.y*2.5)-.5)/2.5;
  return a<.0105||abs(b-.104)<.0055||(tie<.0060&&b>.104);
}
float relief(vec2 p){
  vec2 q; float r0, d=dish(p,q,r0);
  if(d<1.12){
    float h=0.; if(d>.93) h=.30+.16*smoothstep(1.12,1.04,d)+.05*step(abs(d-1.02),.035);
    else if(d>.30){
      float a=atan(q.y,q.x), petal=abs(fract(a/TAU*12.)-.5)*2.;
      h=petal<.86?.30+.14*d+.05*(1.-petal):.0;
    } else h=.42+.16*step(d,.20)+.10*step(d,.10);
    float spoke=abs(fract(atan(q.y,q.x)/TAU*6.+.5)-.5)/6.*TAU*d;
    if(spoke<.030) h=max(h,.50);
    return h;
  }
  float h=0.; Sail s=sail(p);
  if(s.hole<.5&&s.edge>.0042){
    float tilt=(s.u.y-.5)*(hash(vec2(s.id,2.))-.5)*.10;
    vec2 cell=fract(p*vec2(75.,75.)); float line=min(min(cell.x,1.-cell.x),min(cell.y,1.-cell.y));
    h=.30+tilt*(1.-s.lane)-.008*smoothstep(.10,.02,line)+.028*smoothstep(.0072,.0052,s.edge);
  }
  if(truss(p)){
    float x=min(min(abs(p.x-.300),abs(p.x-.700)),abs(abs(p.x-.5)-.104));
    float web=step(.36,abs(fract(p.y*42.+(p.x>.5?.5:.0))-.5))+step(.0068,x);
    h=max(h,.40+.045*min(1.,web));
  }
  return h;
}
vec3 glow(vec2 p, float h){
  vec2 q; float r0, d=dish(p,q,r0); vec3 c=vec3(0.);
  if(d<1.12){ c+=vec3(2.9,1.7,.55)*smoothstep(.13,.04,d); c+=vec3(1.9,.85,.18)*smoothstep(.024,.008,abs(d-.965))*.8; return c; }
  Sail s=sail(p);
  if(h<.01) return vec3(1.25,.50,.09)*.8;
  // Running lights where booms meet ties.
  float tie=abs(fract(p.y*2.5)-.5)/2.5, x=min(abs(p.x-.300),abs(p.x-.700));
  c+=vec3(.50,1.5,2.0)*smoothstep(.0045,.002,length(vec2(x,tie)));
  return c;
}
vec4 paint(vec2 p, float h, vec3 n){
  float wear=fbm(p,30.); vec2 q; float r0, d=dish(p,q,r0); Sail s=sail(p);
  if(h<.01) return vec4(vec3(.5,.20,.05),.0);
  if(d<1.12){
    vec3 gold=mix(vec3(.34,.21,.085),vec3(.74,.52,.24),wear);
    return vec4(d<.93&&d>.30?mix(vec3(.60,.48,.34),vec3(.88,.76,.56),wear):gold,.65);
  }
  if(truss(p)) return vec4(mix(vec3(.24,.16,.085),vec3(.62,.44,.22),wear),.5);
  // Cells drink the light: midnight blue, with copper between them.
  vec2 cell=fract(p*vec2(75.,75.)); float line=min(min(cell.x,1.-cell.x),min(cell.y,1.-cell.y));
  vec3 blue=mix(vec3(.018,.030,.085),vec3(.045,.070,.185),hash(floor(p*75.)+3.)); blue*=.8+.5*s.id;
  vec3 c=mix(vec3(.20,.12,.065),blue,smoothstep(.03,.09,line));
  if(s.edge<.0072) c=vec3(.42,.31,.18)*(.6+.6*wear);
  // A few old panels have been patched with whatever was left.
  if(step(.90,s.id)>.5&&s.lane<.5) c=mix(c,vec3(.17,.145,.15),.8);
  return vec4(c,.70);
}
vec3 sheet(vec2 p, float h){
  float soft=h*2.;
  for(int i=0;i<16;i++){ float a=float(i)*2.39996; soft+=relief(p+vec2(cos(a),sin(a))*(1.+float(i)*.2)/uSize.x); }
  Sail s=sail(p); vec2 q; float r0;
  // Green: when a panel turns and catches the star. Blue: the star itself.
  return vec3(soft/18.,dish(p,q,r0)<1.12?.5:s.id,1.-smoothstep(.005,.05,h));
}
` +
  lit;
