import { library, lit } from './library';

/** Hive Lathe from above: a foundry built as a honeycomb. Gold is melted in its cells and turned on its shafts. */
export const honeycomb =
  library +
  /* glsl */ `
const vec3 SUN=vec3(-.58,.50,.52), KEY=vec3(2.25,1.50,.78), SKY=vec3(.13,.19,.30);
const float RISE=.22;
/** Distance to the wall, cell centre, id, and the place inside, for a comb with \`rows\` cells along the strip. */
struct Cell { float wall, id; vec2 c, u; float r; };
float hex(vec2 q){ q=abs(q); return max(q.y*.8660254+q.x*0.,max(q.y,q.x*.8660254+q.y*.5)); }
Cell comb(vec2 p, float rows){
  float tall=LONG/rows, r=tall/1.7320508, one=9.; Cell o;
  float col=floor(p.x/(1.5*r));
  for(int i=-1;i<=2;i++){
    float k=col+float(i), shift=mod(k,2.)*.5, j=floor(p.y/tall-shift+.5);
    vec2 c=vec2(k*1.5*r,(j+shift)*tall); float d=length(p-c);
    if(d<one){ one=d; o.c=c; o.id=hash(vec2(k,mod(j,rows))+rows); }
  }
  o.u=(p-o.c)/r; o.r=r; o.wall=(.8660254-hex(o.u))*r;
  return o;
}
const float BIG=15.;
/** 0 shaft, 1 capped, 2 honey, 3 melt, 4 works */
float kind(Cell a){
  float x=abs(a.c.x-.5);
  if(x<.115) return 0.;
  if(a.id<.16) return 3.;
  if(a.id<.36) return 2.;
  if(a.id<.64) return 1.;
  return a.id<.74?0.:4.;
}
float bed(float x){ float s=min(abs(x-.17),abs(x-.83)); return smoothstep(.094,.088,s); }
float relief(vec2 p){
  Cell a=comb(p,BIG); float k=kind(a), far=abs(a.c.x-.5);
  float base=.30+.24*smoothstep(.1,.5,far)+.14*(fract(a.id*13.)-.5);
  float rim=smoothstep(.0075,.0060,a.wall), lip=smoothstep(.0115,.0105,a.wall);
  float h;
  if(k<.5){
    // Rings step down into the dark.
    h=.03+.05*step(a.wall,.030)+.07*step(a.wall,.021)+.08*step(a.wall,.014);
  } else if(k<1.5){
    // A lid of six folded leaves.
    float t=atan(a.u.y,a.u.x)/6.2831853*6.; float leaf=abs(fract(t)-.5);
    h=base-.03+.07*(1.-length(a.u))-.022*smoothstep(.06,.0,.5-leaf)-.03*smoothstep(.20,.18,length(a.u));
    h+=.012*step(.5,fract(length(a.u)*7.));
  } else if(k<2.5){
    // Small cells inside the large one, filled to different heights.
    Cell b=comb(p,BIG*5.); float fill=fract(b.id*5.);
    h=base-.10+.06*smoothstep(.0030,.0018,b.wall)+.05*fill*step(.35,fill);
  } else if(k<3.5) h=base-.13+.006*noise(p,60.);
  else {
    vec4 q=panels(p,30.,3); h=base-.05+.09*pow(q.y,1.5)*smoothstep(.0008,.002,q.x);
    h+=.03*step(.7,q.y)*step(length((q.zw-.5)*vec2(1.,1.)),.28);
  }
  h=mix(h,base+.035,lip); h=mix(h,base+.055+.012*step(.5,fract(dot(a.u,vec2(3.,5.)))),rim);
  // The shafts lie in long beds cut straight through the comb.
  float trench=bed(p.x);
  float side=min(abs(p.x-.17),abs(p.x-.83));
  float cradle=.05+.06*step(.86,fract(p.y*8.))+.02*noise(p,50.);
  h=mix(h,cradle,trench);
  return max(h,.62*step(.090,side)*step(side,.097)*step(.30,fract(p.y*8.+.4)));
}
vec3 melt(vec2 p){
  float skin=fbm(p,16.), crack=1.-abs(2.*noise(p+skin*.05,34.)-1.);
  return mix(vec3(1.9,.52,.04),vec3(3.4,1.7,.36),pow(crack,3.))*(.45+.75*skin);
}
vec3 glow(vec2 p, float h){
  if(bed(p.x)>.5) return vec3(0.);
  Cell a=comb(p,BIG); float k=kind(a);
  if(a.wall<.0112) return vec3(0.);
  if(k<.5){
    // A little light comes up the shafts, except in the middle lane.
    return abs(a.c.x-.5)<.115?vec3(0.):vec3(1.2,.34,.03)*smoothstep(.030,.045,a.wall);
  }
  if(k>2.5&&k<3.5) return melt(p);
  if(k>1.5&&k<2.5){
    Cell b=comb(p,BIG*5.); float fill=fract(b.id*5.);
    return vec3(1.9,.78,.07)*smoothstep(.0028,.0045,b.wall)*step(.35,fill)*(.30+.55*fract(b.id*11.))*(.5+.9*length(b.u));
  }
  if(k<1.5) return vec3(2.8,1.0,.10)*smoothstep(.17,.13,length(a.u))*.8;
  vec4 q=panels(p,30.,3);
  return vec3(.15,1.1,1.2)*step(.90,q.y)*step(length(q.zw-.5),.12);
}
vec4 paint(vec2 p, float h, vec3 n){
  Cell a=comb(p,BIG); float k=kind(a), wear=fbm(p,26.), grime=fbm(p+4.,9.);
  vec3 gold=mix(vec3(.50,.30,.075),vec3(.34,.17,.05),wear);
  vec3 steel=mix(vec3(.060,.070,.085),vec3(.11,.10,.10),wear);
  // Old oil has turned some of the comb green.
  vec3 patina=vec3(.05,.17,.155);
  vec3 c=mix(gold,patina,.8*smoothstep(.52,.66,grime));
  float polish=.8;
  if(a.wall>.0112){
    if(k<.5){ c=steel*.55; polish=.5; }
    else if(k<1.5) c*=mix(.75,1.15,fract(a.id*31.));
    else if(k<2.5) c=vec3(.40,.17,.03);
    else if(k<3.5) return vec4(vec3(.05,.02,.01),.3);
    else { vec4 q=panels(p,30.,3); c=mix(steel,gold*.7,step(.6,fract(q.y*7.))); polish=.6; }
  }
  if(bed(p.x)>.5){ c=steel*.4; polish=.6; }
  c*=.55+.8*wear;
  // The lane down the middle stays dark, so ships stand out against it.
  c*=mix(.42,1.,smoothstep(.06,.24,abs(p.x-.5)));
  return vec4(c,polish);
}
vec3 sheet(vec2 p, float h){
  float soft=h*2.;
  for(int i=0;i<16;i++){ float a=float(i)*2.39996; soft+=relief(p+vec2(cos(a),sin(a))*(1.+float(i)*.2)/uSize.x); }
  Cell a=comb(p,BIG); float k=kind(a), inside=smoothstep(.009,.014,a.wall)*(1.-bed(p.x));
  // Green: each cell has its own moment. Blue: molten metal.
  return vec3(soft/18.,a.id,(k>2.5&&k<3.5?1.:0.)*inside);
}
` +
  lit;
