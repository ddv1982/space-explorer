import { library, lit } from './library';

/** Vesper Nine from above: sand raked into rings by sound, around choirs of crystal pipes. */
export const chorale =
  library +
  /* glsl */ `
const vec3 SUN=vec3(-.66,.40,.50), KEY=vec3(2.5,1.75,2.5), SKY=vec3(.25,.24,.72);
const float RISE=.21;
const float PIPE=2./(1.7320508*58.); // pipe spacing: 58 double rows fill the strip

float lane(float y){ float t=y*3.14159265; return .5+.05*sin(t+.7)+.03*sin(3.*t+2.); }
// Nearest choir: distance from its centre, its radius, its id, and how much nearer it is than the next.
vec4 choir(vec2 p){
  float f=3.; vec2 q=p*f, i=floor(q); vec4 best=vec4(9.,0.,0.,0.); float second=9.;
  for(int y=-2;y<=2;y++) for(int x=-2;x<=2;x++){
    vec2 c=i+vec2(x,y), w=vec2(c.x,mod(c.y,LONG*f)), k=hash2(w+11.);
    vec2 root=(c+.18+.64*k)/f; float id=hash(w+3.7);
    // The lane stays open. Great choirs stand to either side.
    float side=abs(root.x-lane(root.y)), size=mix(.018,.120,smoothstep(.10,.34,side))*(.62+.6*id);
    // No choir is a true circle, and no ring stays one.
    vec2 away=p-root; float a=atan(away.y,away.x);
    float lobe=1.+.16*sin(a*2.+id*40.)+.12*sin(a*3.+id*90.)+.07*sin(a*5.+id*20.);
    float d=length(away)/mix(lobe,1.,smoothstep(.05,.4,length(away)))-size*.6;
    if(d<best.x){ second=best.x; best=vec4(d,size,id,0.); best.w=size; } else second=min(second,d);
  }
  return vec4(best.x+best.y*.6,best.y,best.z,second-best.x);
}
// Hexagonal pipes: centre of the nearest one, and the distance to its edge.
vec3 pipe(vec2 p){
  vec2 r=vec2(PIPE,PIPE*1.7320508), h=r*.5;
  vec2 a=mod(p,r)-h, b=mod(p-h,r)-h, g=dot(a,a)<dot(b,b)?a:b, q=abs(g);
  return vec3(p-g,PIPE*.5-max(q.x,q.x*.5+q.y*.8660254));
}
// Height, light in the pipe, distance to its edge. Negative where sand lies.
vec3 organ(vec2 p){
  vec3 cell=pipe(p); vec4 c=choir(cell.xy);
  float n=hash(vec2(floor(cell.x/PIPE*2.+.5),mod(floor(cell.y/PIPE*1.1547+.5),116.))+5.);
  float inner=c.x/(c.y*(.74+.5*n));
  if(inner>1.) return vec3(-1.);
  // Ranks step up to one tall voice in the middle.
  float rank=floor((1.-inner)*5.+n*1.4)/6.;
  float tall=.22+(.26+4.2*c.y)*rank+.07*n;
  tall*=1.-.10*(1.-smoothstep(0.,.0032,cell.z));
  if(cell.z<.0007) return vec3(-1.);
  return vec3(tall,rank,cell.z);
}
float sand(vec2 p){
  vec4 c=choir(p);
  float dune=fbm(p+.06*noise(p,3.),3.), warp=(fbm(p,5.)-.5)*.05;
  float open=smoothstep(.03,.30,abs(p.x-lane(p.y)));
  float ring=.5+.5*sin((c.x+warp)*440.);
  // Rings are cut deep near the pipes. Where two songs meet they cancel out.
  float cut=smoothstep(.30,.02,c.x)*smoothstep(.004,.07,c.w)*smoothstep(.22,.5,fbm(p+7.,4.));
  float skirt=.07*exp(-max(0.,c.x-c.y*.7)*22.);
  return .02+.30*dune*(.45+.75*open)+skirt*(.4+.6*open)+.028*pow(ring,1.5)*cut+.006*fbm(p,40.);
}
float relief(vec2 p){ return clamp(max(sand(p),organ(p).x),0.,1.); }
vec3 voice(float id){ return mix(vec3(.46,.12,.95),vec3(.10,.46,.92),smoothstep(.55,.8,id)); }
vec3 glow(vec2 p, float h){
  vec3 o=organ(p); vec4 c=choir(p);
  if(o.x<=sand(p)) return voice(c.z)*.085*exp(-max(0.,c.x-c.y*.62)*46.);
  // Tall pipes hold more light. It rises to a bright rim.
  float rim=1.-smoothstep(.0008,.0036,o.z);
  return voice(c.z)*(.05+.60*o.y*o.y)*(.45+1.1*rim);
}
vec4 paint(vec2 p, float h, vec3 n){
  vec3 o=organ(p); float wear=fbm(p,26.);
  if(o.x<=sand(p)){
    float band=fbm(vec2(p.x*.35,p.y)+.05*noise(p,4.),5.);
    // Pale dust lies on the heights. The hollows keep a dark violet glaze.
    vec3 dust=mix(vec3(.016,.010,.040),vec3(.062,.040,.105),smoothstep(.3,.7,band));
    dust=mix(dust,vec3(.21,.155,.255),smoothstep(.13,.27,h+.05*(wear-.5)));
    return vec4(dust*(.65+.7*wear),.10);
  }
  vec4 c=choir(p);
  vec3 body=mix(vec3(.13,.08,.24),vec3(.44,.38,.60),o.y)*(.7+.5*wear);
  return vec4(mix(body,voice(c.z)*.4,.25),.85);
}
vec3 sheet(vec2 p, float h){
  vec4 c=choir(p); vec3 o=organ(p);
  float soft=h*2.;
  for(int i=0;i<16;i++){ float a=float(i)*2.39996; soft+=relief(p+vec2(cos(a),sin(a))*(1.+float(i)*.2)/uSize.x); }
  // Where a ring of light is on its way out, and whether pipes stand here.
  return vec3(soft/18.,min(1.,c.x*2.2),o.x>sand(p)?.5+.5*o.y:.4*c.z);
}
` +
  lit;
