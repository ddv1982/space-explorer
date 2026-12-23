import { shaderSource } from '../shaderSource.ts';

/** Seconds into the descent: it hangs beside you, its eyes light up, the small ones come, it goes. */
export const hangs = 13,
  looks = 16,
  rises = 21,
  goes = 29;

/** A moth as wide as a cathedral, that sits on the largest window. The eyes on its wings are eclipses. */
export const nightMoth = shaderSource(`
precision highp float;
varying vec2 outTexCoord;
uniform sampler2D uAir;
uniform sampler2D uDome;
uniform vec4 uView; // the part of the painting in view, as for the sky
uniform vec4 uFrame; // aspect, height in pixels, clock, daylight
uniform vec4 uMood; // darkness, place of the shade that crosses the windows, how dark it is, light that comes after it
uniform vec4 uHome; // the great window: place, how wide its light is, how much of it is covered
uniform vec4 uMoth; // middle, size, how much of it is here
uniform vec4 uPose; // which way its head points, how wide each half of it looks
uniform vec4 uWing; // how far the wings are open, light that shines through them, light in the eyes, haze before it
uniform vec4 uFlap; // how high the wing tips are, how the tails sway, light from below, how its tail end bends aside
uniform vec4 uSwarm; // the small ones: how many, how far they have come, where they gather, where the buttons begin
uniform vec4 uShow; // how much of all this is here; 0 draws all of it, 1 all but the moth, 2 only the moth; how it is turned; side of the windows
const vec3 lamp=vec3(1.,.66,.3),corona=vec3(.82,.62,1.),milk=vec3(1.,.9,.98);
vec3 c=vec3(0.);
float shade=0.,soft=.004;
float sq(float x){return x*x;}
float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.55);}
vec3 air(vec2 p){
  return texture2D(uAir,(vec2(.5,297.5)+vec2(511.,-255.)*fract(p))/vec2(512.,298.)).rgb;
}
void put(vec3 colour,float a){
  a=clamp(a,0.,1.);
  c=mix(c,colour,a);
  shade=mix(shade,1.,a);
}
float angle(vec2 v){return dot(v,v)>0.?atan(v.y,v.x):0.;}
float arc(float x){return sqrt(max(0.,1.-x*x));}
// How far each wing reaches in every direction from the shoulder.
float fore(float a){
  float u=clamp((a+.34)/.8,0.,1.);
  float r=mix(.66,1.06,u*u*(1.5-.5*u));
  return r*arc(max(0.,a-.4)/.27)*arc(max(0.,-.3-a)/.2);
}
float fan(float a){return (.72+.018*cos(a*22.))*arc(max(0.,a+.35)/.62)*arc(max(0.,-1.-a)/.62);}
// A long tail that gets wider at its end, and trails behind. How far outside it a point is.
float tail(float a,float r,float side){
  float middle=-1.12+(uFlap.y+side*uFlap.w)*r*r-.14*r;
  return length(vec2((a-middle)*r,max(0.,r-.9)+max(0.,.5-r)))-.05-.034*smoothstep(.6,.95,r);
}
// The pupil is a dark moon, and light stands round it as it does round the one in the sky.
vec4 eye(vec2 q,float size,float open,float id){
  float a=angle(q),d=length(q)/size*(1.+.03*sin(a*2.+id*9.));
  if(d>2.)return vec4(0.);
  float ray=air(vec2(a*.48+id,.2+d*.05+uFrame.z*.004)).g*.6+air(vec2(a*1.27+id,.7)).r*.4;
  float moon=1.-smoothstep(.5,.535+soft/size,d),out1=max(0.,d-.52);
  // A hair of light on the edge, and a soft crown with rays round that.
  float edge=smoothstep(.48,.54,d)*exp(-out1*26.)*(.45+.8*ray),crown=smoothstep(.49,.54,d)*exp(-out1*(9.5-7.*ray));
  float bead=exp(-dot(q/size-vec2(-.3,.42),q/size-vec2(-.3,.42))*110.);
  float iris=smoothstep(.76,.86,d)*(1.-smoothstep(.95,1.02,d)),lid=smoothstep(.96,1.04,d)*(1.-smoothstep(1.08,1.22,d));
  vec3 colour=mix(vec3(.075,.03,.13),vec3(.36,.17,.13)*(.25+1.1*ray),iris*.85);
  colour=mix(colour,vec3(.03,.014,.055),max(moon,lid*.7));
  colour+=(mix(vec3(.24,.16,.32),vec3(.42,.25,.68),open)*crown*(.35+.4*open)*(.35+1.1*ray)+mix(vec3(.4,.32,.5),milk,open)*(edge*(.2+.35*smoothstep(-.6,1.,dot(q,vec2(-.55,.83))/size/.55))+bead*.5*open))*(1.-moon);
  return vec4(colour,1.-smoothstep(1.1,1.22,d));
}
// One wing, in its own frame: velvet, with bands that follow its rim and veins that run out from the shoulder.
void wing(vec2 q,float r,float a,float v,float d,float back,float tilt,float side){
  // A fringe of fine hair.
  d+=(air(vec2(a*6.,r*.3+back*.4)).r-.5)*.02;
  float body=1.-smoothstep(-soft-.004,soft+.004,d);
  if(body<=0.)return;
  v=clamp(v,0.,1.);
  // Scales lie in rows along the veins.
  float dust=air(vec2(a*1.1+back*.4,r*.5)).r*.6+air(vec2(a*3.7,r*1.1+back*.3)).g*.4;
  float grain=hash(floor(vec2(a*170.,r*110.)))*.6+hash(floor(vec2(a*90.+.5,r*230.)))*.4;
  float zig=v+.016*sin(a*31.+back*2.)+.012*sin(a*57.)+.05*(dust-.5);
  vec3 velvet=mix(vec3(.05,.03,.1),vec3(.2,.115,.29),smoothstep(.05,.7,zig+.3*(dust-.5)));
  velvet=mix(velvet,vec3(.25,.085,.14),.8*smoothstep(.29,.4,zig)*(1.-smoothstep(.42,.6,zig)));
  // Frost on the outer part, that fades into a dark rim.
  velvet=mix(velvet,vec3(.36,.29,.5),.75*smoothstep(.8,.835,zig)*(1.-smoothstep(.85,.96,zig)));
  velvet=mix(velvet,vec3(.13,.075,.19),smoothstep(.93,1.,v)*(.5+.5*dust));
  // Two pale lines with a dark one beside each.
  velvet=mix(velvet,vec3(.02,.01,.045),.75*exp(-sq((zig-.765)*34.))+.6*exp(-sq((zig-.29)*36.)));
  velvet=mix(velvet,vec3(.74,.56,.62),(.5+.4*dust)*exp(-sq((zig-.8)*78.))+.4*exp(-sq((zig-.262)*80.)));
  // Small moons along the rim.
  float cell=fract(a*4.6+.5*back)-.5;
  velvet=mix(velvet,vec3(.6,.29,.17),.6*exp(-sq(cell*4.6))*exp(-sq((v-.905-.2*cell*cell)*44.)));
  float vein=exp(-sq(cell*24.*max(r,.25)))+.6*exp(-sq((fract(a*4.6+.5*back+.5)-.5)*34.*max(r,.25)))*smoothstep(.4,.6,v);
  velvet*=(1.-.34*vein)*(.72+.56*grain);
  // The rim and the shoulder lie in shade; a slanting wing catches less light.
  velvet*=(.72+.36*smoothstep(0.,.07,-d))*(.28+.85*tilt)*(1.-.4*exp(-r*6.));
  velvet*=mix(.95,1.3,uFrame.w)*mix(.34,1.,uWing.x);
  // The far wing lies in shade. The city lights the side that is turned to it, the lamps of the rover its lower end.
  float to=clamp(.5+.5*q.x*side*uShow.w,0.,1.),edge=exp(d*13.);
  velvet=mix(vec3(dot(velvet,vec3(.3,.5,.2))),velvet,.9);
  velvet*=1.+vec3(.45,.4,.8)*smoothstep(-.1,.8,q.y);
  velvet*=mix(vec3(1.),mix(vec3(.42,.4,.62),vec3(1.45,1.12,.95),to),uFlap.z);
  velvet+=uFlap.z*edge*(.35+.65*dust)*(lamp*vec3(.5,.36,.3)*to*to+vec3(.1,.07,.24)*(1.-to))*.8;
  velvet+=velvet*lamp*uFlap.z*.9*(1.-smoothstep(-1.,-.1,q.y));
  // The great window shines through it, as through stained glass.
  vec3 glass=mix(vec3(.3,.07,.42),vec3(.95,.4,.1),smoothstep(.2,.75,zig))*(.1+1.15*dust);
  glass=mix(glass,vec3(1.,.8,.46),exp(-sq((zig-.8)*26.)))*(1.-.92*clamp(vein,0.,1.));
  // Against that light its own colours are dark.
  velvet*=1.-.5*uWing.y;
  velvet+=glass*uWing.y*(.45+.55*(1.-smoothstep(.1,1.15,r)))*smoothstep(-.005,.05,-d);
  put(velvet,body);
}
void moth(vec2 p){
  vec2 q=p-uMoth.xy;
  q/=uMoth.z;
  q=vec2(dot(q,vec2(uPose.y,-uPose.x)),dot(q,uPose.xy));
  if(abs(q.x)>1.7 || abs(q.y)>1.8)return;
  // The side that is turned away is further off, and smaller.
  q/=1.+uShow.z*q.x;
  float side=q.x<0.?uPose.z:uPose.w,flat1=q.x;
  float open=uWing.x,tilt=side;
  // Its tail end swings a little behind the turn.
  float half1=q.x<0.?-1.:1.;
  flat1-=uFlap.w*max(0.,-q.y)*.5;
  vec2 w=vec2(max(0.,abs(q.x)-.035)/max(.06,side),q.y-.1);
  w.y-=uFlap.x*w.x*(.6+.4*w.x);
  // Closed, the front wings lie over the others like a roof.
  float turn=1.2*(1.-open),tuck=.42*(1.-open);
  vec2 f=mat2(cos(turn),sin(turn),-sin(turn),cos(turn))*w;
  vec2 b=mat2(cos(tuck),sin(tuck),-sin(tuck),cos(tuck))*(w+vec2(0.,.05));
  float fr=length(f),fa=angle(f),br=length(b),ba=angle(b);
  float fR=fore(fa),bR=fan(ba);
  float fd=(fr-fR)/sqrt(1.+sq((fore(fa+.01)-fR)/.01/max(fr,.2))),bd=(br-bR)/sqrt(1.+sq((fan(ba+.01)-bR)/.01/max(br,.2)));
  // The tail grows out of the wing without a seam.
  float td=tail(ba,br,half1),both=clamp(.5+.5*(td-bd)/.13,0.,1.);
  bd=mix(td,bd,both)-.13*both*(1.-both);
  // Light that leaks round the edges of what covers the window.
  c+=lamp*uWing.y*.42*exp(-dot(q+vec2(0.,.15),q+vec2(0.,.15))*2.6);
  // Its bands follow the rim, and only the outer one runs on into the tail.
  float past=smoothstep(.7,1.02,br/max(bR,.05)),rim=max(1.+1.5*bd,.8+.06*past);
  wing(b,br,ba,mix(br/max(bR,.05),mix(br/max(bR,.05),rim,past),1.-smoothstep(.16,.42,abs(ba+1.21))),bd,1.,tilt,half1);
  float inside=1.-smoothstep(-soft,soft,bd);
  vec4 e=eye(b-vec2(.36,-.27),.158,uWing.z,.1);
  put(e.rgb*(.3+.75*tilt),e.a*inside);
  // The front wing throws a shade on the one behind it.
  put(vec3(.02,.01,.04),.5*inside*exp(-max(0.,fd)*11.)*smoothstep(-.62,-.28,fa));
  wing(f,fr,fa,fr/max(fR,.05),fd,0.,tilt,half1);
  e=eye(f-vec2(.6,.13),.085,uWing.z*.8,.6);
  put(e.rgb*(.3+.75*tilt),e.a*(1.-smoothstep(-soft,soft,fd)));
  // Body: a tail with rings, a chest and a head in fur. The hair lies outwards and down.
  float x=abs(flat1);
  vec2 lie=vec2(x*2.2+q.y*.35,q.y*.75-x*.9);
  float hair=air(lie*vec2(5.,2.2)).r*.5+air(lie*vec2(11.,4.)+.3).g*.5,fuzz=(hair-.5)*.05;
  float down=clamp((.02-q.y)/.56,0.,1.);
  float ab=max(x-.078*arc(down*.985)*(1.-.12*down)-.004,max(q.y-.04,-.545-q.y));
  float ring=smoothstep(.2,.8,.5+.5*sin(q.y*58.+x*x*150.+hair*1.6));
  float round1=arc(min(1.,x/.085)),lit=mix(.62,1.05,uFrame.w)*mix(.45,1.,uWing.x)*(1.-.55*uWing.y);
  put(mix(vec3(.1,.045,.15),vec3(.5,.31,.4),ring*.8)*(.12+.98*round1*round1)*(.7+.6*hair)*lit*(1.+lamp*uFlap.z*1.1*down),1.-smoothstep(-.008,.008,ab+fuzz*.5));
  float ch=length(vec2(x,q.y-.085)/vec2(.122+.03*smoothstep(.0,.2,q.y),.19));
  // Round, with the light of the city on one side.
  float turned=mix(1.,.62+.55*clamp(.5+flat1*uShow.w*5.,0.,1.),uFlap.z);
  float tuft=smoothstep(.28,.78,hair);
  // The lamps draw a thin line of light along the fur.
  vec3 thin=mix(corona*.12,vec3(.3,.15,.19),clamp(.5+flat1*uShow.w*7.,0.,1.))*uFlap.z;
  // A pale ruff round the neck, darker towards the back.
  vec3 ruff=mix(vec3(.13,.05,.12),vec3(.6,.4,.47),smoothstep(.02,.22,q.y-x*.5));
  put(turned*ruff*(.35+.95*tuft)*(.3+.8*arc(min(1.,ch*.97)))*lit+thin*smoothstep(.45,1.,ch)*tuft,1.-smoothstep(.9,1.02,ch+fuzz*6.));
  // A head with two dark eyes.
  vec2 head=vec2(x,q.y-.272);
  put(vec3(.28,.14,.19)*(.45+.95*tuft)*(1.3-9.*x)*lit*1.4+thin*smoothstep(.02,.05,length(head))*(.4+.6*tuft),1.-smoothstep(.044,.054,length(head)+fuzz*.4));
  put(vec3(.02,.012,.03),1.-smoothstep(.013,.019,length((head-vec2(.047,.006))*vec2(1.2,.85))));
  c+=milk*uWing.z*.9*exp(-dot(head-vec2(.049,.014),head-vec2(.049,.014))*15000.);
  // Antennae like feathers.
  vec2 s=vec2(x-.022,q.y-.305);
  float u=clamp(dot(s,vec2(.62,.78))/.33,0.,1.);
  float bend=dot(s,vec2(.78,-.62))-.055*sin(u*2.6),on=step(.001,u)*step(u,.999);
  float wide=.047*sin(3.14*pow(clamp(u,0.,1.),.8))*(.86+.28*hash(vec2(floor(u*24.),3.)));
  float comb=.5+.5*sin(u*150.+abs(bend)*190.);
  float fine=clamp(.012/soft,0.,1.);
  put(mix(vec3(.1,.05,.13),vec3(.36,.24,.33),uWing.x*(1.-.7*uWing.y))*mix(.6,1.,uFrame.w)*(1.+.5*lamp*uFlap.z),on*max(1.-smoothstep(.004,.007+soft,abs(bend)),(1.-smoothstep(wide*.8,wide+.001,abs(bend)))*mix(.45,comb,fine)*.8));
}
// The small ones: each has a place of its own in a stream that goes up, and flaps on its own.
void swarm(vec2 p){
  for(int k=0;k<2;k++){
    float deep=float(k),grid=.105-.035*deep;
    vec2 q=p;
    q.x-=(.05*sin(p.y*5.+uFrame.z*.5+deep*2.)+.02*sin(p.y*13.-uFrame.z*.8));
    q.y-=uSwarm.y*(.75-.2*deep);
    vec2 g=q/grid+deep*7.3,cell=floor(g);
    float id=hash(cell),id2=hash(cell+3.1);
    vec2 o=(fract(g)-.5)*grid-vec2(.26*(id2-.5),.26*(fract(id2*7.)-.5))*grid;
    // They come out of the windows, and gather where it is.
    vec2 at=p-o;
    float rise=1.-smoothstep(uSwarm.y*1.4-.38,uSwarm.y*1.4-.18,at.y);
    float near=exp(-sq((at.x-uSwarm.z)*(1.5+1.2*smoothstep(-.1,.4,at.y))));
    // They stay out of the way of the buttons.
    float here=smoothstep(0.,.08,.42*uSwarm.x*rise*near-id)*(1.-smoothstep(uSwarm.w-.05,uSwarm.w,at.y));
    if(here<=0.)continue;
    float t=uFrame.z*(1.1+id2)+id2*6.3,lean=.7*sin(t);
    o=vec2(o.x*cos(lean)-o.y*sin(lean),o.x*sin(lean)+o.y*cos(lean));
    float size=(.0125-.004*deep)*(.5+.9*id2);
    float beat=.35+.65*abs(sin(uFrame.z*(8.+3.*id2)+id2*20.));
    vec2 m=vec2(abs(o.x)/beat,o.y)/size;
    // Two pairs of wings, no larger than a few pixels.
    vec2 v=vec2(m.x*.82+m.y*.57,m.y*.82-m.x*.57);
    float front=max(length((v-vec2(.6,.0))*vec2(.8,1.7))-.56,-m.x),back=max(length((m-vec2(.3,-.38))*vec2(1.3,1.))-.42,-m.x);
    float d=min(front,back),px=1.4/uFrame.y/size;
    float body=1.-smoothstep(-px,px,d);
    put(mix(vec3(.75,.5,.42),milk,id2)*(.55+.45*beat)*(.5+.5*id2),body*.92*here);
    c+=here*lamp*.13*exp(-dot(m,m)*.33);
  }
}
void main(){
  float aspect=uFrame.x,px=1./uFrame.y;
  vec2 p=vec2((outTexCoord.x-.5)*aspect,outTexCoord.y-.5);
  vec3 paint=texture2D(uDome,vec2(outTexCoord.x,outTexCoord.y*uView.y+uView.w)).rgb;
  if(uShow.y<1.5){
  shade=uMood.x*(.42+.2*smoothstep(-.2,.5,p.y));
  c=vec3(.03,.016,.07)*shade;
  // Every lamp in the city is warmer than the sky.
  float warm=smoothstep(-.04,.2,paint.r*.55+paint.g*.6-paint.b*.8)*(1.-smoothstep(.16,.34,p.y));
  if(uMood.z+abs(uMood.w)>0.){
    float street=air(p*vec2(1.3,2.1)).r-.5;
    // It has the shape of two wings, swept back.
    float x=p.x-uMood.y+.1*street+.75*abs(p.y-.08)*sign(uMood.w+1e-6);
    float wave=exp(-sq(x*3.4))*(1.-smoothstep(.3,.62,abs(p.y-.08)));
    put(vec3(.045,.024,.085),wave*uMood.z*(.3+.58*warm));
    // One window after the other goes on again, brighter for a moment.
    float after=(1.-smoothstep(-.18,0.,x*sign(uMood.w+1e-6)))*exp(-sq((abs(x)-.3)*3.4));
    c+=(paint*.5+lamp*.2)*lamp*warm*after*abs(uMood.w);
  }
  // Something is in front of the great window.
  if(uHome.w>0.){
    vec2 o=(p-uHome.xy)/uHome.z;
    put(vec3(.045,.022,.085),uHome.w*exp(-dot(o,o)*1.5)*(.35+.6*warm));
  }
  if(uSwarm.x>0.)swarm(p);
  }
  float alpha=uMoth.w;
  if(alpha>0. && uShow.y!=1.){
    vec3 behind=c;
    float cover=shade;
    soft=.8*px/uMoth.z;
    // The light of the window falls on the wall round it.
    vec2 w=(p-uMoth.xy)/uMoth.z;
    c+=paint*lamp*uWing.y*1.2*exp(-dot(w,w)*.9);
    moth(p);
    // Haze lies between you and what is far away.
    vec3 haze=mix(vec3(.17,.1,.32),vec3(.36,.19,.48),uFrame.w);
    // Its edge gets as much haze as the moth covers there.
    float here=clamp((shade-cover)/max(1.-cover,.001),0.,1.);
    c=mix(c,behind*(1.-here)+haze*here,uWing.w);
    c=mix(behind,c,alpha);
    shade=mix(cover,shade,alpha);
    vec2 o=(p-uMoth.xy)/uMoth.z;
    c+=corona*uWing.z*alpha*.07*(1.-shade)*exp(-dot(o,o)*1.4);
  }
  // Premultiplied: shade is what it covers, and colour beyond that is light added to the world.
  gl_FragColor=vec4(c,clamp(shade,0.,1.))*uShow.x;
}`);
