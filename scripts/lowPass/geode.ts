import { library, lit } from './library';

/** Korra Vale from above: a cracked geode. Blades of crystal lean away from a dark, winding chasm. */
export const geode =
  library +
  /* glsl */ `
const vec3 SUN=vec3(.60,.50,.62), KEY=vec3(3.1,2.2,2.6), SKY=vec3(.26,.30,.74);
const float RISE=.27;
float chasm(float y){ float t=y*3.14159265; return .5+.085*sin(t+1.9)+.045*sin(2.*t+.3)+.018*sin(5.*t+2.); }
float bank(vec2 p){ return abs(p.x-chasm(p.y))+.030*(fbm(p,6.)-.5)-.085; }

// One six-sided blade lying outwards: height, id, and how far the point is from its spine.
vec3 blade(vec2 q, vec2 dir, float len, float wide, float tall, float id){
  float u=dot(q,dir)/len, v=dot(q,vec2(-dir.y,dir.x))/wide, s=abs(v+.22*(id-.5));
  float edge=min(min(1.,(1.-u)*(1.9+id)),.5+(u+.12)*4.);
  if(u<-.12||u>1.||s>edge) return vec3(-1.);
  float roof=max(0.,s-.34)*.55+max(0.,u-(1.-.52/(1.9+id)))*1.1;
  float h=tall*(.38+.62*max(0.,u))*(1.-roof);
  // Worn edges, so the sides are slopes and not cliffs.
  h*=.45+.55*smoothstep(0.,.3,edge-s);
  return vec3(h,id,v);
}
vec3 cluster(vec2 p, float f, float share, float size, float lift){
  vec3 best=vec3(-1.,0.,0.);
  vec2 i=floor(p*f);
  for(int y=-2;y<=2;y++) for(int x=-2;x<=2;x++){
    vec2 c=i+vec2(x,y), w=vec2(c.x,mod(c.y,LONG*f)); vec2 k=hash2(w+f*5.), m=hash2(w+f*9.+40.);
    vec2 root=(c+.15+.7*k)/f;
    float d=bank(root);
    if(m.x>share*smoothstep(-.01,.05,d)) continue;
    float out_=sign(root.x-chasm(root.y));
    float a=(m.y-.5)*2.3+.25*sin(root.y*9.);
    vec2 dir=normalize(vec2(out_*cos(a),sin(a)));
    float len=size*(.55+.95*k.y)/f, wide=len*(.17+.15*k.x);
    vec3 b=blade(p-root,dir,len,wide,.34+.62*fract(k.x*7.+m.y*3.),clamp((noise(root+.3,3.)-.5)*1.9+.42+.30*(fract(k.y*31.+k.x*17.)-.5),0.,1.));
    if(b.x<0.) continue;
    b.x=.03+.26*smoothstep(-.02,.16,d)+lift*b.x;
    if(b.x>best.x) best=b;
  }
  return best;
}
float ground(vec2 p){
  float d=bank(p), climb=smoothstep(-.02,.16,d);
  vec2 cell=plates(p+.03*vec2(noise(p,14.),noise(p+4.,14.)),16.);
  float crag=eroded(p,7.);
  float h=.03+.24*climb+.09*climb*crag+.03*climb*(cell.y-.5);
  h-=.03*(1.-smoothstep(0.,.10,cell.x))*climb;
  return h+.02*fbm(p,20.);
}
vec3 crystal(vec2 p){
  vec3 a=cluster(p,4.,.40,1.15,.66), b=cluster(p+vec2(.17,0.),9.,.80,1.4,.42), c=cluster(p,22.,.95,1.5,.17);
  if(b.x>a.x) a=b;
  if(c.x>a.x) a=c;
  return a;
}
float relief(vec2 p){ return clamp(max(ground(p),crystal(p).x),0.,1.); }
vec3 hue(float id){
  vec3 mint=vec3(.05,.62,.50), rose=vec3(.62,.07,.34), violet=vec3(.24,.12,.72);
  vec3 c=mix(mint,vec3(.05,.34,.68),smoothstep(.1,.42,id));
  c=mix(c,violet,smoothstep(.42,.52,id));
  return mix(c,rose,smoothstep(.66,.74,id));
}
vec3 glow(vec2 p, float h){
  vec3 c=crystal(p);
  if(c.x<=ground(p)) {
    // Mineral light seeps through the deepest joints.
    vec2 vein=plates(p+.05*vec2(noise(p,6.),noise(p+3.,6.)),9.);
    float seam=1.-smoothstep(0.,.045,vein.x), d=bank(p);
    return vec3(.04,.42,.36)*seam*smoothstep(-.09,-.02,d)*(1.-smoothstep(.0,.08,d))*noise(p,8.);
  }
  // Light gathers along the spine and at the root.
  return hue(c.y)*(.025+.40*pow(1.-min(1.,abs(c.z)*1.4),3.))*smoothstep(.35,.8,fract(c.y*13.));
}
vec4 paint(vec2 p, float h, vec3 n){
  vec3 c=crystal(p);
  float wear=fbm(p,24.);
  if(c.x<=ground(p)){
    vec3 rock=mix(vec3(.010,.009,.024),vec3(.050,.022,.052),smoothstep(.05,.34,h));
    rock=mix(rock,vec3(.078,.038,.066),smoothstep(.8,.98,n.z)*smoothstep(.4,.7,fbm(p+3.,9.))*.6);
    return vec4(rock*(.6+.75*wear),.15);
  }
  vec3 tint=hue(c.y);
  // Milky growth bands across the blade, clear near the tip.
  float band=.5+.5*sin(h*70.+c.y*30.);
  vec3 body=mix(tint*.26,vec3(.30,.28,.42),.05+.13*band*wear);
  return vec4(body*(.65+.5*wear),.95);
}
vec3 sheet(vec2 p, float h){
  vec3 c=crystal(p); bool gem=c.x>ground(p);
  float spine=gem?.25+.75*pow(1.-min(1.,abs(c.z)*1.2),2.):0.;
  // The view leans on this height. A soft wall leans smoothly, a hard one tears into steps.
  float soft=h*2.;
  for(int i=0;i<16;i++){ float a=float(i)*2.39996; soft+=relief(p+vec2(cos(a),sin(a))*(1.+float(i)*.28)/uSize.x); }
  return vec3(soft/18.,spine,gem?(floor(fract(c.y*13.)*8.)+.5)/8.:fbm(p+8.,5.));
}
` +
  lit;
