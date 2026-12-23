import { shaderSource } from '../shaderSource.ts';

/** Seconds into the descent: the lamp finds you, the ship greets, the wind takes it back. */
export const finds = 15,
  greets = 21,
  scatters = 28;

/** The ship that lies in the desert, whole again: sand that remembers its shape, with the lights still on. */
export const sandShip = shaderSource(`
precision highp float;
varying vec2 outTexCoord;
uniform sampler2D uAir;
uniform sampler2D uDome;
uniform vec4 uView; // the part of the painting in view, as for the sky
uniform vec4 uFrame; // aspect, height in pixels, clock, daylight
uniform vec4 uMood; // darkness, sand that rises, where it rises, haze in front of the ship
uniform vec4 uShip; // middle, half its length, how much of it has gathered
uniform vec4 uPose; // tilt, how many windows are lit, how much of the ship is here, sand that falls from it
uniform vec4 uBeam; // the lamp, and the place it looks at
uniform vec2 uLamp; // light of the beam, light of the lamp
uniform float uShow; // how much of all this is here
const vec3 sand=vec3(1.,.66,.36),lampglow=vec3(1.,.8,.5);
vec3 air(vec2 p){
  return texture2D(uAir,(vec2(.5,297.5)+vec2(511.,-255.)*fract(p))/vec2(512.,298.)).rgb;
}
float sq(float x){return x*x;}
float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.55);}
vec3 c=vec3(0.);
float shade=0.;
void put(vec3 colour,float a){
  a=clamp(a,0.,1.)*uPose.z;
  c=mix(c,colour,a);
  shade=mix(shade,1.,a);
}
// Half the height of the hull: a blunt bow (-1), widest where the stern is torn off (1).
float hull(float x){
  float n=clamp((x+1.)*.5,0.,1.);
  return .05*sqrt(min(1.,n*9.))+.142*pow(n,.9);
}
// Its back is bent, like a rib.
float spine(float x){return .055*(x-.1)*(x-.1)-.02;}
// The colour of a sheet of sand that faces so far up.
vec3 dune(float up,float grain){
  vec3 lit=mix(vec3(.37,.34,.47),vec3(1.,.74,.48),uFrame.w),dark=mix(vec3(.055,.05,.105),vec3(.36,.18,.15),uFrame.w);
  return mix(dark,lit,clamp(.34+.52*up+.6*(grain-.5),0.,1.));
}
// A torn plate that sweeps back from the hull, bent by the wind.
float fin(vec2 q,float from,float to,float tip,float high){
  float h=(q.y-hull(from)*.86)/high;
  if(h<0.||h>1.)return 0.;
  float front=mix(from,tip,1.-pow(1.-h,1.7)),back=mix(to,tip+.004,1.-pow(1.-h,2.6));
  float torn=.05*(air(vec2(q.x*2.1,q.y*1.7)).g-.5)*(1.-h);
  return smoothstep(0.,.01,q.x-front+torn)*smoothstep(0.,.01,back-q.x+torn*2.);
}
void main(){
  float aspect=uFrame.x,t=uFrame.z,px=1./uFrame.y;
  vec2 p=vec2((outTexCoord.x-.5)*aspect,outTexCoord.y-.5);
  vec3 paint=texture2D(uDome,vec2(outTexCoord.x,outTexCoord.y*uView.y+uView.w)).rgb;
  shade=uMood.x*(.5+.16*smoothstep(-.2,.5,p.y));
  c=vec3(.02,.018,.05)*shade;
  // The lamp in the old wreck, or in the city behind it.
  vec2 far=p-uBeam.xy;
  float warm=smoothstep(.1,.5,paint.r-paint.b)*smoothstep(.35,.9,paint.r);
  c+=lampglow*uLamp.y*(1.-uPose.z)*(exp(-dot(far,far)*900.)+.5*exp(-length(far)*13.)*(.35+warm));
  // Sand lifts off the dunes and glitters.
  if(uMood.y>0.){
    for(int i=0;i<2;i++){
      float k=float(i),scale=13.+8.*k;
      vec2 g=vec2(p.x*scale+t*(.35+.2*k)+.4*sin(p.y*9.+t),p.y*scale-t*(.55+.25*k));
      vec2 cell=floor(g);
      float id=hash(cell+k*7.);
      vec2 o=fract(g)-.5-.3*vec2(cos(id*40.),sin(id*40.));
      float on=step(.5,id)*(.5+.5*sin(t*3.+id*60.));
      c+=mix(sand,lampglow,id)*on*uMood.y*exp(-sq((p.x-uMood.z)*1.3))*(1.-smoothstep(-.1,.42,p.y))*(exp(-dot(o,o)*700.)+.2*exp(-dot(o,o)*70.));
    }
  }
  float s=uShip.z;
  if(uPose.z>0. && s>0.){
    vec2 q=p-uShip.xy;
    float ca=cos(uPose.x),sa=sin(uPose.x);
    q=vec2(ca*q.x+sa*q.y,ca*q.y-sa*q.x)/s;
    q.y-=spine(q.x);
    float soft=px/s;
    // Wind takes sand from the ship all the time, most of all from the stern, and in the end all of it.
    vec3 gust=air(vec2(q.x*.24-t*.045,q.y*1.7+.3+.02*sin(t*.7)));
    vec3 fine=air(vec2(q.x*1.3-t*.11,q.y*6.1));
    vec3 paintwork=air(vec2(q.x*.8+.2,q.y*2.3));
    // The wind takes the hull first. The lights stay on until there is almost nothing left.
    float loose=1.-uShip.w,light=smoothstep(.02,.4,uShip.w);
    // Plates never sat quite flush, and some have slipped.
    float R=hull(q.x)*(.985+.03*hash(vec2(floor(q.x*8.5+.3),2.))*step(-.86,q.x)+.05*(paintwork.r-.5));
    float v=q.y/max(R,.001);
    // Far away it is whole.
    float wear=loose*1.7+(.42*smoothstep(.2,1.05,q.x)+.3*(1.-smoothstep(-1.,.1,v)))*(1.-min(1.,uMood.w*2.2))-.12;
    float hold=smoothstep(-.1,.12,.5+1.9*(gust.r*.42+fine.g*.4+paintwork.g*.18-.5)-wear);
    // A veil of sand streams behind it, thin curtains fall from the keel.
    if(q.x>-1. && q.x<2.6 && abs(q.y)<.6){
      float tail=smoothstep(-.1,1.,q.x)*(1.-smoothstep(1.1,2.6,q.x));
      float high=q.y-.05*smoothstep(.6,2.,q.x)*sin(q.x*4.-t*.6);
      float body=exp(-sq(high/(.17+.06*q.x)));
      float veil=tail*body*smoothstep(.36,.7,gust.g*.62+fine.r*.38);
      // It also rises from its back like snow from a ridge.
      float plume=smoothstep(R*.8,R*1.02,q.y)*exp(-max(0.,q.y-R)*24.)*smoothstep(.4,.66,air(vec2(q.x*.9-q.y*2.4-t*.09,q.y*1.7)).g)*smoothstep(-.7,.2,q.x)*step(q.x,1.05);
      put(dune(.55+q.y*2.,fine.b),max(veil*.7,plume*.6)*(1.-.45*loose));
    }
    if(uPose.w>0. && abs(q.x)<1. && q.y<0.){
      float below=-q.y-R*.62;
      if(below>0.){
        float lean=q.x-.16*below;
        float line=air(vec2(lean*1.7,q.y*.17+t*.07)).r*.6+air(vec2(lean*4.9+.3,q.y*.3+t*.13)).g*.4;
        float fall=smoothstep(.5,.74,line)*exp(-below*3.1)*smoothstep(0.,.05,below)*smoothstep(-.95,-.3,q.x)*(1.-smoothstep(.75,1.,q.x));
        put(dune(.6,line),fall*.6*uPose.w);
        c+=sand*fall*(.05+.08*uFrame.w)*uPose.w*uPose.z;
      }
    }
    if(abs(q.x)<1.14 && abs(q.y)<.44){
      // Torn plates stand up along its back.
      vec2 under=vec2(q.x,-q.y);
      float back=max(max(max(fin(q,-.06,.08,.24,.07),fin(q,.12,.34,.56,.13)),max(fin(q,.44,.62,.86,.1),fin(q,.6,.9,1.12,.2))),max(max(fin(under,-.62,-.3,-.2,.045),fin(under,.2,.42,.6,.07)),fin(under,.52,.86,1.06,.15)));
      put(dune(.05+.4*fine.r+q.y,paintwork.g)*.85,back*hold);
      // The bridge is a low ridge with one row of lights.
      vec2 b=(q-vec2(-.3,hull(-.3)*.93))/vec2(.13,.034);
      float ridge=1.-smoothstep(.95,1.02,length(vec2(b.x+.25*b.y,max(b.y,0.)))+.12*(fine.b-.5));
      put(dune(.1+.55*b.y,mix(paintwork.g,fine.g,.6))*(.6+.4*smoothstep(-.1,.35,b.y)),ridge*step(-1.,b.y)*hold);
      // The torn mouth, seen a little from the side.
      vec2 m=vec2(q.x-.93,q.y)/vec2(.075,hull(.93));
      float d=length(m),around=d>0.?atan(m.y,m.x):0.;
      float jag=(.75*pow(abs(sin(around*3.5+1.4*air(vec2(around*.16,.37)).r)),5.)+.5*(air(vec2(around*.42,.37)).r-.5))*smoothstep(-.1,.8,m.x);
      float skinEnd=1.-smoothstep(1.+jag-.03,1.+jag+.03,d);
      float tube=smoothstep(-soft*1.5-.001,soft*1.5+.001,R-abs(q.y)+.006*(fine.b-.5))*step(-1.,q.x);
      float on=max(tube*step(q.x,.93),skinEnd);
      float inside=(1.-smoothstep(.86,.93,d))*sq(max(0.,1.-loose*2.2));
      if(on>0.){
        float turn=asin(clamp(v,-1.,1.));
        // Bands of plates that bend around it, with ribs where plates are missing.
        float round1=q.x-.075*sqrt(max(0.,1.-v*v));
        float ring=round1*8.5,row=turn*3.6+.37*floor(ring);
        vec2 cell=vec2(floor(ring),floor(row)),f=vec2(fract(ring),fract(row));
        float id=hash(cell);
        float seam=(.68+.32*smoothstep(0.,.05,f.x))*(.8+.2*smoothstep(0.,.09,f.y));
        float ribs=.5+.5*cos(round1*8.5*6.28318*5.);
        float up=v*.82+.12*(id-.5);
        vec3 skin=dune(up,mix(paintwork.r,fine.g,.45))*seam*(.8+.34*id)*(.96+.04*ribs);
        // Loose sand runs along the plates.
        float drift=air(vec2(q.x*2.6-t*.05,v*1.4+q.x*.7)).g*.6+air(vec2(q.x*7.-t*.1,v*3.1)).r*.4;
        skin*=.8+.42*smoothstep(.32,.7,drift);
        skin+=dune(.9,.6)*.16*smoothstep(.58,.74,drift);
        float lost=smoothstep(.0,.03,paintwork.b*.7+fine.r*.3-.66+.2*step(.86,id)+.06*q.x);
        skin=mix(skin,dune(-.7,.4)*(.5+.6*ribs),lost*.85);
        // Light from above along its back, light of the desert under its belly.
        skin+=mix(vec3(.2,.21,.36),vec3(.9,.66,.42),uFrame.w)*pow(clamp(v,0.,1.),6.)*.5;
        skin+=sand*pow(clamp(-v,0.,1.),3.)*(.035+.16*uFrame.w);
        // Inside: ribs around a light that never went out.
        float depth=.5+.5*cos(d*17.+.6),spoke=.5+.5*cos(around*9.);
        vec3 deep=mix(vec3(.05,.025,.03),lampglow*vec3(1.,.72,.42),exp(-dot(m+vec2(.15,.1),m+vec2(.15,.1))*2.1))*(.55+.3*depth+.2*spoke);
        skin=mix(skin,deep,inside);
        put(skin,on*mix(hold,1.,.6*inside));
        // Where the wind bites, single grains catch the light.
        c+=mix(sand,vec3(.6,.6,.9),.5-.5*uFrame.w)*on*hold*(1.-hold)*(.25+1.1*smoothstep(.45,.75,fine.b))*(.25+.75*loose)*(1.-inside)*uPose.z;
        // Decks of windows along the hull. They go on one after another, from the bow.
        for(int i=0;i<3;i++){
          float k=float(i),deck=.42-.36*k,many=34.+9.*k;
          float at=(floor(round1*many)+.5)/many,name=hash(vec2(at*many,k+3.));
          // In groups, as rooms are.
          float room=air(vec2(at*.37+k*.29,.2+k*.31)).g;
          if(at<-.72+.1*k||at>.72||room<.47||name<.12)continue;
          float lit=smoothstep(0.,.03,uPose.y*2.-(at+1.)*.86-name*.16);
          vec2 w=vec2((fract(round1*many)-.5)/many,(turn-deck)*R);
          float tall=.0022+.018*R;
          float pane=1.-smoothstep(tall-soft*.7,tall+soft*1.3+.0006,length(vec2(w.x*1.25,max(0.,abs(w.y)-tall*.5))));
          float flame=.84+.16*sin(t*(1.+name)+name*50.);
          vec3 glass=mix(vec3(1.,.58,.22),vec3(1.,.84,.56),name);
          put(mix(dune(-.6,.5)*.5,glass*1.1,lit*flame),pane*mix(hold,1.,lit*(.45+.55*loose))*light);
          c+=glass*lit*flame*exp(-dot(w,w)*(1400./(.25+R*4.)))*sq(1.-sq(fract(round1*many)*2.-1.))*.3*on*(1.-inside)*uPose.z*light;
        }
      }
      // Small panes that keep clear of its rounded ends.
      float many=b.x*8.,name=hash(vec2(floor(many),9.));
      vec2 w=vec2((fract(many)-.5)/8.*.13,(b.y-.36)*.034);
      float pane=(1.-smoothstep(.0035-soft*.5,.0045+soft,length(vec2(w.x,max(0.,abs(w.y)-.003)))))*step(abs(floor(many)+.5),5.)*step(.2,name);
      float lit=smoothstep(.0,.05,uPose.y-.3-.2*name)*(.7+.3*name);
      put(mix(dune(-.6,.5)*.5,mix(vec3(1.,.58,.22),vec3(1.,.84,.56),name),lit),pane*ridge*mix(hold,1.,lit*(.45+.55*loose))*light);
      c+=vec3(1.,.66,.3)*lit*ridge*exp(-dot(w,w)*9000.)*sq(1.-sq(fract(many)*2.-1.))*.22*uPose.z*light;
      c+=lampglow*exp(-dot(m,m)*.55)*.2*uPose.z*sq(max(0.,1.-loose*1.8));
    }
    // Grains that glint while they let go.
    if(loose>.02){
      vec2 g=q*24.+vec2(-t*1.3,t*.25),cell=floor(g);
      float id=hash(cell);
      vec2 o=fract(g)-.5-.35*vec2(cos(id*40.),sin(id*40.));
      float body=(1.-smoothstep(-.02,.12,abs(q.y)-R))*step(-1.,q.x)*(1.-smoothstep(.9,1.6,q.x));
      c+=mix(sand,lampglow,id)*step(.45,id)*(.5+.5*sin(t*4.+id*70.))*exp(-dot(o,o)*160.)*body*loose*uPose.z*.8;
    }
    // Far away the air lies over it.
    c=mix(c,mix(vec3(.13,.13,.27),vec3(.93,.62,.46),uFrame.w)*shade,uMood.w*uPose.z*step(.001,shade));
    c+=lampglow*uLamp.y*(exp(-dot(far,far)*1500./s)+.35*exp(-length(far)*15./s))*uPose.z;
  }
  // The beam: dust makes it visible.
  if(uLamp.x>0.){
    vec2 to=uBeam.zw-uBeam.xy;
    float len=max(.001,length(to));
    to/=len;
    float u=dot(far,to),v=far.x*to.y-far.y*to.x;
    if(u>0.){
      float wide=.006+.085*u;
      float beam=exp(-sq(v/wide))*(1.-smoothstep(len*.9,len*1.25+.1,u))*smoothstep(0.,.02,u);
      float dust=.45+.8*smoothstep(.3,.75,air(vec2(p.x*.5-t*.02,p.y*.9+t*.013)).r);
      c+=lampglow*beam*dust*uLamp.x*(.16+.3*exp(-u*2.6));
    }
  }
  // Premultiplied: shade is what it covers, and colour beyond that is light added to the world.
  gl_FragColor=vec4(c,clamp(shade,0.,1.))*uShow;
}`);
