import { library, lit } from './library';

/** Nacre from above: one grown leviathan, longer than the view, asleep on the wind over a sea of cloud. */
export const leviathan =
  library +
  /* glsl */ `
const vec3 SUN=vec3(-.55,.40,.56), KEY=vec3(1.95,1.85,1.35), SKY=vec3(.10,.30,.30);
const float RISE=.27, TAU=6.2831853;
/** 0 at the tail, 1 at the brow. The strip holds the whole animal and a little open sky. */
float body(float y){ return (mod(y,LONG)-.10)/1.74; }
float spine(float y){ return .5+.020*sin(y*3.14159265+.6); }
float girth(float u){
  if(u<0.||u>1.) return 0.;
  // Tail root, long back, broad shoulders, blunt brow.
  float g=mix(.014,.135,smoothstep(.02,.52,u)); g=mix(g,.158,smoothstep(.45,.74,u));
  return g*sqrt(max(0.,1.-pow(smoothstep(.80,1.,u),2.6)));
}
/** Fins, as height; edge receives distance in from the rim, rib the ray it lies on. */
float fin(vec2 q, float u, out float edge, out float rib){
  edge=0.; rib=0.; float x=abs(q.x), h=0.;
  // Flippers sweep back from the shoulders to the edge of the picture.
  { float a=(x-.10)/.40; if(a>0.&&a<1.){
      float lead=.76-.30*pow(a,1.35), trail=mix(.60-.44*pow(a,.92),lead,smoothstep(.62,1.,a)); float w=(u-trail)/max(.004,lead-trail);
      if(w>0.&&w<1.){ float n=min(w,1.-w)*(lead-trail); edge=n; rib=fract(w*9.+a*1.2); h=(.30*(1.-a*.75))*pow(sin(w*3.14159),.55)+.02; } } }
  // A second, smaller pair behind.
  { float a=(x-.07)/.20; if(a>0.&&a<1.){
      float lead=.36-.15*a, trail=mix(.27-.20*pow(a,.8),lead,smoothstep(.55,1.,a)); float w=(u-trail)/max(.004,lead-trail);
      if(w>0.&&w<1.){ float n=min(w,1.-w)*(lead-trail); float f=(.20*(1.-a*.7))*pow(sin(w*3.14159),.55)+.02; if(f>h){ h=f; edge=n; rib=fract(w*7.+a); } } } }
  // Flukes.
  { float a=x/.27; if(a<1.){
      float lead=.100-.075*pow(a,1.5), trail=mix(.045-.105*pow(a,.75)+.03*exp(-x*40.),lead,smoothstep(.50,1.,a)); float w=(u-trail)/max(.004,lead-trail);
      if(w>0.&&w<1.){ float n=min(w,1.-w)*(lead-trail); float f=(.17*(1.-a*.7))*pow(sin(w*3.14159),.5)+.02; if(f>h){ h=f; edge=n; rib=fract(w*8.+a*1.4); } } } }
  return h;
}
struct Beast { float h, back, u, across, edge, rib; };
Beast beast(vec2 p){
  Beast b; b.u=body(p.y); vec2 q=vec2(p.x-spine(p.y),p.y);
  float g=girth(b.u); b.across=g>0.?q.x/g:9.; b.back=0.; b.h=0.;
  float f=fin(q,b.u,b.edge,b.rib);
  if(abs(b.across)<1.){
    float round_=sqrt(1.-b.across*b.across); b.back=1.;
    b.h=.12+.62*round_*smoothstep(.0,.35,g/.13);
    // Ridge plates along the spine, throat folds at the sides.
    float seg=fract(b.u*34.); b.h+=.045*smoothstep(.16,.0,abs(b.across))*(1.-seg)*step(.08,b.u)*step(b.u,.86);
    b.h-=.018*smoothstep(.35,.5,abs(fract(b.across*7.)-.5))*smoothstep(.45,.8,abs(b.across))*smoothstep(.35,.6,b.u);
  }
  if(f>b.h){ b.h=f+.012*smoothstep(.30,.5,abs(b.rib-.5)); b.back=0.; } else b.edge=b.back>0.?(1.-abs(b.across))*g:0.;
  return b;
}
float cloud(vec2 p){ vec2 q=p+.05*vec2(noise(p,4.)-.5,noise(p+3.,4.)-.5); return .5*fbm(q,3.)+.5*eroded(q,5.); }
float relief(vec2 p){
  Beast b=beast(p); float low=.10*cloud(p);
  if(b.h<=0.) return low;
  // Barnacle gardens and old scars.
  float grown=smoothstep(.56,.74,noise(p,12.))*b.back;
  return .20+b.h+.018*fbm(p,60.)+grown*.045*smoothstep(.45,.0,plates(p,70.).x);
}
float spots(vec2 p, Beast b){
  // Lights in rows, as every calf has them, but thousands.
  float s=0.; if(b.h<=0.) return 0.;
  if(b.back>.5){
    for(int k=0;k<3;k++){ float row=.34+.19*float(k); vec2 q=vec2((abs(b.across)-row)*girth(b.u),(fract(b.u*(38.+float(k)*9.))-.5)/(38.+float(k)*9.)*1.74);
      s=max(s,smoothstep(.0052-.0010*float(k),.0016,length(q))); }
  } else {
    vec2 c=floor(p*62.), f=fract(p*62.)-.5; c.y=mod(c.y,LONG*62.); float id=hash(c+5.);
    s=step(.80,id)*smoothstep(.17,.05,length(f-(hash2(c)-.5)*.5))*smoothstep(.0,.02,b.edge);
  }
  return s;
}
vec3 glow(vec2 p, float h){
  Beast b=beast(p); if(b.h<=0.) return vec3(0.);
  vec3 c=mix(vec3(.12,1.75,1.25),vec3(.55,1.35,2.1),smoothstep(.3,.9,b.u))*spots(p,b)*1.35;
  // Thin fins let the light through along their rims.
  if(b.back<.5) c+=vec3(.10,.42,.34)*smoothstep(.030,.0,b.edge)*.55;
  return c;
}
vec4 paint(vec2 p, float h, vec3 n){
  Beast b=beast(p); float wear=fbm(p,26.);
  if(b.h<=0.){ float k=cloud(p); return vec4(mix(vec3(.010,.090,.075),vec3(.10,.34,.25),smoothstep(.25,.75,k)),.05); }
  // Dark along the back where the pilot flies, mother-of-pearl towards the rims.
  float pearl=b.back>.5?smoothstep(.42,.98,abs(b.across)):.35+.65*smoothstep(.10,.0,b.edge);
  float sheen=.5+.5*sin(b.u*46.+wear*7.+p.x*18.);
  vec3 hide=mix(vec3(.020,.085,.105),vec3(.050,.165,.170),wear);
  vec3 shell=mix(vec3(.42,.62,.60),mix(vec3(.66,.52,.66),vec3(.46,.70,.56),sheen),.65);
  vec3 c=mix(hide,shell*(.55+.6*wear),pearl*.72);
  c=mix(c,vec3(.30,.34,.24),smoothstep(.56,.74,noise(p,12.))*b.back*.5);
  if(b.back<.5) c*=.78+.34*smoothstep(.30,.5,abs(b.rib-.5));
  return vec4(c,.42);
}
vec3 sheet(vec2 p, float h){
  float soft=h*2.;
  for(int i=0;i<16;i++){ float a=float(i)*2.39996; soft+=relief(p+vec2(cos(a),sin(a))*(1.+float(i)*.2)/uSize.x); }
  Beast b=beast(p);
  // Green: how far along the animal, for the light that runs down its rows. Blue: open cloud.
  return vec3(soft/18.,clamp(b.u,0.,1.),step(b.h,0.));
}
` +
  lit;
