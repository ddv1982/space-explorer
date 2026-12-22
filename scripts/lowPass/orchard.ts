import { library, lit } from './library';

/** Aurelia from above: a garden in autumn along green water, under what is left of its golden shell. */
export const orchard =
  library +
  /* glsl */ `
const vec3 SUN=vec3(-.50,.46,.62), KEY=vec3(2.35,1.90,1.30), SKY=vec3(.16,.26,.36);
const float RISE=.25, TAU=6.2831853;
/** Temples: where, and how large. */
const vec3 SPOTS[5]=vec3[5](vec3(.205,.24,1.),vec3(.800,.58,.85),vec3(.170,1.06,.8),vec3(.815,1.36,1.),vec3(.215,1.72,.9));
float canal(float y){ float t=y*3.14159265; return .5+.050*sin(t+.9)+.028*sin(3.*t+.4); }
struct Temple { vec2 q; float d, s; };
Temple temple(vec2 p){
  Temple t; t.d=9.;
  for(int i=0;i<5;i++){
    vec2 q=p-SPOTS[i].xy; q.y-=LONG*floor(q.y/LONG+.5); q/=SPOTS[i].z; float d=length(q);
    if(d<t.d){ t.d=d; t.q=q; t.s=SPOTS[i].z; }
  }
  return t;
}
/** Distance from the water's edge: positive on land. */
float bank(vec2 p){
  float wide=.105+.055*noise(p+3.,2.)+.020*noise(p,9.);
  return abs(p.x-canal(p.y))-wide;
}
// Terraces step up from the water between pale walls.
vec2 terrace(float d){
  float t=max(0.,d)*17.; float step_=floor(t), f=fract(t);
  return vec2(min(step_,5.),f);
}
struct Tree { float h, id, edge; };
Tree tree(vec2 p, float f, float cover){
  Tree best; best.h=0.; best.id=0.; best.edge=0.;
  vec2 i=floor(p*f), u=fract(p*f);
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){
    vec2 g=vec2(x,y), c=i+g; c.y=mod(c.y,LONG*f); float id=hash(c+f);
    vec2 o=hash2(c+f*2.)*.7+.15; vec2 q=g+o-u; float r=.34+.24*hash(c+7.);
    if(id>cover) continue;
    float a=atan(q.y,q.x), d=length(q)/(r*(1.+.10*sin(a*5.+id*40.)+.07*sin(a*9.+id*90.)));
    if(d<1.){ float h=sqrt(1.-d*d)*r/f; if(h>best.h){ best.h=h; best.id=hash(c+13.); best.edge=d; } }
  }
  return best;
}
/** Shell plates still hanging overhead. x: height above the plate's edge, y: identity, z: distance to its edge. */
vec3 shell(vec2 p){
  vec2 bent=p+.03*vec2(noise(p,5.)-.5,noise(p+2.,5.)-.5);
  vec2 c=plates(bent,5.); float side=abs(p.x-.5);
  float kept=step(1.12-1.62*smoothstep(.27,.46,side),c.y);
  float d=c.x-.085-.03*noise(p,13.);
  return vec3(kept*step(0.,d),c.y,d);
}
bool bridge(vec2 p, out vec2 q){
  q=vec2(p.x-.5,p.y-.80-.03*(p.x-.5)); vec2 r=vec2(p.x-.5,p.y-1.88+.05*(p.x-.5));
  if(abs(r.y)<abs(q.y)) q=r;
  return abs(q.y)<.0125;
}
float ground(vec2 p, float d){ vec2 t=terrace(d); return .07+.072*t.x+.020*step(t.y,.10)+.10*smoothstep(.30,.42,d); }
float relief(vec2 p){
  vec3 s=shell(p);
  float d=bank(p); Temple t=temple(p); vec2 q;
  float h;
  if(d<0.) h=.03+.006*noise(p,60.);
  else {
    h=ground(p,d);
    if(t.d>.078){
      float cover=.30+.75*smoothstep(.35,.62,noise(p+5.,7.));
      Tree big=tree(p,21.,cover), small=tree(p+.37,44.,cover*.9);
      h+=max(big.h*2.6,small.h*2.5)*smoothstep(.0,.006,d);
    }
  }
  if(t.d<.078&&d>-.01){
    // A dome on a drum, a ring of columns, and a paved court with a pool.
    float base=ground(p,max(d,.03)); float a=atan(t.q.y,t.q.x);
    h=base+.012;
    h=max(h,base+.055*step(abs(t.d-.071),.0045));
    vec2 col=vec2((fract(a/TAU*26.)-.5)/26.*TAU*t.d,t.d-.056);
    h=max(h,base+.15*step(length(col),.0032));
    h=max(h,base+.165*step(abs(t.d-.056),.0024));
    h=max(h,base+.12*step(t.d,.038));
    h=max(h,base+.12+.030*sqrt(max(0.,1.-pow(t.d/.030,2.)))*4.);
    h=max(h,base+.24*step(t.d,.0042)+.02);
    h=max(h,base+.13*step(abs(abs(t.q.x)-.046),.009)*step(abs(t.q.y),.009));
  }
  if(bridge(p,q)){
    // Aqueducts stride across the water on tall arches.
    float deck=.40+.025*step(.0085,abs(q.y))-.02*step(abs(q.y),.0045);
    h=max(h,deck);
  }
  // The shell's rim slopes. A sheer edge would fray when the view leans past it.
  if(s.x>.5) h=mix(h,.54+.07*smoothstep(0.,.10,s.z)+.03*eroded(p,14.)-.025*smoothstep(.012,.0,plates(p,21.).x),smoothstep(0.,.022,s.z));
  return h;
}
vec3 glow(vec2 p, float h){
  vec3 s=shell(p);
  // Sunlight still runs through the seams of the shell.
  if(s.x>.5) return vec3(2.6,1.25,.25)*(smoothstep(.020,.0,s.z)*.9+smoothstep(.0075,.002,plates(p,21.).x)*.30*step(.4,noise(p,6.)));
  return vec3(0.);
}
vec4 paint(vec2 p, float h, vec3 n){
  float wear=fbm(p,28.); vec3 s=shell(p);
  if(s.x>.5){
    vec3 gold=mix(vec3(.20,.105,.035),vec3(.52,.33,.12),wear); gold=mix(gold,vec3(.13,.075,.05),step(.6,plates(p,21.).y)*.5);
    return vec4(gold,.55);
  }
  vec2 q; float d=bank(p); Temple t=temple(p);
  if(bridge(p,q)&&h>.37) return vec4(abs(q.y)<.0045?vec3(.05,.22,.27):vec3(.70,.64,.55)*(.7+.5*wear),abs(q.y)<.0045?.8:.2);
  if(t.d<.078&&d>-.01){
    vec3 stone=mix(vec3(.62,.56,.48),vec3(.86,.80,.70),wear);
    if(t.d<.030) stone=mix(vec3(.72,.42,.10),vec3(.95,.66,.22),wear);
    if(t.d>.040&&t.d<.052) stone=vec3(.10,.30,.32);
    return vec4(stone,t.d<.030?.7:.25);
  }
  if(d<0.){
    // Shallow over pale stone at the edge, deep down the middle.
    float deep=smoothstep(.0,-.075,d);
    vec3 bed=mix(vec3(.11,.34,.34),vec3(.018,.095,.130),deep);
    return vec4(bed*(.75+.5*wear),.75);
  }
  vec2 l=terrace(d);
  float base=ground(p,d);
  if(h>base+.012){
    // Autumn, with a few trees that have not heard yet.
    float id=tree(p,21.,2.).id; Tree big=tree(p,21.,1.); float pick=hash(vec2(floor(id*97.),3.));
    float drift=noise(p+1.,4.);
    vec3 leaf=mix(vec3(.46,.27,.050),vec3(.62,.43,.085),pick);
    leaf=mix(leaf,vec3(.36,.150,.060),step(.80,pick*.6+drift*.6));
    leaf=mix(leaf,vec3(.085,.24,.115),step(.60,1.-drift+.25*(pick-.5)));
    return vec4(leaf*(.40+.80*fbm(p,90.)),.08);
  }
  if(l.y<.10&&l.x>0.) return vec4(vec3(.70,.63,.53)*(.6+.6*wear),.2);
  vec3 grass=mix(vec3(.10,.17,.065),vec3(.26,.27,.09),wear);
  grass=mix(grass,vec3(.56,.47,.34),smoothstep(.012,.0,d)+step(.86,l.y)*.8);
  return vec4(grass,.10);
}
vec3 sheet(vec2 p, float h){
  float soft=h*2.;
  for(int i=0;i<16;i++){ float a=float(i)*2.39996; soft+=relief(p+vec2(cos(a),sin(a))*(1.+float(i)*.2)/uSize.x); }
  float d=bank(p), over=max(step(.5,shell(p).x),step(.2,h)*step(d,0.));
  // Green: how near the bank, for foam and falls. Blue: open water.
  return vec3(soft/18.,smoothstep(.05,.0,abs(d)),(1.-over)*smoothstep(.002,-.004,d));
}
` +
  lit;
