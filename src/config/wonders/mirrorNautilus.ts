import { shaderSource } from '../shaderSource.ts';

/** Seconds into the descent: it comes up under its own reflection, looks, waves, fills its shell with light, and sinks. */
export const rises = 9,
  looks = 14,
  waves = 17,
  shares = 21,
  leaves = 31;

/** An old nautilus in a sea that is a mirror. Every point is worked out once, folded over the water line. */
export const mirrorNautilus = shaderSource(`
precision highp float;
varying vec2 outTexCoord;
uniform sampler2D uAir;
uniform vec4 uFrame; // aspect, height in pixels, clock, daylight
uniform vec4 uMood; // darkness, where rings spread, how far they are, how clear
uniform vec4 uBody; // where it is, the water line, its size, how high it floats
uniform vec4 uTwin; // the same height for its reflection, how much of each is here, haze before it
uniform vec4 uGlow; // how many chambers are lit, how bright, how far its eye is open, which way it looks
uniform vec4 uArms; // how far its arms are up, the same in the reflection, how clear the water lies around it, how much of all this is here
uniform vec2 uSun; // where the sun is
const vec3 gold=vec3(1.,.74,.36),milk=vec3(1.,.95,.88),rose=vec3(1.,.42,.5);
const float turn=6.2832,mouth=-1.,grow=.177;
vec3 c=vec3(0.);
float shade=0.,soft=.003;
float sq(float x){return x*x;}
vec3 air(vec2 p){
  return texture2D(uAir,(vec2(.5,297.5)+vec2(511.,-255.)*fract(p))/vec2(512.,298.)).rgb;
}
vec3 dusk(){return mix(vec3(.3,.34,.6),vec3(1.05),uFrame.w);}
void put(vec3 colour,float a){
  a=clamp(a,0.,1.);
  c=mix(c,colour,a);
  shade=mix(shade,1.,a);
}
// A limb from a to b that gets thinner: how far outside it, and which way its skin faces.
vec3 limb(vec2 p,vec2 a,vec2 b,float ra,float rb){
  vec2 n=b-a,q=p-a;
  float u=clamp(dot(q,n)/max(dot(n,n),1e-6),0.,1.),r=mix(ra,rb,u);
  q-=n*u;
  return vec3(length(q)-r,q/r);
}
vec3 join(vec3 a,vec3 b,float k){
  float u=clamp(.5+.5*(b.x-a.x)/k,0.,1.);
  return mix(b,a,u)-vec3(k*u*(1.-u),0.,0.);
}
// Wet skin: coral and violet, with pale spots.
void skin(vec3 d,vec2 p,vec2 sun,float pale){
  if(d.x>=soft)return;
  float up=dot(d.yz,sun),edge=length(d.yz),spot=smoothstep(.56,.7,air(p*1.7+.3).r);
  vec3 s=mix(vec3(.4,.12,.26),vec3(1.,.52,.46),clamp(.45+.5*up,0.,1.));
  s=mix(s,milk*vec3(1.,.86,.8),max(.75*spot,pale)*(.5+.3*up));
  s+=milk*.5*smoothstep(.6,.95,up)*(1.-smoothstep(.75,1.,edge));
  s+=gold*.35*smoothstep(.6,1.,edge)*max(0.,up);
  put(s*dusk(),1.-smoothstep(-soft,soft,d.x));
}
// The same along a part of a circle: from a, first towards n, with bend k over length l. It leaves its end in tip and to.
vec2 tip,to;
vec3 bow(vec2 p,vec2 a,vec2 n,float k,float l,float ra,float rb){
  k=k<0.?min(k,-.05):max(k,.05);
  float w=k<0.?-1.:1.,R=1./abs(k),far=l/R;
  vec2 m=vec2(-n.y,n.x)*w,o=a+m*R,q=p-o;
  float g=dot(q,q)<1e-9?0.:atan(dot(q,n),-dot(q,m)),u=clamp(g/far,0.,1.),b=u*far;
  q-=(n*sin(b)-m*cos(b))*R;
  tip=o+(n*sin(far)-m*cos(far))*R;
  to=n*cos(far)+m*sin(far);
  float r=mix(ra,rb,u);
  return vec3(length(q)-r,q/r);
}
void arms(vec2 p,vec2 root,vec2 ahead,float up,vec2 sun,float side){
  if(length(p-root-ahead*.3)>1.1)return;
  vec2 across=vec2(-ahead.y,ahead.x);
  for(int i=0;i<9;i++){
    float f=float(i),v=(f-4.)/4.+.12*side,id=fract(f*.618+.3*side),t=uFrame.z*.8+f*1.9+side;
    // They hang forward, and when it waves they go up one after the other.
    float lift=up*smoothstep(0.,1.,up*1.8-.8*id),a=v*.7-.2+.75*lift+.07*sin(t);
    vec2 from=root+across*v*.2;
    vec3 d=bow(p,from,ahead*cos(a)+across*sin(a),-1.5+.7*v+2.4*lift+.5*sin(t*.8),.34+.12*id+.08*lift,.038,.022);
    vec3 e=bow(p,tip,to,2.6*(id-.35)+3.*sin(t*.6+1.)-2.*lift+.8*up*sin(uFrame.z*2.3-f*.5),.24+.14*fract(id*7.),.022,.005);
    skin(join(d,e,.006),p*2.+f,sun,.3*side);
  }
}
void shell(vec2 d,vec2 sun){
  float r=length(d);
  if(r>1.03 || r<1e-3)return;
  float th=atan(d.y,d.x),back=mod(mouth+1.1*r*max(0.,1.-r)-th,turn);
  // It grows by the same part in every turn. back is how far behind its mouth we are.
  float R=exp(-grow*back),x=r/R;
  float a=1.-smoothstep(R-soft,R+soft,r);
  if(a<=0.)return;
  if(r>exp(-grow*turn))a*=smoothstep(0.,2.5*soft,back*r);
  vec2 out1=d/r;
  float bulge=pow(x,1.6),hollow=smoothstep(.02,.16,x);
  vec3 n=normalize(vec3(out1*bulge*(.35+.65*hollow)-out1*.7*(1.-hollow),sqrt(max(.05,1.-bulge*bulge))));
  float light=dot(n,normalize(vec3(sun,.75))),grain=air(vec2(back*.9,x*.4)).r;
  // Mother of pearl, with flames of colour from the older end.
  float ribs=back+.55*x*x,row=ribs*1.75+.55*(air(vec2(x*.35,back*.13)).g-.5)+.1*sin(x*9.+back*3.),id=air(vec2(floor(row)*.137,.31)).r;
  // Every flame starts at the back of the shell and has its own width and length.
  float reach=.25+.6*fract(id*9.)-.13*(back-2.),wide=(.17+.2*fract(id*23.))*smoothstep(1.5,3.4,back)*smoothstep(reach,reach+.5,x);
  float flame=(1.-smoothstep(wide*.75,wide*1.1+.02,abs(fract(row)-.5)))*smoothstep(.01,.05,wide)*(.72+.5*(grain-.5));
  vec3 pearl=mix(vec3(.62,.58,.74),vec3(1.,.92,.85),clamp(.35+.65*light,0.,1.));
  pearl+=.085*cos(turn*(x*1.1+.35*back+.5*n.z)+vec3(0.,2.1,4.2));
  vec3 s=mix(pearl,mix(vec3(.36,.13,.24),vec3(.82,.38,.3),clamp(.4+.6*light,0.,1.)),flame);
  s*=.88+.12*smoothstep(-.7,.4,sin(ribs*70.+6.*grain))*smoothstep(.1,.3,x)+.1*grain;
  s*=mix(.35,1.,clamp(.45+.75*light,0.,1.))*mix(.55,1.,hollow);
  s+=milk*vec3(1.,.86,.76)*pow(max(0.,light),24.)*.4+gold*.5*smoothstep(.8,1.,x)*max(0.,dot(out1,sun));
  s*=dusk();
  // Behind the wall lie its chambers, turn within turn, each a little smaller than the next.
  if(uGlow.y>0.){
    float wind=floor(-log(x)/(grow*turn)),in1=-log(x)/(grow*turn)-wind,far=back+wind*turn-1.7;
    float cell=(far+.9*sq(in1-.45))*2.4,index=floor(cell),w=fract(cell);
    float wall=smoothstep(0.,.1+soft*3.,w)*(1.-smoothstep(.9-soft*3.,1.,w))*smoothstep(0.,.12,in1)*(1.-smoothstep(.88,1.,in1));
    float lit=smoothstep(0.,1.,uGlow.x*30.-(26.-index))*smoothstep(0.,1.1,far)*smoothstep(.03,.07,x);
    // Some of it shines through the wall into the room where it lives.
    s+=gold*mix(.22,.12,uFrame.w)*uGlow.y*uGlow.x*(1.-smoothstep(0.,1.1,far))*exp(1.3*min(0.,far));
    vec3 fire=mix(gold,mix(rose,vec3(.5,.55,1.),smoothstep(12.,24.,index)),smoothstep(2.,12.,index));
    s=mix(s,s*.45+fire*(.35+.9*wall*(1.-.5*sq(w-.5)*4.)),lit*uGlow.y*.85);
  }
  // The edge of its mouth.
  s=mix(s,milk*dusk(),.6*(1.-smoothstep(.0,.07,back*r)));
  put(s,a);
}
void nautilus(vec2 p,float high,float up){
  if(p.x<-1. || p.x>1.75 || p.y>1.8)return;
  vec2 sun=vec2((uSun.x-uBody.x)*uGlow.w,uSun.y-uBody.y+.35),d=p-vec2(0.,high);
  // Shorter when the sun is right behind it, so that its light never flips.
  sun/=max(length(sun),.15);
  vec2 lip=vec2(cos(mouth),sin(mouth)),ahead=vec2(-lip.y,lip.x);
  // What looks out of the mouth: arms, head, and a hood that can close it.
  arms(d,lip*.66+ahead*.4,ahead,up,sun,1.);
  vec3 h=limb(d,lip*.64-ahead*.05,lip*.61+ahead*.32,.32,.25);
  skin(h,d,sun,0.);
  arms(d,lip*.72+ahead*.42,ahead,up,sun,0.);
  h=limb(d,lip*.3-ahead*.02,lip*.42+ahead*.42,.17,.07);
  skin(join(h,limb(d,lip*.42,lip*.55+ahead*.2,.15,.12),.08),d*1.3+.2,sun,.1);
  shell(d,sun);
  // Its eye is a bowl with a slit, older than any lens.
  vec2 e=d-lip*.6-ahead*.3;
  float r=length(e),open=uGlow.z,top=dot(e,-lip)+.25*e.x;
  // It lies in the skin, under a lid that never goes all the way up.
  float lid=1.-smoothstep(-.012,.012,top-mix(-.1,.055,open)+3.*sq(dot(e,ahead)));
  vec3 night=mix(vec3(.42,.4,.62),vec3(1.),uFrame.w);
  c*=1.-.5*(1.-smoothstep(.085,.16,r))*step(1e-4,shade);
  put(mix(vec3(.6,.27,.27),vec3(.95,.68,.58),clamp(.5+4.*dot(e,sun),0.,1.))*dusk(),(1.-smoothstep(.092,.108,r))*lid);
  float ray=.85+.15*sin(atan(e.y,abs(e.x)+1e-4)*23.);
  put(mix(vec3(.3,.11,.07),vec3(.92,.6,.24),1.-smoothstep(.025,.085,r))*ray*night,(1.-smoothstep(.076,.088,r))*lid);
  put(vec3(.03,.01,.05),(1.-smoothstep(.026,.038,length(e*vec2(1.,.62))))*lid);
  // The shadow of the lid, and what the sky leaves on it.
  c*=1.-.45*lid*(1.-smoothstep(.09,.1,r))*smoothstep(-.05,.055,top);
  c+=milk*.7*night*lid*exp(-dot(e-vec2(.028,.025),e-vec2(.028,.025))*6000.);
}
void main(){
  float aspect=uFrame.x,px=1./uFrame.y,t=uFrame.z;
  vec2 p=vec2((outTexCoord.x-.5)*aspect,outTexCoord.y-.5);
  shade=uMood.x*(.22+.2*smoothstep(-.1,.5,p.y));
  c=vec3(.03,.02,.07)*shade;
  // The water line is never quite straight.
  float deep=uBody.y-p.y;
  deep+=(.0016*sin(p.x*61.+t*1.3)+.0011*sin(p.x*127.-t))*(1.-smoothstep(0.,.02,abs(deep)));
  float below=step(0.,deep);
  // Rings on the water, flat because we look along it.
  vec2 w=vec2(p.x-uMood.y,deep*4.2);
  float far=length(w),ring=0.;
  if(uMood.w>0. && deep>-.03){
    for(int i=0;i<4;i++){
      float at=uMood.z-.11*float(i);
      if(at>0.)ring+=exp(-sq((far-at)/(.008+.02*at)))*exp(-2.2*at)*(1.-.18*float(i));
    }
    ring*=uMood.w*smoothstep(-.01,.02,deep);
    c+=(mix(rose,milk,.65)*(.22+.4*uFrame.w))*ring*(.6+.4*w.y/max(far,1e-3));
  }
  // Alone it lies deeper, so that no water line cuts it off.
  float here=mix(uTwin.y,uTwin.z*mix(smoothstep(0.,.45,deep/uBody.z),1.,min(1.,1.4*uArms.z)),below);
  if(here>0. || uArms.z>0.){
    soft=.8*px/uBody.z;
    vec2 q=vec2((p.x-uBody.x)*uGlow.w,abs(deep))/uBody.z;
    // Water moves the picture that lies on it, more where it is nearer to you.
    float sway=below*(.005+.055*q.y);
    q.x+=sway*(sin(q.y*21.+t*1.7)+.6*sin(q.y*47.-t*2.3))+below*.12*ring;
    q.y+=below*.02*sin(q.x*9.+t);
    vec3 behind=c;
    float cover=shade;
    if(here>0.){
      nautilus(q,mix(uBody.w,uTwin.x,below),mix(uArms.x,uArms.y,below));
      float a=clamp((shade-cover)/max(1.-cover,1e-3),0.,1.);
      c=mix(c,mix(vec3(.2,.17,.36),vec3(.78,.55,.68),uFrame.w)*shade,uTwin.w*a);
      // The sea keeps some of the light, and between its waves the sky shows through.
      float gap=below*(.18+.3*smoothstep(.2,1.3,q.y)+.22*smoothstep(.2,.9,sin(q.y*34.+3.*sin(q.x*3.+t)-t*1.3)));
      here*=1.-gap;
      c=mix(behind,c*mix(1.,.86,below),here);
      shade=mix(cover,shade,here);
      c+=gold*uGlow.y*uGlow.x*here*(1.-a)*.1*exp(-dot(q-vec2(0.,.5),q-vec2(0.,.5))*1.1);
    }
    // Where it breaks the surface.
    float line=exp(-sq(deep/(.008+.004*sin(q.x*13.+t*2.))))*(1.-smoothstep(.55,1.25,abs(q.x-.1)));
    c+=mix(milk,rose,.3)*line*uArms.z*(.1+.25*uFrame.w);
  }
  // Premultiplied: shade is what it covers, and colour beyond that is light added to the world.
  gl_FragColor=vec4(c,clamp(shade,0.,1.))*uArms.w;
}`);
