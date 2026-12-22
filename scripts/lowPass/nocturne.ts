import { library, lit } from './library';

/** Umbral Rook from above: six hills of slate roofs, each crowned by a cathedral, standing in black water. */
export const nocturne =
  library +
  /* glsl */ `
const vec3 SUN=vec3(-.60,.52,.40), KEY=vec3(.62,.66,1.50), SKY=vec3(.10,.085,.26);
const float RISE=.23, TAU=6.2831853, GREAT=1.75, CLOSE=3.5;
float canal(float y){ float t=y*3.14159265; return .5+.045*sin(t+.4)+.030*sin(2.*t+1.7); }
const vec3 HILLS[6]=vec3[6](vec3(.10,.20,.2),vec3(.93,.47,1.1),vec3(.05,.83,2.3),vec3(.88,1.13,.7),vec3(.15,1.51,1.7),vec3(.95,1.80,2.9));
/** One spot in the city: which hill, how far down it, and which house. */
struct Spot { vec2 q; float d, a, id, shoreline, ring, ringAt, house, houseAt, count, avenue; };
Spot survey(vec2 p){
  Spot s; float one=9., two=9.; vec2 bent=p+.018*vec2(noise(p,5.)-.5,noise(p+7.,5.)-.5);
  for(int i=0;i<6;i++){
    vec2 q=bent-HILLS[i].xy; q.y-=LONG*floor(q.y/LONG+.5); float d=length(q);
    if(d<one){ two=one; one=d; s.q=q; s.id=float(i); s.a=HILLS[i].z; } else two=min(two,d);
  }
  s.d=one;
  // Water runs between the hills, and widest down the middle.
  float gap=(two-one)*.5-.016-.012*noise(p,6.), bank=abs(p.x-canal(p.y))-.070-.035*noise(p+4.,5.);
  // Rounded headlands where two channels meet.
  float mixed=clamp(.5+.5*(bank-gap)/.06,0.,1.); s.shoreline=mix(bank,gap,mixed)-.06*mixed*(1.-mixed);
  float wide=.0235; s.ring=floor(one/wide); s.ringAt=fract(one/wide);
  float turn=fract(atan(s.q.y,s.q.x)/TAU+s.a+.013*(s.ring-4.)*hash(vec2(s.id,3.)));
  s.count=max(6.,floor(s.ring*4.3)); s.house=floor(turn*s.count); s.houseAt=fract(turn*s.count);
  // Seven stairs lead straight down from the cathedral doors.
  float ray=(fract(turn*7.)-.5)/7.*TAU*one; s.avenue=abs(ray);
  return s;
}
float key(Spot s,float n){ return hash(vec2(s.house*1.7+s.id*31.+n,s.ring*3.1+n)); }
float terrace(float ring){ return .62*pow(max(0.,1.-ring/19.),1.25)+.07; }
float cathedral(vec2 q, float a, float d){
  // A long nave and a transept under one great spire, with a ring of small ones.
  float c=cos(a*TAU), s=sin(a*TAU); q/=GREAT; d/=GREAT; q=vec2(c*q.x+s*q.y,c*q.y-s*q.x);
  vec2 b=abs(q);
  float nave=step(b.x,.0125)*step(b.y,.043)*(.15+.11*(1.-b.x/.0125));
  float arms=step(b.y,.0105)*step(b.x,.030)*(.15+.10*(1.-b.y/.0105));
  float aisle=step(b.x,.0195)*step(b.y,.037)*.095;
  float h=max(max(nave,arms),aisle);
  // Flying buttresses.
  h=max(h,step(b.x,.0245)*step(b.y,.036)*step(.72,fract(b.y*165.))*.075);
  h=max(h,.52*pow(max(0.,1.-d/.0135),.85));
  vec2 t=vec2(b.x-.0125,b.y-.043); h=max(h,.33*pow(max(0.,1.-length(t)/.0062),.8));
  return h;
}
float body(Spot s, vec2 p){
  if(s.ring<CLOSE) return cathedral(s.q,s.a,s.d);
  if(s.avenue<.0042) return 0.;
  float w=TAU*s.d/s.count, side=min(s.houseAt,1.-s.houseAt)*w, deep=min(s.ringAt,1.-s.ringAt)*.0235;
  float garden=step(.88,key(s,1.));
  if(garden>.5) return .045*smoothstep(.25,.5,noise(p,95.)*noise(p+3.,40.)*2.)*smoothstep(.0,.004,min(side,deep));
  float wall=smoothstep(.0008,.0020,side)*smoothstep(.0030,.0040,deep);
  float tall=pow(key(s,2.),3.), gable=step(.62,key(s,3.));
  float ridge=gable>.5?1.-abs(s.houseAt*2.-1.):1.-abs((s.ringAt-.5)/.36);
  float h=.055+.11*tall+.060*clamp(ridge,0.,1.);
  // Chimneys, and now and then a clock tower.
  h+=.03*step(.7,key(s,4.))*step(length(vec2((s.houseAt-.3)*w,(s.ringAt-.4)*.0235)),.0016);
  h=max(h,step(.955,key(s,5.))*(.24+.13*max(0.,1.-abs(s.ringAt-.5)*4.))*step(max(abs(s.houseAt-.5)*w,abs(s.ringAt-.5)*.0235),.0062));
  return h*wall;
}
float relief(vec2 p){
  Spot s=survey(p);
  // Bridges carry the longest stairs across to the next hill.
  float land=smoothstep(-.0015,.0015,s.shoreline);
  float wet=.012+.004*noise(p,40.);
  if(land<.01) return wet;
  float edge=.030*(1.-smoothstep(.0025,.0035,s.shoreline));
  float base=terrace(max(s.ring,3.))+(s.ring>=4.?.012*step(s.ringAt,.10):0.);
  return mix(wet,base+max(edge,body(s,p)*step(.006,s.shoreline)),land);
}
vec3 warm(float id){ return mix(vec3(2.6,.92,.20),vec3(2.4,1.40,.52),id); }
vec3 glow(vec2 p, float h){
  Spot s=survey(p); vec3 c=vec3(0.);
  if(s.shoreline<.0){
    // Quay lanterns reach a little way over the water. The game breaks this up into ripples.
    return vec3(1.5,.56,.13)*(.25+.75*noise(p+2.,20.))*exp(s.shoreline*75.);
  }
  float w=TAU*s.d/s.count;
  // Lanterns on the stairs and the quays. Everything else in the street is dark.
  float beat=fract(s.d*62.)-.5;
  c+=vec3(3.4,1.5,.42)*smoothstep(.0022,.0008,length(vec2(s.avenue,beat/62.)))*step(.09,s.d);
  c+=vec3(.50,.19,.055)*smoothstep(.0075,.0,s.avenue)*(.35+.65*noise(p,30.))*step(.08,s.d);
  float quay=length(vec2(s.shoreline-.0045,(fract(s.houseAt*2.)-.5)*w*.5));
  c+=vec3(3.0,1.25,.34)*smoothstep(.0021,.0007,quay)*step(.4,key(s,6.));
  if(s.ring<CLOSE){
    // Rose windows and a lit nave.
    float cs=cos(s.a*TAU), sn=sin(s.a*TAU); vec2 q=vec2(cs*s.q.x+sn*s.q.y,cs*s.q.y-sn*s.q.x)/GREAT, b=abs(q);
    float glass=step(.0135,b.x)*step(b.x,.0185)*step(b.y,.034)*step(.35,fract(b.y*165.+.35));
    c+=vec3(.75,.40,2.6)*glass*1.1;
    c+=vec3(1.0,.5,2.8)*smoothstep(.0055,.0015,length(vec2(b.x,b.y-.049)))*1.3;
    return c;
  }
  if(s.avenue<.0042||key(s,1.)>.88||s.shoreline<.006) return c;
  // Light falls from the windows into the ring street below the house.
  float awake=step(.74,key(s,7.)*.55+.75*noise(p,7.));
  float sill=smoothstep(.70,.80,s.ringAt)*smoothstep(.93,.87,s.ringAt);
  float panes=step(.34,fract(s.houseAt*max(2.,floor(w/.0052))))*step(.08,s.houseAt)*step(s.houseAt,.92);
  c+=warm(key(s,8.))*awake*sill*panes*1.5;
  return c;
}
vec4 paint(vec2 p, float h, vec3 n){
  Spot s=survey(p); float wear=fbm(p,26.);
  if(s.shoreline<0.) return vec4(mix(vec3(.010,.014,.040),vec3(.020,.022,.052),wear),.95);
  if(s.ring<CLOSE) return vec4(mix(vec3(.13,.12,.20),vec3(.21,.18,.27),wear)*(h>terrace(3.)+.02?1.:.45),.45);
  vec3 slate=mix(vec3(.050,.052,.110),vec3(.115,.070,.140),key(s,9.));
  slate=mix(slate,vec3(.040,.105,.120),step(.80,key(s,10.)));
  slate*=.78+.38*step(.5,fract(s.ringAt*9.));
  float house=smoothstep(.02,.03,h-terrace(s.ring));
  vec3 c=mix(vec3(.030,.027,.052),slate,house);
  if(key(s,1.)>.88) c=vec3(.014,.040,.040);
  if(s.avenue<.0042) c=vec3(.075,.062,.085)*(.6+.6*step(.5,fract(s.d*300.)));
  if(s.shoreline<.0035) c=vec3(.12,.11,.17);
  // Each hill has a moonlit side and a side in its own shadow.
  float side=dot(s.q/max(s.d,.001),normalize(SUN.xy))*smoothstep(.05,.16,s.d);
  return vec4(c*(.55+.85*wear)*(.92+.62*side)*mix(1.25,.62,smoothstep(.08,.34,s.d)),.35);
}
vec3 sheet(vec2 p, float h){
  Spot s=survey(p);
  float soft=h*2.;
  for(int i=0;i<16;i++){ float a=float(i)*2.39996; soft+=relief(p+vec2(cos(a),sin(a))*(1.+float(i)*.2)/uSize.x); }
  // Green: when a house wakes. Blue: open water.
  return vec3(soft/18.,.25+.5*fbm(p+8.,9.),smoothstep(.004,-.012,s.shoreline));
}
` +
  lit;
