import { library, lit } from './library';

/** Omega Spire from above: violet islands torn loose, and what is left of a ring station, over nothing at all. */
export const shatter =
  library +
  /* glsl */ `
const vec3 SUN=vec3(.52,.40,.62), KEY=vec3(1.35,1.02,1.75), SKY=vec3(.13,.08,.30);
const float RISE=.24, TAU=6.2831853;
/** Two broken rings, one crossing each half of the strip. */
const vec3 RINGS[2]=vec3[2](vec3(.50,.46,.335),vec3(.50,1.50,.395));
float island(vec2 p){
  vec2 bent=p+.055*vec2(noise(p,4.)-.5,noise(p+5.,4.)-.5);
  float side=abs(bent.x-.5);
  // The middle stays open. Only small shards drift there.
  float mass=fbm(bent,4.)*1.25-.30-.95*smoothstep(.42,.10,side)+.16*smoothstep(.36,.5,side);
  vec2 cell=plates(bent,9.);
  return mass+.10*(cell.y-.5)-.16*smoothstep(.10,.0,cell.x);
}
struct Ring { float across, along, solid, id, seg; };
Ring ring(vec2 p){
  Ring best; best.solid=0.; best.across=9.;
  for(int i=0;i<2;i++){
    vec2 q=p-RINGS[i].xy; q.y-=LONG*floor(q.y/LONG+.5);
    float d=length(q)-RINGS[i].z, a=fract(atan(q.y,q.x)/TAU);
    if(abs(d)>.030) continue;
    float seg=floor(a*44.), id=hash(vec2(seg,float(i)+2.));
    // Bays are missing where something large went through, and everywhere the pilot flies.
    float whole=step(.34,noise(vec2(a*3.,float(i)*.3),6.))*smoothstep(.100,.112,abs(q.x));
    best.across=d; best.along=fract(a*44.); best.solid=whole; best.id=id; best.seg=seg;
  }
  return best;
}
float shard(vec2 p){
  // Slivers of rock on their way down.
  vec2 cell=floor(p*13.), q=fract(p*13.)-.5; cell.y=mod(cell.y,LONG*13.);
  float id=hash(cell+9.); if(id<.70) return 0.;
  vec2 o=(hash2(cell+4.)-.5)*.5; q-=o; float a=id*40.; q=vec2(cos(a)*q.x+sin(a)*q.y,cos(a)*q.y-sin(a)*q.x);
  float s=.10+.16*hash(cell+1.7); float f=1.-(abs(q.x)/s+abs(q.y)/(s*2.2));
  return max(0.,f)*(.25+.35*id);
}
float relief(vec2 p){
  float mass=island(p), h=0.;
  if(mass>0.){
    float spikes=eroded(p,7.);
    vec2 cut=plates(p+.01*noise(p,30.),22.);
    h=.24*smoothstep(0.,.035,mass)+.46*smoothstep(.02,.42,mass)*spikes+.055*(cut.y-.4)*smoothstep(.0,.05,mass)+.02*fbm(p,40.);
    // Lightning has split the rock.
    float crack=abs(noise(p+.02*fbm(p,12.),9.)-.5);
    h-=.14*smoothstep(.022,.0,crack)*smoothstep(.03,.12,mass);
  }
  h=max(h,shard(p));
  Ring r=ring(p);
  if(r.solid>.5){
    float b=abs(r.across), joint=min(r.along,1.-r.along);
    float deck=.36*step(b,.022);
    deck+=.055*step(b,.0125)*step(.05,joint);
    deck+=.05*step(abs(b-.0195),.0022);
    deck-=.05*step(b,.0042)*step(.10,joint);
    deck+=.10*step(.72,r.id)*step(abs(r.along-.5),.26)*step(b,.0095);
    h=max(h,deck);
  }
  return max(h,.0);
}
float vein(vec2 p){
  float crack=abs(noise(p+.02*fbm(p,12.),9.)-.5);
  return smoothstep(.0065,.0012,crack)+.22*smoothstep(.03,.0,crack);
}
vec3 glow(vec2 p, float h){
  vec3 c=vec3(0.); Ring r=ring(p);
  if(r.solid>.5&&abs(r.across)<.022){
    float b=abs(r.across), alive=step(.45,hash(vec2(r.seg,8.)));
    c+=vec3(2.1,.95,.38)*alive*step(abs(b-.0150),.0010)*step(.3,fract(r.along*9.));
    c+=vec3(.55,.50,2.6)*step(b,.0022)*step(.10,min(r.along,1.-r.along))*alive;
    return c;
  }
  float mass=island(p);
  if(mass>.03) c+=vec3(.95,.42,2.7)*vein(p)*smoothstep(.35,.62,noise(p+3.,5.))*smoothstep(.03,.12,mass);
  return c;
}
vec4 paint(vec2 p, float h, vec3 n){
  Ring r=ring(p); float wear=fbm(p,24.);
  if(r.solid>.5&&abs(r.across)<.022){
    vec3 c=mix(vec3(.15,.14,.21),vec3(.34,.29,.33),r.id);
    c=mix(c,vec3(.42,.27,.13),step(abs(abs(r.across)-.0170),.0010));
    // Its sides fall away into the dark.
    c=mix(c,vec3(.030,.026,.060),step(.0182,abs(r.across)));
    return vec4(c*(.5+.8*wear),.6);
  }
  vec3 rock=mix(vec3(.085,.055,.155),vec3(.25,.165,.36),wear);
  rock=mix(rock,vec3(.40,.31,.52),smoothstep(.45,.80,h)*.7);
  rock=mix(rock,vec3(.20,.10,.15),smoothstep(.55,.75,noise(p+9.,6.))*.5);
  if(island(p)<=0.) rock=mix(vec3(.34,.24,.52),vec3(.62,.44,.60),wear);
  return vec4(rock*(.45+.8*n.z),.30);
}
vec3 sheet(vec2 p, float h){
  float soft=h*2.;
  for(int i=0;i<16;i++){ float a=float(i)*2.39996; soft+=relief(p+vec2(cos(a),sin(a))*(1.+float(i)*.2)/uSize.x); }
  // Green: when a vein flickers. Blue: open sky.
  return vec3(soft/18.,fbm(p+4.,6.),1.-smoothstep(.02,.10,h));
}
` +
  lit;
