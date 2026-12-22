import { library, lit } from './library';

/** Lumen Gate's ring plane from above: rivers of ice, each block the size of a house, with the night side below. */
export const rings =
  library +
  /* glsl */ `
const vec3 SUN=vec3(.66,.30,.40), KEY=vec3(1.75,1.62,1.45), SKY=vec3(.10,.24,.40);
const float RISE=.22;
/** Across the plane. The rings lean and swell a little, so the bands never look ruled. */
float lane(vec2 p){ float t=p.y*3.14159265; return p.x+.022*sin(t+.6)+.010*sin(2.*t+2.); }
float ringlet(float x){ return .5*noise(vec2(x,.3),17.)+.32*noise(vec2(x,.9),46.)+.18*noise(vec2(x,1.4),110.); }
/** How much ice there is. Two clean gaps, a fine-grained middle and crowded shoulders. */
float crowd(vec2 p){
  float x=lane(p), side=abs(x-.5);
  float full=.27+.49*smoothstep(.10,.34,side)+1.9*(ringlet(x)-.5);
  full*=smoothstep(.006,.022,abs(x-.285))*smoothstep(.004,.016,abs(x-.742));
  // A moonlet has ploughed a wake through one shoulder.
  return clamp(full+.22*(fbm(p,5.)-.5),0.,1.);
}
/** One block in each cell of a lattice: height, a value of its own, and how near its edge the point is. */
vec3 blocks(vec2 p, vec2 shift, float f, vec3 grow){
  vec2 q=(p+shift)*f, i=floor(q); vec3 best=vec3(0.);
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){
    vec2 c=i+vec2(x,y), w=vec2(c.x,mod(c.y,LONG*f)); float id=hash(w+f*3.1);
    vec2 o=.2+.6*hash2(w+f), d=q-c-o;
    if(dot(d,d)>.42) continue;
    // A whole block stands or falls by the ring it lies in.
    vec2 home=(c+o)/f-shift; float room=grow.x*crowd(home)-grow.y;
    if(grow.z>0.) room*=smoothstep(.14,.30,abs(lane(home)-.5));
    if(id>room) continue; float a=id*57.; d=vec2(cos(a)*d.x+sin(a)*d.y,cos(a)*d.y-sin(a)*d.x);
    float r=.20+.36*hash(w+f*5.7); d.y*=.72+.5*hash(w+2.);
    // Broken ice: an octagon with one flat face worn round.
    vec2 b=abs(d); float edge=max(max(b.x,b.y),(b.x+b.y)*.76)/r; edge=mix(edge,length(d)/r,.35);
    if(edge>=1.) continue;
    float top=min(1.,(1.-edge)*3.2)*(.55+.45*hash(w+8.))+.16*dot(d/r,vec2(cos(id*9.),sin(id*9.)))*(1.-edge);
    if(top>best.x) best=vec3(top,id,edge);
  }
  return best;
}
struct Ice { float h, id, edge, size; };
Ice ice(vec2 p){
  Ice best=Ice(0.,0.,1.,0.);
  vec3 b=blocks(p,vec2(0.),6.,vec3(.80,.42,1.)); if(b.x>0.) best=Ice(b.x,b.y,b.z,1.);
  b=blocks(p,vec2(.17),13.,vec3(.95,.42,1.)); if(b.x*.70>best.h) best=Ice(b.x*.70,b.y,b.z,.8);
  b=blocks(p,vec2(.3),31.,vec3(.85,.20,0.)); if(b.x*.38>best.h) best=Ice(b.x*.38,b.y,b.z,.5);
  b=blocks(p,vec2(.6),70.,vec3(1.,.08,0.)); if(b.x*.20>best.h) best=Ice(b.x*.20,b.y,b.z,.26);
  b=blocks(p,vec2(.1),150.,vec3(1.15,0.,0.)); if(b.x*.10>best.h) best=Ice(b.x*.10,b.y,b.z,.12);
  return best;
}
float relief(vec2 p){
  Ice b=ice(p); if(b.h<=0.) return 0.;
  // Old breaks: every facet leans its own way.
  vec2 cut=plates(p+.006*fbm(p,30.),19.), small=plates(p+.4,47.);
  float lean=b.size*smoothstep(1.,.70,b.edge);
  return max(0.,b.h+lean*(.20*(cut.y-.5)+.10*(small.y-.5)+.10*(fbm(p,36.)-.5))-.03*lean*smoothstep(.10,.0,cut.x));
}
vec3 glow(vec2 p, float h){
  Ice b=ice(p); if(b.h<=0.) return vec3(0.);
  // Thin edges let the light of the aurora through.
  return vec3(.015,.12,.15)*smoothstep(.60,.95,b.edge)*b.size;
}
vec4 paint(vec2 p, float h, vec3 n){
  Ice b=ice(p); float wear=fbm(p,40.);
  if(b.h<=0.) return vec4(vec3(.010,.018,.040),.2);
  vec3 c=mix(vec3(.42,.52,.64),vec3(.86,.90,.92),smoothstep(.3,.7,wear+.3*(b.id/.9-.4)));
  // Dust has settled on some of the rings.
  c=mix(c,vec3(.62,.50,.42),smoothstep(.52,.72,ringlet(lane(p)+.31))*.55);
  c*=mix(.34,1.,smoothstep(.05,.8,b.size));
  return vec4(c*.82,.30+.4*b.size);
}
vec3 sheet(vec2 p, float h){
  float soft=h*2.;
  for(int i=0;i<16;i++){ float a=float(i)*2.39996; soft+=relief(p+vec2(cos(a),sin(a))*(1.+float(i)*.2)/uSize.x); }
  // Green: which way a block glints. Blue: nothing but the planet far below.
  return vec3(soft/18.,ice(p).id,1.-smoothstep(.0,.03,h));
}
` +
  lit;
