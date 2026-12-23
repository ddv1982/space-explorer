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
uniform vec4 uLamp; // how many lamps burn, how bright, haze before it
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
  colour*=mix(vec3(.4,.43,.66),vec3(1.04,1.,.97),uFrame.w);
  colour+=vec3(1.,.62,.26)*rim*mix(.35,.8,uFrame.w);
  return mix(colour,mix(vec3(.16,.16,.27),vec3(.42,.31,.38),uFrame.w),uLamp.z);
}
// Small feathers in rows: how far down one you are, and a number of its own.
vec2 rows(vec2 p){
  float u=fract(p.x)-.5,v=p.y+1.5*u*u;
  return vec2(fract(v),air(vec2(floor(p.x)*.137+.05,floor(v)*.173+.05)).r);
}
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
    float gap=mix(1.,smoothstep(.5,.5-.05-.09*hand,abs(f)+.12*smoothstep(.6,1.,R/reach)*hand),open*smoothstep(.45,.75,R/reach)*hand);
    float down=R/reach;
    float bar=smoothstep(-.1,.45,sin(R*17.+1.6*own-2.5*f*f)+.5*(grain-.5));
    vec3 dark=vec3(.17,.105,.09),pale=vec3(.66,.47,.3);
    vec3 s=mix(dark,pale,bar*(.35+.5*down)*mix(1.,.6,hand));
    s*=.72+.5*(.5+f)*(1.-.5*down)+.2*own;
    s*=1.-.55*smoothstep(.42,.5,abs(f))-.3*(1.-smoothstep(.0,.05,abs(f)));
    // Shorter feathers lie over them in two layers.
    vec2 r=rows(vec2(T*17.+.5*floor(R*9.),R*8.));
    float cover=1.-smoothstep(.36,.46,down+.12*sq(2.*(fract(T*17.)-.5)));
    vec3 k=mix(vec3(.24,.15,.12),vec3(.72,.53,.35),smoothstep(.5,.95,r.x)*.6+.35*r.y*grain);
    s=mix(s,k,cover);
    s*=mix(.75,1.,smoothstep(0.,.25,R))*(1.-.25*smoothstep(.36,.5,down)*(1.-smoothstep(.5,.62,down)));
    float glow=.5*smoothstep(.45,1.,down)*open*(.4+.6*bar);
    put(lit(s,.22*glow),smoothstep(-soft*2.,soft*2.,tip)*gap);
  }
  if(far<soft*2.){
    vec2 r=rows(p*vec2(9.,11.));
    vec3 s=mix(vec3(.2,.125,.11),vec3(.68,.5,.33),.5*smoothstep(.45,.95,r.x)+.3*r.y);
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
  vec2 e=vec2(q.x/(.8-.13*(q.y-.85)),(q.y-.86)/1.12);
  float r=length(e),grain=air(q*vec2(.43,.31)).g,fluff=.035*(air(q*vec2(1.9,.7)+.3).r-.5);
  if(r<1.05){
    vec3 n=vec3(e,sqrt(max(0.,1.-r*r)));
    float side=dot(e,toSun),rim=smoothstep(.82,1.,r)*(.35+.65*smoothstep(-.3,.8,side));
    // Its breast: pale feathers with a dark drop in each, in rows between each other.
    float row=floor((1.5-q.y)/.2),odd=mod(row,2.),x=q.x/.215+.5*odd;
    vec2 cell=vec2((fract(x+.5)-.5)*.215,q.y-1.4+.2*row);
    float place=floor(x+.5)-.5*odd,own=air(vec2(place*.11,row*.17)+.3).r;
    float drop=length(vec2(cell.x*(1.6+3.*smoothstep(-.06,.09,cell.y)),cell.y*.72)),streak=1.-smoothstep(.03,.052,drop+.02*(own-.5));
    float bars=smoothstep(.2,.8,sin(q.y*62.+9.*abs(cell.x)+5.*own))*smoothstep(.02,.05,abs(cell.x));
    vec3 front=mix(vec3(.5,.33,.24),vec3(.95,.79,.58),smoothstep(-1.1,.7,n.y+.35*n.z)*(.72+.45*grain));
    front=mix(front,vec3(.36,.22,.17),.4*bars+.32*smoothstep(.55,1.,abs(e.x)));
    front*=1.-.12*smoothstep(.07,.1,abs(cell.x));
    // Fourteen of them are lamps: five, four, three and two.
    float mine=row>=0.&&row<=3.&&abs(place)<2.1-.5*row+.45?1.:0.;
    float before=row<.5?0.:row<1.5?5.:row<2.5?9.:12.,index=before+place+.5*(4.-row);
    float burn=mine*clamp(uLamp.x-index,0.,1.)*uLamp.y;
    front=mix(front,vec3(.2,.12,.11),streak*(.85-.5*burn));
    // Its back: brown, with a pale edge on every feather.
    vec2 b=rows(vec2(q.x*(6.5-1.2*q.y),q.y*5.6));
    vec3 mantle=mix(vec3(.17,.11,.12),vec3(.5,.35,.26),smoothstep(.1,.9,1.-b.x)*(.4+.7*b.y));
    mantle=mix(mantle,vec3(.85,.68,.48),.55*smoothstep(.2,.02,b.x)*b.y);
    vec3 s=mix(front,mantle,back);
    s*=.52+.55*n.z+.12*side;
    // Its head throws a shadow on it.
    s*=1.-.5*exp(-sq(max(0.,length((q-vec2(0.,1.85+uHead.w))*vec2(.8,1.))-.42)*5.));
    vec3 light=.55+.5*cos(6.28*(index*.071+.02)+vec3(0.,1.5,3.6));
    light=mix(vec3(1.,.78,.42),light*vec3(1.,.9,.95),.55);
    s=lit(s,rim*(1.-.3*back));
    s+=light*burn*(1.1*streak+.5*exp(-dot(cell,cell)*170.))*(1.-back);
    // All together they warm the whole breast.
    s+=vec3(.5,.27,.12)*uLamp.x/14.*uLamp.y*(1.-back)*exp(-dot(q-vec2(0.,1.1),q-vec2(0.,1.1))*2.2)*.4;
    put(s,1.-smoothstep(1.-soft*2.,1.+soft*2.,r+fluff));
  }
}
vec2 size;
// Where a place on its head is on the screen, and whether that is on this side.
vec3 onHead(vec3 m){
  float y=m.y*cos(uHead.y)+m.z*sin(uHead.y),z=m.z*cos(uHead.y)-m.y*sin(uHead.y);
  float x=m.x*cos(uHead.x)+z*sin(uHead.x);
  z=z*cos(uHead.x)-m.x*sin(uHead.x);
  return vec3(turn(vec2(x,y)*size,uHead.z)+vec2(0.,1.93+uHead.w),z);
}
void head(vec2 q){
  size=vec2(.68,.57);
  if(length(q-vec2(0.,1.93+uHead.w))>1.3)return;
  float grain=air(q*vec2(.5,.4)+.6).g;
  for(int i=0;i<2;i++){
    float s=i==0?-1.:1.;
    vec3 a=onHead(vec3(s*.5,.66,.25)),b=onHead(vec3(s*.86,1.34,.05));
    vec3 d=limb(q,a.xy,b.xy,.16,.012);
    float stripes=smoothstep(-.2,.6,sin(d.y*7.+2.*grain));
    put(lit(mix(vec3(.13,.085,.09),vec3(.62,.44,.3),.65*stripes)*(.8+.25*d.y*toSun.x),.45*smoothstep(.5,1.,dot(d.yz,toSun))),1.-smoothstep(-soft*2.,soft*2.,d.x+.02*(grain-.5)));
  }
  vec2 h=turn(q-vec2(0.,1.93+uHead.w),-uHead.z)/size;
  float r=length(h),fluff=.05*(air(h*vec2(.9,.8)+.3).r-.5);
  if(r<1.05){
    vec3 n=vec3(h,sqrt(max(0.,1.-r*r)));
    vec3 m=vec3(n.x*cos(uHead.x)-n.z*sin(uHead.x),n.y,n.z*cos(uHead.x)+n.x*sin(uHead.x));
    m.yz=vec2(m.y*cos(uHead.y)-m.z*sin(uHead.y),m.z*cos(uHead.y)+m.y*sin(uHead.y));
    float side=dot(h,toSun),rim=smoothstep(.8,1.,r)*(.35+.65*smoothstep(-.3,.8,side));
    // Behind: small feathers that run back from the crown.
    vec2 b=rows(vec2(m.x*7.,m.y*7.+m.z));
    vec3 s=mix(vec3(.19,.125,.12),vec3(.66,.47,.32),.6*smoothstep(.5,1.,1.-b.x)*b.y+.3*grain);
    float across=abs(m.x),eyes=0.;
    if(m.z>-.1){
      vec2 e=vec2(across-.37,m.y-.02);
      float d=length(e*vec2(1.,.9)),w=abs(e.x)+abs(e.y)<1e-5?0.:atan(e.y,e.x),edge=.45+.04*sin(w*2.);
      float face=(1.-smoothstep(edge-.02,edge+.02,d))*smoothstep(-.1,.1,m.z);
      // The two round faces: fine rays round each eye, and a dark line about them.
      float rays=.5+.5*sin(w*34.+6.*air(vec2(w*.4,d)).r);
      vec3 disc=mix(vec3(.86,.62,.4),vec3(.52,.31,.21),smoothstep(.16,.44,d))*(.78+.32*rays*smoothstep(.16,.3,d));
      disc=mix(disc,vec3(.2,.115,.1),.75*(1.-smoothstep(.17,.25,d))+.8*smoothstep(edge-.07,edge-.01,d));
      s=mix(s,disc,face);
      // White brows, and a white chin.
      float brow=(1.-smoothstep(.03,.09,abs(across-.05-.62*max(0.,m.y-.0))-.035-.09*max(0.,m.y)))*smoothstep(-.16,.02,m.y)*(1.-smoothstep(.45,.75,m.y));
      float chin=exp(-sq((m.y+.5)/.13)-sq(m.x/.34));
      s=mix(s,vec3(1.,.9,.76)*(.75+.35*grain),smoothstep(0.,.2,m.z)*max(.85*brow,.75*chin));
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
      vec3 lids=mix(vec3(.74,.53,.36),vec3(.4,.24,.18),.5+.5*sin(e.y*70.))*(.75+.4*smoothstep(1.,.2,ball));
      lids=mix(lids,vec3(.07,.045,.05),1.-smoothstep(.008,.02,abs(e.y-line)));
      eyes=in1*see;
      s=mix(s,lids,in1*(1.-see));
      s*=.55+.5*n.z+.1*side;
      s=lit(s,rim*(1.-eyes));
      s=mix(s,mix(iris,vec3(.42,.31,.38),.25*uLamp.z),eyes);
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
  shade=uMood.x*(.2+.2*smoothstep(-.1,.5,p.y));
  c=vec3(.03,.015,.04)*shade;
  if(uMood.w>0.){
    // Something wide goes by before the light, and makes no sound.
    vec2 w=p-uMood.yz;
    float x=abs(w.x)/.62,y=w.y-.1*sin(min(x,1.)*3.14)+.05*x;
    float dark=(1.-smoothstep(.2,1.,x))*exp(-sq(y/(.12*(1.15-.8*min(1.,x)))))+.6*exp(-dot(w,w)*70.);
    put(vec3(.03,.02,.06),.55*uMood.w*min(1.,dark));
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
      // Morning mist lies round its feet.
      float mist=mix(1.,smoothstep(-.05,.55,q.y+.35*(air(vec2(q.x*.13+.004*uFrame.z,q.y*.1)).r-.5)),uWing.z)*uBody.w;
      c=mix(behind,c,mist);
      shade=mix(cover,shade,mist);
    }
  }
  // Premultiplied: shade is what it covers, and colour beyond that is light added to the world.
  gl_FragColor=vec4(c,clamp(shade,0.,1.))*uSun.w;
}`);
