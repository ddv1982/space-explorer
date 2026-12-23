import { shaderSource } from '../shaderSource.ts';

/** Seconds into the descent: she is beside you, looks, her calf slips out, it goes home, and they leave. */
export const arrives = 9,
  looks = 12,
  slips = 15,
  returns = 27,
  leaves = 31;

/** A ray with wings that bend. Every pixel finds the place on the wing that it looks at, so she can turn and roll. */
export const cloudRay = shaderSource(`
precision highp float;
varying vec2 outTexCoord;
uniform sampler2D uAir;
uniform vec4 uFrame; // aspect, height in pixels, clock, daylight
uniform vec4 uMood; // darkness, where rings spread, how far they are, how clear
uniform vec4 uBody; // where it is, half its width, how much of it is here
uniform vec4 uAhead; // forward in space, and how high its wings are
uniform vec4 uSide; // along one wing, and how high the tips are on top of that
uniform vec4 uUp; // out of its back, and how much haze lies before it
uniform vec4 uTail; // where its tail bends and ends
uniform vec4 uGlow; // how far its song is along the wings, how loud, how far its eye is open, how much cloud covers it
uniform vec4 uSun; // where the sun is, how young it is
uniform vec4 uQuad; // the part of the screen that this draws: its middle and its size
const vec3 mint=vec3(.54,1.,.9),milk=vec3(1.,.96,.88);
vec3 c=vec3(0.);
float shade=0.,soft=.003;
float sq(float x){return x*x;}
float cross2(vec2 a,vec2 b){return a.x*b.y-a.y*b.x;}
vec3 air(vec2 p){
  return texture2D(uAir,(vec2(.5,297.5)+vec2(511.,-255.)*fract(p))/vec2(512.,298.)).rgb;
}
vec3 dusk(){return mix(vec3(.33,.47,.64),vec3(1.05),uFrame.w);}
void put(vec3 colour,float a){
  a=clamp(a,0.,1.);
  c=mix(c,colour,a);
  shade=mix(shade,1.,a);
}
vec3 limb(vec2 p,vec2 a,vec2 b,float ra,float rb){
  vec2 n=b-a,q=p-a;
  float u=clamp(dot(q,n)/max(dot(n,n),1e-6),0.,1.),r=mix(ra,rb,u);
  q-=n*u;
  return vec3(length(q)-r,q/r);
}
float bend(float s){float w=s*s;return uAhead.w*w+uSide.w*w*w;}
// How far a place on the wing is inside its edge.
float inside(float s,float f){
  float a=abs(s);
  float front=.36-.58*pow(a,1.7)-.05*(1.-smoothstep(0.,.12,a))+.19*sqrt(max(0.,1.-sq((a-.16+.12*max(0.,f-.36))/.05)));
  float rear=-.5+.44*sqrt(a+.002)-.16*a*a;
  return min(front-f,f-rear);
}
vec3 skin(float s,float f,vec3 n,float back,float edge){
  vec3 sun=vec3(uSun.xy-uBody.xy,.35);
  sun/=max(length(sun),.5);
  float light=dot(n,sun),a=abs(s),grain=air(vec2(s*.7,f*1.1)+.2*uSun.z).r,far=length(vec2(s,f*1.3));
  float lit=clamp(.45+.6*light,0.,1.);
  // Her back is the colour of deep air, with two pale shoulders behind the head, and muscle that runs out into the wings.
  float cloudy=air(vec2(s*.23,f*.31)+.4).g,run=sin(atan(f+.12,a+.05)*46.+5.*cloudy)*smoothstep(.12,.3,a);
  vec3 top=mix(vec3(.05,.16,.22),vec3(.36,.68,.68),lit*lit)*(.72+.35*grain+.3*cloudy+.07*run);
  top+=.13*(.3+.7*lit)*cos(6.28*(1.3*far+1.1*cloudy+.8*n.y)+vec3(0.,1.7,3.6))*smoothstep(.1,.5,far);
  float w=f-.13+.34*a+.16*(cloudy-.5)+.05*(grain-.5);
  float hook=smoothstep(-.09,.02,w)*(1.-smoothstep(.03,.075,w))*smoothstep(.06,.2,a+.1*(grain-.5))*(1.-smoothstep(.28,.62,a));
  vec3 pale=vec3(.9,.98,.93)*(.3+.65*lit);
  top=mix(top,pale,.65*hook*(.55+.6*grain)+.4*(1.-smoothstep(0.,.03+.1*a*cloudy,edge))+.32*uSun.z);
  // Below she is mother of pearl.
  vec3 pearl=mix(vec3(.42,.55,.62),vec3(1.,.97,.9),lit)+.1*cos(6.28*(.9*far+.6*grain+.5*n.x)+vec3(0.,2.1,4.2));
  float gill=smoothstep(.55,.9,sin((f+.35*a)*88.))*smoothstep(.09,.12,a)*(1.-smoothstep(.19,.23,a))*smoothstep(-.1,-.07,f)*(1.-smoothstep(.12,.15,f));
  pearl*=1.-.5*gill;
  pearl=mix(pearl,vec3(.2,.38,.44),.45*(1.-smoothstep(0.,.12,edge))*smoothstep(.3,.8,a));
  vec3 colour=mix(pearl,top,back);
  // Thin wings let the light through.
  colour+=mint*.22*smoothstep(.25,.9,a)*max(0.,.35-light);
  colour*=dusk();
  // Spots like a map of the stars. They answer when somebody sings.
  vec2 g=vec2(s*15.+3.,f*17.),id=floor(g);
  vec3 h=air(id*vec2(.137,.219)+.07);
  float spot=smoothstep(.42,.5,h.b)*(1.-smoothstep(.1,.1+.12*h.r+soft*12.,length(fract(g)-.3-.4*h.rg)))*smoothstep(.05,.12,edge)*smoothstep(.16,.3,far);
  float call=exp(-sq((far-uGlow.x)*5.))+.6*exp(-sq((far-uGlow.x+.45)*5.));
  colour=mix(colour,milk*dusk(),.5*spot*back)*(1.-.35*spot*(1.-back));
  colour+=mint*uGlow.y*call*(.9*spot+.06);
  return mix(colour,mix(vec3(.13,.25,.33),vec3(.62,.86,.78),uFrame.w),uUp.w);
}
void ray(vec2 q){
  if(length(q)>1.75)return;
  vec2 A=uAhead.xy,B=uSide.xy,C=uUp.xy;
  // Its tail, and the thick middle of its body.
  vec2 a=-.4*A,b=a;
  vec3 d=vec3(1.);
  for(int i=1;i<=6;i++){
    float u=float(i)/6.;
    b=mix(mix(-.4*A,uTail.xy,u),mix(uTail.xy,uTail.zw,u),u);
    vec3 e=limb(q,a,b,mix(.036,.004,sqrt(u-.1666)),mix(.036,.004,sqrt(u)));
    if(e.x<d.x)d=e;
    a=b;
  }
  float hide=smoothstep(-.2,.2,uUp.z);
  if(d.x<soft)put(skin(.05,-.4,vec3(d.yz,.5),hide,.2),1.-smoothstep(-soft,soft,d.x));
  d=limb(q,.25*A,-.36*A,.085,.03);
  if(d.x<soft)put(skin(.04,.1,normalize(vec3(d.yz,sqrt(max(.02,1.-dot(d.yz,d.yz))))),smoothstep(-.3,.3,dot(d.yz,C)+uUp.z),.2),1.-smoothstep(-soft,soft,d.x));
  // Across the direction in which it flies, a pixel sees one place on the wing, or more where the wing folds over.
  float k0=cross2(A,q),k1=cross2(A,B),k2=cross2(A,C),AA=max(dot(A,A),.04),best=-9.,S=0.,F=0.,s0=-1.02,g0=s0*k1+bend(s0)*k2-k0;
  float thin=soft/sqrt(AA);
  for(int i=1;i<=18;i++){
    float s1=-1.02+2.04*float(i)/18.,g1=s1*k1+bend(s1)*k2-k0;
    if(g0*g1<=0.){
      float s=mix(s0,s1,clamp(g0/(abs(g0-g1)<1e-6?1e-6:g0-g1),0.,1.)),slope=k1+(2.*uAhead.w*s+4.*uSide.w*s*s*s)*k2;
      if(abs(slope)>.02)s=clamp(s-(s*k1+bend(s)*k2-k0)/slope,s0,s1);
      float h=bend(s),f=dot(A,q-B*s-C*h)/AA,depth=uAhead.z*f+uSide.z*s+uUp.z*h;
      if(depth>best && inside(s,f)>-thin){best=depth;S=s;F=f;}
    }
    s0=s1;g0=g1;
  }
  if(best>-8.){
    float edge=inside(S,F),slope=2.*uAhead.w*S+4.*uSide.w*S*S*S;
    // Thick in the middle and thin at the tips.
    float thick=exp(-sq(S/.17));
    vec3 n=uUp.xyz+uSide.xyz*(1.4*thick*S/.17*.5-slope)+uAhead.xyz*(.5*thick*F+.25*(1.-smoothstep(0.,.1,edge)));
    n/=max(length(n),.1);
    float back=step(0.,uUp.z-uSide.z*slope);
    if(back<.5)n=-n;
    // Where its edge runs steeply, that is nearer than it seems.
    float steep=(inside(S+.003,F)-edge)/.003;
    put(skin(S,F,n,back,edge),smoothstep(-thin,thin,edge/sqrt(1.+steep*steep)));
  }
  // An eye on the side of its head.
  float near=uSide.z<0.?-1.:1.;
  vec2 e=q-A*.27-B*near*.2-C*bend(.2);
  float r=length(e),lid=1.-smoothstep(-.005,.005,e.y-mix(-.03,.012,uGlow.z)+9.*e.x*e.x);
  c*=1.-mix(.12,.55,uGlow.z)*(1.-smoothstep(.02,.05,r))*step(.5,shade);
  put(mix(vec3(.03,.07,.09),vec3(.42,.36,.2)*mix(.45,1.,uFrame.w),smoothstep(.009,.02,r)*(1.-smoothstep(.02,.027,r))),(1.-smoothstep(.024,.028,r))*lid);
  c+=milk*mix(.4,.7,uFrame.w)*lid*exp(-dot(e-vec2(.007,.004),e-vec2(.007,.004))*40000.);
}
// A cloud of round puffs, painted from the back to the front. When it opens they drift apart.
void cloud(vec2 q){
  float t=uFrame.z,open=1.-uGlow.w;
  if(length(q)>2.6)return;
  vec2 sun=uSun.xy-uBody.xy;
  sun/=max(length(sun),.2);
  vec3 n1=air(q*.11+vec2(-.003*t,.2)),n2=air(q*.37+vec2(.004*t,.6));
  float rough=.34*(n1.r-.5)+.2*(n2.g-.5);
  for(int i=0;i<17;i++){
    float f=float(i),id=fract(f*.618),id2=fract(f*.383+.2),row=floor(f/6.);
    // Three rows: a high one behind, and a wide flat one in front.
    vec2 o=vec2((mod(f,6.)-2.5+.5*(row-1.)+.5*(id-.5))*(.36+.05*row),.42-.4*row+.16*(id2-.5));
    o.y-=.24*o.x*o.x*(1.-.5*row);
    o+=o*open*(.5+.9*id)+vec2(.02,.03)*sin(t*.35+f*2.);
    float r=(.33+.14*id2)*(1.-.35*open);
    vec2 d=(q-o)/r;
    float far=length(d)-rough*2.1,a=(1.-smoothstep(.35,1.05,far))*uGlow.w;
    if(a<=0.)continue;
    // Sharper above, where the light comes from, and a veil below.
    a*=1.-.8*smoothstep(0.,1.,-d.y-rough);
    float light=clamp(.42+.42*dot(d,sun)+.22*d.y+1.5*rough,0.,1.);
    vec3 s=mix(vec3(.2,.5,.52),mix(vec3(.6,.86,.78),vec3(1.,.97,.86),smoothstep(.45,.95,light)),smoothstep(.05,.6,light));
    put(s*mix(vec3(.2,.43,.45),vec3(1.),uFrame.w),.88*a);
  }
}
void main(){
  vec2 p=uQuad.xy+(outTexCoord-.5)*uQuad.zw;
  shade=uMood.x*(.2+.24*smoothstep(-.1,.5,p.y));
  c=vec3(.01,.035,.06)*shade;
  // A note too low to hear goes through the clouds.
  if(uMood.w>0.){
    vec2 w=p-vec2(uMood.y,.08);
    w.y*=1.7;
    float far=length(w),n=air(p*vec2(.9,1.5)+.02*uFrame.z).r,ring=0.;
    for(int i=0;i<4;i++){
      float at=uMood.z-.16*float(i);
      if(at>0.)ring+=exp(-sq((far-at)/(.02+.045*at)))*exp(-1.1*at);
    }
    c+=mix(mint,milk,.5)*ring*uMood.w*(.12+.5*n*n)*(.35+.65*uFrame.w);
  }
  if(uBody.w>0.){
    soft=.8/(uFrame.y*uBody.z);
    vec2 q=(p-uBody.xy)/uBody.z;
    vec3 behind=c;
    float cover=shade;
    ray(q);
    if(uGlow.w>0.){
      // Nothing of it sticks out while the cloud is still closed.
      float see=1.-smoothstep(.75,1.,uGlow.w);
      c=mix(behind,c,see);
      shade=mix(cover,shade,see);
      cloud(q);
    }
    c=mix(behind,c,uBody.w);
    shade=mix(cover,shade,uBody.w);
  }
  // Premultiplied: shade is what it covers, and colour beyond that is light added to the world.
  gl_FragColor=vec4(c,clamp(shade,0.,1.))*uSun.w;
}`);
