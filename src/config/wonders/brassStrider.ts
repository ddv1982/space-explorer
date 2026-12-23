import { shaderSource } from '../shaderSource.ts';

/** Seconds into the descent: it lowers its head, it has looked at you, it steps over you. */
export const bows = 14,
  read = 20,
  strides = 24.5;
/** When a foot comes down. Every one is a tick of the city. */
export const footfalls = [6.5, 8.6, 10.7, 12.8, 26.2, 28, 29.8, 31.6, 33.4, 35.1];
/** The same on its rounds far away. */
export const rounds = {
  gaze: [2, 3.8, 5.6, 7.4, 9.2, 20, 21.8, 23.6],
  greeting: [1.6, 3.3, 5, 6.7, 8.4, 10.1, 11.8, 13.5],
};
/** What the graphics chip must hold for it: the neck, the legs and the eight single uniforms. */
export const VECTORS = 2 + 4 + 8;

/** The maker of the clockwork city: a heron of old brass, as tall as the sky, with a clock for an eye. */
export const brassStrider = shaderSource(`
precision highp float;
varying vec2 outTexCoord;
uniform sampler2D uAir;
uniform sampler2D uDome;
uniform vec4 uView; // the part of the painting in view, as for the sky
uniform vec4 uFrame; // aspect, height in pixels, clock, daylight
uniform vec4 uBeat; // where the city ticks, how far the tick has spread, its strength
uniform vec3 uMood; // how dark the city is, haze in front of the bird, how much of the bird is here
uniform vec4 uHull; // middle of the body, size, facing
uniform vec4 uLegs[4]; // hip and knee, then foot and thickness: the far leg first
uniform vec4 uNeck[2]; // the four points of its curve, from the chest to the skull
uniform vec4 uHead; // facing, how far the eye is open, its light
uniform vec3 uDial; // hour hand, minute hand, turn of the wheels
uniform float uShow; // how much of all this is here
vec3 air(vec2 p){
  return texture2D(uAir,(vec2(.5,297.5)+vec2(511.,-255.)*fract(p))/vec2(512.,298.)).rgb;
}
float sq(float x){return x*x;}
vec3 c=vec3(0.);
float shade=0.;
float soft=.002;
void put(vec3 colour,float a){
  a*=uMood.z;
  c=mix(c,colour,a);
  shade=mix(shade,1.,a);
}
vec3 sky(vec2 at){
  return texture2D(uDome,vec2(at.x,clamp(at.y,.02,.98)*uView.y+uView.w)).rgb;
}
// Old brass: it mirrors the painting it stands in, and verdigris grows where rain runs.
vec3 brass(vec3 n,vec2 grain,float lit){
  vec3 g=air(grain);
  float worn=smoothstep(.42,.68,g.r+.12*n.y);
  vec3 base=mix(vec3(.56,.33,.11),vec3(.15,.36,.33),worn*.62);
  vec3 mirror=sky(outTexCoord+n.xy*vec2(.16,.2));
  mirror*=mix(vec3(.3,.42,.5),vec3(1.),uFrame.w);
  float sun=max(0.,dot(n,normalize(vec3(-.45,.75,.5))));
  vec3 colour=base*(.1+.55*sun)*mix(vec3(.5,.62,.72),vec3(1.05,1.,.92),uFrame.w);
  colour+=base*mirror*1.5*(.35+.65*(1.-n.z));
  colour+=vec3(1.,.82,.5)*pow(sun,22.)*.55*(1.-.7*worn);
  // Light that falls on it from below: the lamps of the city and yours.
  colour+=vec3(.5,.24,.07)*sq(max(0.,-n.y))*.5;
  // At night brass is grey, and only the moon draws its edge.
  colour=mix(mix(vec3(dot(colour,vec3(.3,.5,.2))),colour,.66)*vec3(1.12,1.22,1.26),colour,uFrame.w);
  colour+=mix(vec3(.3,.46,.56),vec3(.75,.6,.4),uFrame.w)*sq(sq(1.-n.z))*smoothstep(-.35,.6,n.y-.35*n.x)*(.8+1.6*uMood.y);
  return colour*(.72+.5*g.g)*lit;
}
// Along and across a tapered limb. z is the distance beyond its skin.
vec3 limb(vec2 p,vec2 a,vec2 b,float ra,float rb){
  vec2 ba=b-a,pa=p-a;
  float span=max(1e-5,dot(ba,ba));
  float h=clamp(dot(pa,ba)/span,0.,1.),r=mix(ra,rb,h);
  float side=(pa.x*-ba.y+pa.y*ba.x)/sqrt(span);
  return vec3(h,side/r,length(pa-ba*h)-r);
}
// The direction of a point, also of the middle itself.
float angle(vec2 v){return dot(v,v)>0.?atan(v.y,v.x):0.;}
vec3 round3(vec2 dir,float across){
  across=clamp(across,-1.,1.);
  return vec3(vec2(-dir.y,dir.x)*across,sqrt(max(0.,1.-across*across)));
}
// A wheel with teeth and spokes, seen from the side.
void wheel(vec2 p,float r,float teeth,float turn,float lit){
  float d=length(p);
  if(d>r*1.2)return;
  float a=angle(p)+turn;
  float tooth=smoothstep(-.35,.35,cos(a*teeth));
  float rim=r*(.9+.13*tooth);
  float spoke=abs(sin(a*2.5))*d;
  float open=smoothstep(r*.3,r*.3+soft,d)*(1.-smoothstep(r*.68,r*.68+soft,d))*smoothstep(r*.085,r*.085+soft,spoke);
  float on=(1.-smoothstep(rim-soft,rim+soft,d));
  float bevel=smoothstep(.72,.9,d/r)-(1.-smoothstep(.16,.3,d/r));
  vec3 n=normalize(vec3(p/max(d,1e-4)*(.5*bevel+.25*sin(d/r*26.)*.6),.75));
  vec3 colour=brass(n,p/r*.05,lit)*(.75+.35*smoothstep(0.,.1,abs(d/r-.72)));
  put(vec3(.03,.022,.02)+vec3(.35,.13,.03)*(1.-d/r)*lit,on*.92);
  put(colour,on*(1.-open));
  put(brass(normalize(vec3(p/r*3.,1.)),p,lit*1.3),1.-smoothstep(r*.16-soft,r*.16+soft,d));
}
void leg(vec2 p,vec4 upper,vec4 lower,float lit){
  float r=lower.w,facing=uHull.w;
  vec2 hip=upper.xy,knee=upper.zw,foot=lower.xy;
  vec2 low=min(min(hip,knee),foot)-r*6.,high=max(max(hip,knee),foot)+r*6.;
  if(p.x<low.x||p.x>high.x||p.y<low.y||p.y>high.y)return;
  // Four toes, spread wide to carry a city.
  for(int i=0;i<3;i++){
    float k=float(i);
    vec2 tip=foot+vec2(facing*(k<1.5?2.6+2.4*k:-3.2),-1.5-.2*k)*r;
    vec3 toe=limb(p,foot+vec2(0.,.4*r),tip,r*.72,r*.3);
    if(toe.z<soft)put(brass(round3(normalize(tip-foot),toe.y),p*.7,lit*.8),1.-smoothstep(-soft,soft,toe.z));
  }
  // Shin: a polished rod inside a riveted sleeve.
  vec3 s=limb(p,knee,foot,r*.8,r*.62);
  vec2 dir=normalize(foot-knee);
  if(s.z<soft){
  float sleeve=1.-smoothstep(.55,.56,s.x);
  float across=s.y*(sleeve>.5?1.:1.45);
  float on=1.-smoothstep(-soft,soft,s.z+(sleeve>.5?0.:r*.2));
  float band=smoothstep(.018,.03,abs(fract(s.x*7.)-.5)*.143);
  vec3 skin=brass(round3(dir,across),vec2(s.x*.5,s.y*.06)+.2,lit*(sleeve>.5?1.:1.35))*(.4+.6*band);
  skin*=1.-.7*exp(-sq((s.x-.56)*70.));
  // A slit of light runs down the sleeve.
  skin+=vec3(1.,.5,.13)*sleeve*(1.-smoothstep(.1,.2,abs(s.y-.1)))*smoothstep(.06,.1,s.x)*band*(.35+.3*sin(uDial.z*2.-s.x*9.))*lit;
  put(skin,on);
  }
  // Thigh: heavier, plated.
  vec3 t=limb(p,hip,knee,r*1.75,r*.85);
  dir=normalize(knee-hip);
  if(t.z<soft){
  float plate=fract(t.x*5.+.35*sq(t.y));
  vec3 thigh=brass(round3(dir,t.y),vec2(t.x*.4,t.y*.09)+.6,lit)*(.35+.65*smoothstep(0.,.13,plate))*(.8+.3*plate);
  put(thigh,1.-smoothstep(-soft,soft,t.z));
  }
  wheel(p-knee,r*1.75,14.,uDial.z*1.4,lit);
  wheel(p-hip,r*2.5,20.,-uDial.z,lit);
}
vec2 neck(float u){
  float v=1.-u;
  return v*v*v*uNeck[0].xy+3.*v*v*u*uNeck[0].zw+3.*v*u*u*uNeck[1].xy+u*u*u*uNeck[1].zw;
}
// How thick it is there.
float girth(float u){return .062-.031*smoothstep(0.,1.,u*1.3);}
void main(){
  float aspect=uFrame.x,px=1./uFrame.y;
  vec2 p=vec2((outTexCoord.x-.5)*aspect,outTexCoord.y-.5);
  vec3 paint=sky(outTexCoord);
  // Its lamps and gilded edges.
  float glow=smoothstep(.08,.5,paint.r-paint.b)*smoothstep(.3,.8,paint.r);
  float dark=uMood.x*(.5+.12*smoothstep(-.1,.5,p.y));
  shade=1.-(1.-dark)*(1.-.62*uMood.x*glow);
  c=vec3(.012,.026,.036)*shade;
  // The tick spreads from the great clock, and all metal and glass answers.
  float far=length(p-uBeat.xy);
  c+=vec3(1.,.66,.26)*uBeat.w*((.12+1.2*max(glow,smoothstep(.62,.85,paint.g)))*exp(-sq((far-uBeat.z)*9.))*exp(-far*far*1.6)*(1.-.85*smoothstep(.3,.95,paint.g))+.5*exp(-far*far*90.)*exp(-uBeat.z*4.));
  float s=uHull.z;
  float bare=shade;
  if(uMood.z>0. && s>0.){
    soft=px*.9;
    float facing=uHull.w;
    vec2 q=(p-uHull.xy)/s;
    q.x*=facing;
    leg(p,uLegs[0],uLegs[1],.5);
    // The neck: rings of brass around a tube of warm light, along one smooth curve.
    float best=9.,along=0.,across=0.;
    vec2 way=vec2(0.,1.);
    vec4 box=vec4(min(min(uNeck[0].xy,uNeck[0].zw),min(uNeck[1].xy,uNeck[1].zw)),max(max(uNeck[0].xy,uNeck[0].zw),max(uNeck[1].xy,uNeck[1].zw)));
    float thick=.07*s;
    if(p.x>box.x-thick&&p.y>box.y-thick&&p.x<box.z+thick&&p.y<box.w+thick){
      float u=0.,near=9.,last=9.;
      // Where it folds, two or three stretches of it can be equally near: follow each to its own nearest point.
      for(int i=0;i<=21;i++){
        float k=float(i)*.05,next=i>20?9.:length(neck(k)-p)-girth(k)*s;
        if(last<=near&&last<next&&last<thick){
          float from=max(0.,k-.1),to=min(1.,k);
          for(int j=0;j<10;j++){
            float a=mix(from,to,.382),b=mix(from,to,.618);
            if(length(neck(a)-p)-girth(a)*s<length(neck(b)-p)-girth(b)*s)to=b;else from=a;
          }
          float at=(from+to)*.5,gap=length(neck(at)-p)-girth(at)*s;
          if(gap<best){best=gap;u=at;}
        }
        near=last;
        last=next;
      }
      vec2 o=p-neck(u);
      float wide=girth(u)*s,v=1.-u;
      way=normalize(v*v*(uNeck[0].zw-uNeck[0].xy)+2.*v*u*(uNeck[1].xy-uNeck[0].zw)+u*u*(uNeck[1].zw-uNeck[1].xy)+1e-5);
      along=u*10.;
      across=clamp((way.x*o.y-way.y*o.x)/wide,-1.,1.);
    }
    if(best<soft){
      float r=fract(along*2.6);
      float bead=sqrt(max(0.,1.-sq(r*2.-1.)));
      vec3 n=round3(way,across);
      n=normalize(n+vec3(way*(r-.5)*1.1,0.));
      float gap=1.-smoothstep(.03,.1,min(r,1.-r));
      vec3 skin=brass(n,vec2(along*.09,across*.07),1.3)*(.6+.5*bead)*(.35+.65*smoothstep(.3,2.4,along));
      skin=mix(skin,vec3(1.,.5,.13)*(.35+.35*sin(uDial.z*2.-along*.9))*n.z,gap*.55);
      put(skin,1.-smoothstep(-soft,soft,best));
    }
    if(abs(q.x)<.75 && abs(q.y)<.5){
      float keep=soft;
      soft/=s;
      // Tail: long blades of brass.
      for(int i=0;i<6;i++){
        float k=float(i);
        vec2 tip=vec2(-.6+.045*k,-.17-.035*k+.012*sin(uDial.z*.5+k));
        vec3 b=limb(q,vec2(-.1,.03-.012*k),tip,.042,.012);
        if(b.z>soft)continue;
        vec3 n=round3(normalize(tip),b.y);
        n.x*=facing;
        put(brass(n,vec2(b.x*.5+k*.13,b.y*.05),.62+.07*k)*(.6+.4*smoothstep(.05,.2,abs(b.y))),1.-smoothstep(-soft,soft,b.z));
      }
      // The body: an egg of overlapping plates, open below, where its wheels turn over a fire.
      vec2 e=vec2(q.x-.02,q.y-.18*q.x)/vec2(.3,.165-.05*q.x);
      float d=length(e);
      float on=1.-smoothstep(1.-soft*5.,1.+soft*5.,d);
      if(on>0.){
        vec3 n=vec3(e*.96,sqrt(max(.02,1.-d*d)));
        vec2 g=vec2(q.x*15.-q.y*5.,q.y*17.+q.x*2.);
        g.y+=.5*mod(floor(g.x),2.);
        vec2 f=vec2(fract(g.x),fract(g.y)-.5),cell=floor(g);
        float ge=length(f*vec2(.8,1.));
        if(ge>.56){cell+=vec2(1.,f.y>0.?.5:-.5);ge=length((f-vec2(1.,f.y>0.?.5:-.5))*vec2(.8,1.));}
        float id=fract(sin(dot(cell,vec2(12.9898,78.233)))*43758.55);
        n=normalize(n+vec3((ge-.3)*.35,0.,0.));
        n.x*=facing;
        put(brass(n,q*.35+id*.3,.75+.35*id)*(.4+.6*(1.-smoothstep(.4,.55,ge))),on);
        vec2 w=(q-vec2(.125,-.03))/vec2(.94,.74);
        float port=length(w);
        if(port<.125){
          float in1=1.-smoothstep(.105,.105+soft*2.,port);
          put(vec3(.05,.02,.01)+vec3(1.,.42,.09)*exp(-dot(w-vec2(0.,-.05),w-vec2(0.,-.05))*160.)*(.8+.2*sin(uDial.z*3.)),in1);
          wheel(w-vec2(-.035,.02),.06,16.,uDial.z,.95);
          wheel(w-vec2(.05,-.018),.042,11.,-uDial.z*1.45+.2,1.1);
        }
        float ring=1.-smoothstep(0.,soft*2.,abs(port-.112)-.01);
        put(brass(normalize(vec3(w/max(port,.001)*(port-.112)*60.*vec2(facing,1.),1.)),w,1.2),ring);
      }
      // The folded wing lies over it.
      for(int i=0;i<7;i++){
        float k=float(i);
        vec2 root=vec2(.17-.05*k,.115-.013*k),tip=vec2(-.2-.05*(6.-k),-.045-.02*k+.03*(6.-k)*.4);
        vec3 b=limb(q,root,tip,.036,.014);
        if(b.z>soft)continue;
        vec3 n=round3(normalize(tip-root),b.y);
        n.x*=facing;
        float quill=1.-smoothstep(.04,.16,abs(b.y));
        float barb=1.-.3*air(vec2(b.x*1.7+k*.37,b.y*.12)).g*(.6+.4*sin(b.x*61.+k*2.+abs(b.y)*5.));
        put((brass(n,vec2(b.x*.45+k*.21,b.y*.05),.7+.08*k)*barb+vec3(.5,.3,.1)*quill*.25)*(.45+.55*smoothstep(-1.,-.55,b.y)),1.-smoothstep(-soft,soft,b.z));
      }
      vec2 joint=q-vec2(.17,.095);
      joint.x*=facing;
      wheel(joint,.062,18.,-uDial.z*.6,1.05);
      soft=keep;
    }
    leg(p,uLegs[2],uLegs[3],1.);
    // The head, in lengths of its own skull.
    vec2 fwd=uHead.xy;
    float size=.09145*s;
    vec2 o=p-uNeck[1].zw;
    vec2 h=vec2(dot(o,fwd),dot(o,vec2(-fwd.y,fwd.x))*facing)/size;
    vec2 e=h-vec2(.12,.08);
    float r=length(e);
    if(h.x>-3.4 && h.x<5. && abs(h.y)<2.6){
      float keep=soft;
      soft/=size;
      // Two plumes sweep back from the crown.
      for(int i=0;i<3;i++){
        float k=float(i);
        vec2 tip=vec2(-2.9+.5*k,.55+.42*k);
        float bow=.35*sin(3.14*clamp(-h.x/2.8,0.,1.));
        vec3 b=limb(h-vec2(0.,bow),vec2(.1,.6),tip,.13,.02);
        if(b.z>soft)continue;
        vec3 n=round3(normalize(tip),b.y);
        put(brass(vec3(n.x*facing,n.yz),vec2(b.x*.4+k*.3,b.y*.05),.75+.15*k),1.-smoothstep(-soft,soft,b.z));
      }
      // A long bill in two halves, with light between them.
      float x=clamp((h.x-.5)/3.9,0.,1.);
      float top=mix(.48,.0,pow(x,.75))-.1*x,low=mix(-.5,-.12,pow(x,.6)),line=-.06*(1.-x)-.1*x;
      float bill=min(min(top-h.y,h.y-low),min(h.x-.3,4.4-h.x));
      float v=h.y>line?(h.y-line)/max(.02,top-line):(h.y-line)/max(.02,line-low);
      vec3 n;
      if(bill>-soft){
      n=normalize(vec3(-fwd.y*v*facing,fwd.x*v*facing,.9));
      vec3 horny=brass(n,vec2(h.x*.09,h.y*.12)+.35,1.05)*(.55+.45*smoothstep(0.,.05,abs(h.y-line)));
      horny*=.8+.2*smoothstep(.02,.06,abs(fract(h.x*1.6)-.5));
      horny+=vec3(1.,.5,.12)*exp(-abs(h.y-line)*34.)*(1.-x)*.5;
      put(horny,smoothstep(-soft,soft,bill));
      }
      float d=length(h*vec2(.86,1.));
      if(d<1.+soft*2.){
        n=vec3(h*.9,sqrt(max(.03,1.-d*d)));
        n=vec3(n.x*fwd.x-n.y*fwd.y*facing,n.x*fwd.y+n.y*fwd.x*facing,n.z);
        float seam=smoothstep(.012,.045,abs(abs(angle(h))-2.1))*smoothstep(.01,.03,abs(d-.86));
        put(brass(n,h*.11+.7,1.05)*(.45+.55*seam),1.-smoothstep(1.-soft,1.+soft,d));
      }
      // Its eye is a clock, and it is right.
      if(r<.8){
        put(brass(normalize(vec3(o/size/max(r,.01)*(r-.7)*8.,1.)),e*.2,1.35),1.-smoothstep(.74-soft,.74+soft,r));
        // Upright, however it holds its head.
        vec2 f=(o-(fwd*.12+vec2(-fwd.y,fwd.x)*facing*.08)*size)/size;
        float a=angle(f.yx);
        vec3 face=mix(vec3(1.,.93,.72),vec3(1.,.62,.2),smoothstep(.1,.66,r))*(.5+.5*uHead.w);
        float hour=abs(fract(a*12./6.28318+.5)-.5)*6.28318/12.*r,minute=abs(fract(a*60./6.28318+.5)-.5)*6.28318/60.*r;
        float ink=(1.-smoothstep(.022,.022+soft,hour))*smoothstep(.44,.44+soft,r)*(1.-smoothstep(.58,.58+soft,r));
        ink=max(ink,(1.-smoothstep(.006,.006+soft,minute))*smoothstep(.56,.57,r)*(1.-smoothstep(.6,.61,r))*.8);
        ink=max(ink,1.-smoothstep(0.,soft,abs(r-.4)-.008));
        vec3 hand=limb(f,vec2(0.),vec2(sin(uDial.x),cos(uDial.x))*.33,.05,.022),tall=limb(f,vec2(0.),vec2(sin(uDial.y),cos(uDial.y))*.54,.034,.012);
        ink=max(ink,1.-smoothstep(-soft,soft,min(min(hand.z,tall.z),r-.07)));
        face=mix(face,vec3(.06,.03,.02),ink*.94);
        // Old enamel under curved glass.
        face*=.74+.42*air(f*.22+.3).r;
        face+=vec3(.5,.48,.42)*smoothstep(.02,.1,.5-length(f-vec2(-.1,.12)))*(1.-smoothstep(.02,.1,.52-length(f-vec2(-.03,.04))))*.3;
        put(face,1.-smoothstep(.63-soft,.63+soft,r));
        // Lids: the blades of an iris.
        float wide=.68*uHead.z;
        float turn=a+(1.-uHead.z)*1.3,part=6.28318/7.;
        float poly=r*cos(mod(turn,part)-part*.5)/cos(part*.5);
        float blade=mod(floor(turn/part),2.);
        float lid=smoothstep(wide-soft,wide+soft,poly)*(1.-smoothstep(.63-soft,.63+soft,r));
        put(brass(normalize(vec3(sin(floor(turn/part)*part),cos(floor(turn/part)*part),1.4)),f*.3+blade*.4,.85+.25*blade)*(.5+.5*smoothstep(0.,.05,abs(mod(turn,part)-.02))),lid);
      }
      soft=keep;
    }
    // Its light reaches further than its head.
    c+=vec3(1.,.68,.3)*uHead.w*uHead.z*(.34*exp(-r*r*.55)+.1*exp(-r*.8))*uMood.z;
    // Distance gives it the colour of the air, most of all low down.
    float solid=clamp((shade-bare)/max(.05,1.-bare),0.,1.);
    c=mix(c,mix(vec3(.15,.2,.27),vec3(.6,.42,.33),uFrame.w),uMood.y*(1.15-.9*smoothstep(-.2,.25,p.y))*solid);
  }
  // Premultiplied: shade is what it covers, and colour beyond that is light added to the sky.
  gl_FragColor=vec4(c,clamp(shade,0.,1.))*uShow;
}`);
