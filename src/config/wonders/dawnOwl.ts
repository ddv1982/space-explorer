import { shaderSource } from '../shaderSource.ts';

/** Seconds into the descent: it lands, looks at you, its lamps begin to burn, and it flies on. */
export const lands = 7,
  looks = 11,
  burns = 15,
  leaves = 32;

/** An owl as large as a hill. Its head is a ball that turns, and its wings are feathers along an arm that bends. */
export const dawnOwl = shaderSource(`
precision highp float;
varying vec2 outTexCoord;
uniform sampler2D uAir;
uniform vec4 uFrame; // aspect, height in pixels, clock, daylight
uniform vec4 uMood; // darkness, where a shadow is, how high, how deep
uniform vec4 uBody; // where it sits, how large it is, how much of it is here
uniform vec4 uHead; // turned, nodding, tilted, how far up
uniform vec4 uEye; // how far each eye is open, how wide the pupils are, how they shine
uniform vec4 uWing; // how far open, the stroke, mist round its feet, whether you see its back
uniform vec4 uLamp; // how many lamps burn, how bright, haze before it, how far its ears are up
uniform vec4 uHill; // how much of a hill it still is
uniform vec4 uSun; // where the sun is, how warm, show
vec3 c=vec3(0.);
float shade=0.,soft=.003;
vec2 toSun;
float sq(float x){return x*x;}
float cross2(vec2 a,vec2 b){return a.x*b.y-a.y*b.x;}
vec2 turn(vec2 p,float a){float s=sin(a),k=cos(a);return vec2(k*p.x-s*p.y,s*p.x+k*p.y);}
vec3 air(vec2 p){
  return texture2D(uAir,(vec2(.5,297.5)+vec2(511.,-255.)*fract(p))/vec2(512.,298.)).rgb;
}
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
// The light of the hour, of the sun behind it, and the mist before it.
vec3 lit(vec3 colour,float rim){
  colour*=mix(vec3(.4,.46,.76),vec3(1.04,1.,.97),uFrame.w);
  colour+=vec3(1.,.62,.26)*rim*(1.-uLamp.z*(1.-uWing.x))*mix(.35,.8,uFrame.w);
  return mix(colour,mix(vec3(.12,.115,.2),mix(vec3(.26,.2,.27),vec3(.2,.1,.075)+vec3(.9,.45,.15)*rim,uWing.x),uFrame.w),uLamp.z);
}
// Small feathers in rows: how far down one you are, and a number of its own.
vec2 rows(vec2 p){
  p+=.55*(air(p*vec2(.037,.029)+.2).rg-.5)+.12*(air(p*vec2(.13,.09)).gb-.5);
  float u=fract(p.x)-.5,v=p.y+1.5*u*u;
  return vec2(fract(v),air(vec2(floor(p.x)*.137+.05,floor(v)*.173+.05)).r);
}
// Down: fine hairs that hang from the skin.
float down(vec2 q){return .5*air(vec2(q.x*2.7,q.y*.42)).r+.3*air(vec2(q.x*5.3+.3,q.y*.9)).g+.2*air(q*vec2(1.1,.7)).b;}
void wing(vec2 q,float side){
  float open=uWing.x,beat=uWing.y;
  vec2 p=vec2(q.x*side,q.y);
  if(p.x<-.1||p.x>3.2)return;
  // The arm: shoulder, wrist, and the end of the hand.
  vec2 A=vec2(.38,1.5),B=mix(vec2(.98,1.42),vec2(1.15,1.72+.5*beat),open),C=mix(vec2(.74,.92),vec2(1.72,1.62+.95*beat),open);
  float a0=mix(-.12,.1,open),a1=mix(-.2,1.75+.55*beat,open);
  float t0=0.,g0=0.,best=-1.,T=0.,R=0.;
  for(int i=0;i<=12;i++){
    float t=float(i)/12.,k=1.-t,a=mix(a0,a1,t*(.35+.65*t));
    vec2 at=k*k*A+2.*k*t*B+t*t*C,d=vec2(sin(a),-cos(a));
    float g=cross2(p-at,d),r=dot(p-at,d);
    if(i>0&&g0*g<=0.&&r>-.05){
      float u=clamp(g0/(abs(g0-g)<1e-6?1e-6:g0-g),0.,1.);
      best=1.;T=mix(t0,t,u);
      k=1.-T;a=mix(a0,a1,T*(.35+.65*T));
      at=k*k*A+2.*k*T*B+T*T*C;
      R=dot(p-at,vec2(sin(a),-cos(a)));
    }
    t0=t;g0=g;
  }
  float far=9.;
  vec2 e=vec2(0.);
  vec2 last=A;
  for(int i=1;i<=5;i++){
    float t=float(i)/5.,k=1.-t;
    vec2 at=k*k*A+2.*k*t*B+t*t*C;
    vec3 d=limb(p,last,at,mix(.17,.06,t-.2),mix(.17,.06,t));
    if(d.x<far){far=d.x;e=d.yz;}
    last=at;
  }
  float grain=air(q*vec2(.31,.23)+.1).g;
  if(best>0.){
    // Every feather has a shaft, a round tip, and dark bars.
    float n=T*15.,f=fract(n)-.5,own=air(vec2(floor(n)*.071+.03,.4)).r,hand=smoothstep(.45,.8,T);
    float reach=mix(1.,mix(.95,1.42,smoothstep(.2,.75,T))*(1.-.22*smoothstep(.9,1.,T)),open)*(.96+.07*own);
    float tip=reach-mix(.16,.5,hand*open)*f*f*(1.+.4*hand*open)-R;
    float gap=mix(1.,(1.-smoothstep(.45-.09*hand,.5,abs(f)+.12*smoothstep(.6,1.,R/reach)*hand)),open*smoothstep(.45,.75,R/reach)*hand);
    float along=R/reach;
    float bar=smoothstep(-.1,.45,sin(R*17.+1.6*own-2.5*f*f)+.5*(grain-.5));
    vec3 dark=vec3(.17,.105,.09),pale=vec3(.66,.47,.3);
    vec3 s=mix(dark,pale,bar*(.35+.5*along)*mix(1.,.6,hand));
    s*=.72+.5*(.5+f)*(1.-.5*along)+.2*own;
    s*=1.-.55*smoothstep(.42,.5,abs(f))-.3*(1.-smoothstep(.0,.05,abs(f)));
    // Shorter feathers lie over them in two layers.
    vec2 r=rows(vec2(T*17.+.5*floor(R*9.),R*8.));
    float cover=1.-smoothstep(.36,.46,along+.12*sq(2.*(fract(T*17.)-.5)));
    vec3 k=mix(vec3(.22,.14,.115),vec3(.74,.54,.36),smoothstep(.3,1.,r.x)*.3+.6*r.y*down(q));
    s=mix(s,k,cover);
    s*=mix(.75,1.,smoothstep(0.,.25,R))*(1.-.25*smoothstep(.36,.5,along)*(1.-smoothstep(.5,.62,along)));
    float glow=.5*smoothstep(.45,1.,along)*open*(.4+.6*bar);
    put(lit(s,.22*glow),smoothstep(-soft*2.,soft*2.,tip)*gap);
  }
  if(far<soft*2.){
    vec2 r=rows(p*vec2(9.,11.));
    vec3 s=mix(vec3(.19,.12,.105),vec3(.72,.52,.35),.2*smoothstep(.3,1.,r.x)+.6*r.y*down(q));
    put(lit(s*(.75+.35*e.y),.5*smoothstep(.45,1.,e.y)*open),1.-smoothstep(-soft*2.,soft*2.,far+.03*(grain-.5)));
  }
}
void body(vec2 q){
  float back=uWing.w;
  // The tail and the feet that you see when it flies.
  if(uWing.x>.01){
    vec2 v=q-vec2(0.,.45);
    float r=length(v),a=abs(v.x)<1e-5&&abs(v.y)<1e-5?0.:atan(v.x,-v.y),span=.5*uWing.x+.08,n=(a/span*.5+.5)*7.,f=fract(n)-.5;
    float inside=min(1.02-.2*f*f-r,(span-abs(a))*r);
    float bar=smoothstep(-.2,.4,sin(r*19.));
    put(lit(mix(vec3(.18,.11,.1),vec3(.68,.5,.33),bar*.8)*(1.-.45*smoothstep(.4,.5,abs(f))),.12),smoothstep(-soft*2.,soft*2.,inside)*uWing.x);
    for(int i=0;i<2;i++){
      float s=i==0?-1.:1.;
      vec2 foot=vec2(s*.27,-.28);
      for(int j=0;j<3;j++){
        float k=float(j)-1.;
        vec3 d=limb(q,foot,foot+vec2(.1*k,-.15+.03*k*k),.045,.012);
        put(lit(vec3(.13,.1,.11)+.25*max(0.,d.z)*vec3(.6,.5,.4),0.),(1.-smoothstep(-soft*2.,soft*2.,d.x))*uWing.x);
      }
      vec3 d=limb(q,vec2(s*.27,.3),foot,.19,.075);
      put(lit(vec3(.62,.46,.32)*(.8+.3*d.y*toSun.x),.2*smoothstep(.6,1.,abs(d.y))),(1.-smoothstep(-soft*2.,soft*2.,d.x))*uWing.x);
    }
  }
  vec2 e=vec2(q.x/(.83-.06*(q.y-.85)),(q.y-.8)/1.13);
  // Broad shoulders: it has no neck.
  float r=pow(pow(abs(e.x),2.35)+pow(abs(e.y),2.35),.4255),grain=air(q*vec2(.43,.31)).g,fluff=.035*(air(q*vec2(1.9,.7)+.3).r-.5);
  if(r<1.05){
    vec3 n=vec3(e,sqrt(max(0.,1.-r*r)));
    float side=dot(e,toSun),rim=smoothstep(.86,1.,r)*(.25+.75*smoothstep(-.3,.8,side));
    // Its breast: pale down with a long dark drop in every feather, in rows between each other.
    float hair=down(q),row=floor((1.3-q.y)/.2),odd=mod(row,2.),x=q.x/.215+.5*odd;
    float place=floor(x+.5)-.5*odd,own=air(vec2(place*.113,row*.171)+.3).r,other=air(vec2(place*.071,row*.231)+.6).g;
    // Five, four, three and two of them are lamps.
    float mine=row>=0.&&row<=3.&&abs(place)<2.55-.5*row?1.:0.;
    vec2 cell=vec2((fract(x+.5)-.5)*.215,q.y-1.2+.2*row)+vec2(own-.5,other-.5)*mix(vec2(.12,.09),vec2(.05,.03),mine);
    float length1=mix(.4+.75*other,1.,mine);
    // A drop with a long thin point above, and hairs at its edge.
    float across=abs(cell.x)+.016*(hair-.5),drop=clamp((cell.y/length1+.075)/.165,0.,1.);
    float broad=mix(.016,.024,mine)*sqrt(drop)*(1.-drop)*2.6;
    float streak=1.-smoothstep(-.006,.009,across-broad+.012*(1.-smoothstep(0.,.12,drop*(1.-drop))));
    streak*=mix(.15+.85*own,1.,mine);
    // Thin broken lines run across all of it.
    float wave=q.y*64.+9.*air(q*vec2(.6,.2)+.7).r+.8*cos(6.28*x);
    float bars=smoothstep(.1,.9,sin(wave))*smoothstep(.35,.62,air(q*vec2(.9,.37)+.15).g);
    vec3 front=mix(vec3(.46,.3,.22),vec3(.97,.81,.6),smoothstep(-1.2,.6,n.y+.35*n.z)*(.5+.75*hair));
    front=mix(front,vec3(.33,.2,.155),.38*bars+.7*smoothstep(.5,1.02,abs(e.x)+.2*(hair-.5)));
    float before=row<.5?0.:row<1.5?5.:row<2.5?9.:12.,index=before+place+.5*(4.-row);
    float burn=mine*clamp(uLamp.x-index,0.,1.)*uLamp.y;
    front=mix(front,vec3(.17,.1,.09),streak*(.85-.5*burn));
    // Its back: brown, with a pale edge on every feather.
    vec2 b=rows(vec2(q.x*(6.5-1.2*q.y),q.y*5.6));
    vec3 mantle=mix(vec3(.16,.1,.105),vec3(.56,.39,.28),(.35+.4*smoothstep(.1,.9,1.-b.x))*(.3+.7*b.y)*(.5+.9*hair));
    mantle=mix(mantle,vec3(.85,.68,.48),.4*(1.-smoothstep(.02,.25,b.x))*b.y*hair);
    vec3 s=mix(front,mantle,back);
    s*=.52+.55*n.z+.12*side;
    // Its head throws a shadow on it.
    s*=1.-.5*exp(-sq(max(0.,length((q-vec2(0.,1.72+uHead.w))*vec2(.78,1.))-.48)*4.));
    s=lit(s,rim*(1.-.3*back));
    // By day the breast darkens under the lamps, so that you see each of them.
    s*=1.-.6*uFrame.w*(1.-back)*uLamp.y*smoothstep(0.,4.,uLamp.x)*exp(-pow(length((q-vec2(0.,.95))/vec2(.8,.75)),4.));
    // Every lamp has the colour of its own world, and its light spreads through the down.
    if(uLamp.x>0.&&back<.5){
      for(int i=0;i<14;i++){
        float k=float(i),on=clamp(uLamp.x-k,0.,1.)*uLamp.y;
        if(on<=0.)continue;
        float r0=k<5.?0.:k<9.?1.:k<12.?2.:3.,p0=k-(k<5.?0.:k<9.?5.:k<12.?9.:12.)-.5*(4.-r0);
        vec2 d=q-vec2(p0*.215,1.2-.2*r0);
        vec3 light=vec3(1.,.88,.95)*(.66+.34*cos(6.28*(k*.071+.02)+vec3(0.,4.4,2.3)));
        s+=light*on*mix(1.,.8,uFrame.w)*(.26*exp(-dot(d,d)*150.)+.075*exp(-dot(d,d)*20.))*(.6+.8*hair);
        if(abs(k-index)<.5)s=mix(s,mix(light*1.05,vec3(1.,.97,.9),.75*on*on*smoothstep(0.,.016,broad-across)),on*streak*mine*.95);
      }
    }
    // All together they warm the whole breast.
    s+=vec3(.5,.27,.12)*uLamp.x/14.*uLamp.y*(1.-back)*exp(-dot(q-vec2(0.,1.1),q-vec2(0.,1.1))*2.2)*mix(.4,.08,uFrame.w);
    put(s,1.-smoothstep(1.-soft*2.,1.+soft*2.,r+fluff));
  }
}
vec2 size;
// Where a place on its head is on the screen, and whether that is on this side.
vec3 onHead(vec3 m){
  float y=m.y*cos(uHead.y)+m.z*sin(uHead.y),z=m.z*cos(uHead.y)-m.y*sin(uHead.y);
  float x=m.x*cos(uHead.x)+z*sin(uHead.x);
  z=z*cos(uHead.x)-m.x*sin(uHead.x);
  return vec3(turn(vec2(x,y)*size,uHead.z)+vec2(0.,1.83+uHead.w),z);
}
void head(vec2 q){
  size=vec2(.74,.6);
  if(length(q-vec2(0.,1.83+uHead.w))>1.3)return;
  float grain=air(q*vec2(.5,.4)+.6).g;
  for(int i=0;i<2;i++){
    float s=i==0?-1.:1.;
    vec3 a=onHead(vec3(s*.5,.66,.25)),b=onHead(mix(vec3(s*.55,.7,.1),vec3(s*.86,1.17,.05),uLamp.w));
    // Tufts of loose feathers that bend inward.
    vec2 along=b.xy-a.xy;
    float u=clamp(dot(q-a.xy,along)/max(dot(along,along),1e-4),0.,1.),hair=down(turn(q,s*.5)*1.6);
    vec3 d=limb(q+vec2(s*.13*u*u,0.),a.xy,b.xy,.19,.02);
    d.x+=.12*(hair-.5)*(.35+u)*(1.2-u);
    float stripes=smoothstep(-.2,.6,sin(d.y*7.+2.*grain));
    put(lit(mix(vec3(.13,.085,.09),vec3(.62,.44,.3),(.25+.4*stripes)*(.3+1.2*hair))*(.8+.25*d.y*toSun.x),.45*smoothstep(.5,1.,dot(d.yz,toSun))),1.-smoothstep(-soft*2.,soft*2.,d.x+.02*(grain-.5)));
  }
  vec2 h=turn(q-vec2(0.,1.83+uHead.w),-uHead.z)/size;
  float r=length(h),fluff=.05*(air(h*vec2(.9,.8)+.3).r-.5);
  if(r<1.05){
    vec3 n=vec3(h,sqrt(max(0.,1.-r*r)));
    vec3 m=vec3(n.x*cos(uHead.x)-n.z*sin(uHead.x),n.y,n.z*cos(uHead.x)+n.x*sin(uHead.x));
    m.yz=vec2(m.y*cos(uHead.y)-m.z*sin(uHead.y),m.z*cos(uHead.y)+m.y*sin(uHead.y));
    float side=dot(h,toSun),rim=smoothstep(.8,1.,r)*(.35+.65*smoothstep(-.3,.8,side));
    // Behind: small feathers that run back from the crown.
    vec2 b=rows(vec2(m.x*7.,m.y*7.+m.z));
    float hair=down(turn(q,-uHead.z)+vec2(m.x*.2,0.));
    vec3 s=mix(vec3(.17,.11,.105),vec3(.72,.51,.35),(.22*smoothstep(.3,1.,1.-b.x)+.45*b.y)*(.35+1.1*hair)+.12*grain);
    float across=abs(m.x),eyes=0.;
    if(m.z>-.1){
      vec2 e=vec2(across-.37,m.y-.02);
      float d=length(e*vec2(1.,.9)),w=abs(e.x)+abs(e.y)<1e-5?0.:atan(e.y,e.x),edge=.45+.04*sin(w*2.);
      float face=(1.-smoothstep(edge-.02,edge+.02,d))*smoothstep(-.1,.1,m.z);
      // The two round faces: fine rays round each eye, and a dark line about them.
      float rays=.5+.5*sin(w*34.+6.*air(vec2(w*.4,d)).r);
      vec3 disc=mix(vec3(.86,.62,.4),vec3(.52,.31,.21),smoothstep(.16,.44,d))*(.78+.32*rays*smoothstep(.16,.3,d));
      disc*=.75+.5*hair;
      disc=mix(disc,vec3(.2,.115,.1),.75*(1.-smoothstep(.17,.25,d))+.8*smoothstep(edge-.07,edge-.01,d));
      s=mix(s,disc,face);
      // White brows, and a white chin.
      float brow=(1.-smoothstep(.03,.09,abs(across-.05-.62*max(0.,m.y-.0))-.035-.09*max(0.,m.y)+.05*(hair-.5)))*smoothstep(-.16,.02,m.y)*(1.-smoothstep(.45,.75,m.y));
      float chin=exp(-sq((m.y+.5)/.13)-sq(m.x/.34));
      s=mix(s,vec3(1.,.9,.76)*(.55+.7*hair),smoothstep(0.,.2,m.z)*max(.85*brow,.75*chin));
      float ball=length(e)/.185,lid=m.x<0.?uEye.x:uEye.y;
      // The lid comes down from above, and rests on a thin dark line.
      float line=mix(-.13,.21,lid)-1.6*e.x*e.x*mix(-1.,1.,lid),see=1.-smoothstep(-.008,.008,e.y-line);
      float in1=(1.-smoothstep(.94,1.02,ball))*smoothstep(0.,.1,m.z);
      vec3 iris=mix(vec3(1.,.74,.2),vec3(.8,.33,.05),smoothstep(.35,.95,ball)+.25*(sin(w*40.)*.5));
      iris*=1.-.35*smoothstep(.0,.16,e.y);
      iris*=mix(vec3(.75,.7,.75),vec3(1.05),uFrame.w)+uEye.w;
      iris=mix(iris,vec3(.02,.015,.03),1.-smoothstep(uEye.z-.04,uEye.z+.04,ball));
      iris=mix(iris,vec3(.05,.03,.04),smoothstep(.84,.94,ball));
      vec2 shine=e-vec2(m.x<0.?.05:-.05,.06);
      iris+=vec3(1.,.95,.85)*(1.-smoothstep(.014,.03,length(shine)));
      vec3 lids=mix(vec3(.74,.53,.36),vec3(.4,.24,.18),.5+.5*sin(e.y*70.))*(.75+.4*(1.-smoothstep(.2,1.,ball)));
      lids=mix(lids,vec3(.07,.045,.05),1.-smoothstep(.008,.02,abs(e.y-line)));
      eyes=in1*see;
      s=mix(s,lids,in1*(1.-see));
      s*=.55+.5*n.z+.1*side;
      s=lit(s,rim*(1.-eyes));
      s=mix(s,mix(iris,vec3(.26,.2,.27),.25*uLamp.z),eyes);
    }else s=lit(s*(.55+.5*n.z+.1*side),rim);
    put(s,1.-smoothstep(1.-soft*2.,1.+soft*2.,r+fluff));
  }
  // Its beak stands out from the ball.
  vec3 a=onHead(vec3(0.,-.1,.98)),b=onHead(vec3(0.,-.36,1.07));
  float seen=smoothstep(-.2,.15,a.z);
  if(seen>0.){
    vec3 d=limb(q,a.xy,b.xy,.075,.018);
    put(lit(mix(vec3(.12,.1,.12),vec3(.62,.52,.46),smoothstep(-.4,1.,d.z+.5*d.y*toSun.x)*.6),0.),(1.-smoothstep(-soft*2.,soft*2.,d.x))*seen);
  }
}
void main(){
  vec2 p=(outTexCoord-.5)*vec2(uFrame.x,1.);
  shade=uMood.x*(.2+.14*uFrame.w+.2*smoothstep(-.1,.5,p.y));
  c=vec3(.03,.015,.04)*shade;
  if(uMood.w>0.){
    // Something wide goes by before the light, and makes no sound.
    vec2 w=(p-uMood.yz)/min(1.,uFrame.x/1.1);
    float x=abs(w.x)/.42,k=sqrt(x*x+.03)-.17,y=w.y-.06*sin(min(k,1.)*3.),thick=.05*sqrt(max(0.,1.-x))*(1.+.7*x-.5*x*x)+.028*exp(-sq(x/.13));
    float dark=(1.-smoothstep(-.022,.022,abs(y)-thick))*(1.-smoothstep(.85,1.,x));
    put(vec3(.03,.02,.06),.42*uMood.w*dark);
  }
  if(uBody.w>0.){
    soft=.7/(uFrame.y*uBody.z);
    vec2 q=(p-uBody.xy)/uBody.z;
    if(q.y>-1.&&q.y<4.2&&abs(q.x)<3.3){
      toSun=uSun.xy-uBody.xy-vec2(0.,uBody.z);
      toSun/=max(length(toSun),.25);
      vec3 behind=c;
      float cover=shade;
      if(uWing.w<.5){wing(q,-1.);wing(q,1.);}
      body(q);
      if(uWing.w>.5){wing(q,-1.);wing(q,1.);}
      head(q);
      // A hill lies there, wide and low. It thins out like mist, and somebody rises out of it.
      if(uHill.x>0.){
        float up=1.-smoothstep(.62,.95,uHill.x);
        c=mix(behind,c,up);
        shade=mix(cover,shade,up);
        vec3 n=air(vec2(q.x*.17+.3,q.y*.12));
        float top=1.5*exp(-sq(q.x/1.75))+.5*(air(vec2(q.x*.09+.1,.37)).r-.5)+.07*(air(vec2(q.x*.9,.7)).g-.5)-q.y;
        vec3 land=mix(vec3(.1,.1,.18),vec3(.23,.17,.2),uFrame.w)*(.72+.5*n.g);
        land+=mix(vec3(.02,.02,.05),vec3(.2,.1,.07),uFrame.w)*exp(-max(0.,top)*5.)*(.5+.8*n.b);
        put(land,.86*smoothstep(-.03,.03,top)*(1.-smoothstep(2.4,3.2,abs(q.x)))*smoothstep(0.,.4,1.4*uHill.x-n.r));
      }
      // Morning mist lies round its feet.
      float mist=mix(1.,smoothstep(-.05,.55,q.y+.35*(air(vec2(q.x*.13+.004*uFrame.z,q.y*.1)).r-.5)),uWing.z)*uBody.w;
      c=mix(behind,c,mist);
      shade=mix(cover,shade,mist);
    }
  }
  // Premultiplied: shade is what it covers, and colour beyond that is light added to the world.
  gl_FragColor=vec4(c,clamp(shade,0.,1.))*uSun.w;
}`);
