import { shaderSource } from '../shaderSource.ts';

/** Seconds into the descent: it hangs beside you, looks, the stones rise and its crystals light up, it goes. */
export const arrives = 14,
  looks = 17,
  shares = 21,
  leaves = 31;

/** A turtle so old that its shell became an island. Every part is a solid body in space, so it can turn. */
export const islandTurtle = shaderSource(`
precision highp float;
varying vec2 outTexCoord;
uniform sampler2D uAir;
uniform sampler2D uDome;
uniform vec4 uView; // the part of the painting in view, as for the sky
uniform vec4 uFrame; // aspect, height in pixels, clock, daylight
uniform vec4 uMood; // darkness, how far the wave in the sky has come, how strong it is, lamps of the rover on its belly
uniform vec4 uBody; // middle, size, how much of it is here
uniform vec4 uGlow; // light in the crystals, how far its eyes are open, haze before it, how far it has come out of its shell
uniform vec4 uAhead; // its own axes on the screen: ahead; how far its head turns to you
uniform vec4 uUp; // up; how high it holds its head
uniform vec4 uSide; // towards you; how much of all this is here
uniform vec4 uFront; // front flippers: how high and how far back, near and far
uniform vec4 uHind; // the same for the hind flippers
uniform vec4 uLamp; // where the light in the sky is
const vec3 violet=vec3(.62,.36,1.),milk=vec3(.93,.86,1.),peach=vec3(1.,.72,.56);
vec3 c=vec3(0.),from,to,key;
float cover=0.,depth=99.,soft=.004;
float sq(float x){return x*x;}
float arc(float x){return sqrt(max(0.,1.-x*x));}
float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.55);}
vec3 air(vec2 p){
  return texture2D(uAir,(vec2(.5,297.5)+vec2(511.,-255.)*fract(p))/vec2(512.,298.)).rgb;
}
vec2 seen(vec3 p){return uAhead.xy*p.x+uUp.xy*p.y+uSide.xy*p.z;}
// What is nearer hides what is further off, with smooth edges.
void put(vec3 colour,float a,float t){
  float over=a*smoothstep(-.012,.012,depth-t);
  c=c*(1.-over)+colour*(over+(a-over)*(1.-cover));
  cover=1.-(1.-cover)*(1.-a);
  if(a>.5)depth=min(depth,t);
}
// A round body: how far off it is where the view meets it, and how much of the pixel it fills. Its skin faces n.
vec2 ball(vec3 o,vec3 d,vec3 r,out vec3 q,out vec3 n){
  float off=sqrt(max(dot(o,o)-sq(dot(o,d)),1e-6));
  o/=r;d/=r;
  float a=dot(d,d),b=dot(o,d),s=sqrt(max(dot(o,o)-b*b/a,1e-6)),px=min(.5,soft*s/off);
  float t=(-b-sqrt(max(0.,(1.-s*s)*a)))/a;
  q=o+d*t;
  n=normalize(q/r+vec3(0.,1e-5,0.));
  q*=r;
  return vec2(t,1.-smoothstep(1.-px,1.+px,s));
}
// Light from the sky behind it, from the clouds below, from its own crystals and from your lamps. n in its own axes.
vec3 shine(vec3 skin,vec3 v,float up,float shade){
  float sun=dot(v,key),rim=sq(1.-clamp(v.z,0.,1.));
  vec3 sky=mix(vec3(.2,.15,.36),vec3(.55,.46,.76),.5+.5*v.y)*mix(.58,.95,uFrame.w);
  sky+=peach*mix(.62,.95,uFrame.w)*smoothstep(-.1,1.,sun);
  sky+=vec3(1.,.8,.56)*uMood.w*smoothstep(-.1,.9,.3*v.z-v.y);
  sky+=violet*uGlow.x*.3*max(0.,up);
  return (skin*sky+mix(violet,milk,.35)*smoothstep(-.3,.8,sun)*rim*.29+peach*smoothstep(.1,.9,sun)*rim*.4*uFrame.w)*shade;
}
vec3 light(vec3 skin,vec3 n,float shade){
  return shine(skin,uAhead.xyz*n.x+uUp.xyz*n.y+uSide.xyz*n.z,n.y,shade);
}
// Six-sided plates: how far a point is from the nearest seam, and which plate it lies on.
vec3 plates(vec2 p){
  vec2 s=vec2(1.,1.732),a=mod(p,s)-s*.5,b=mod(p-s*.5,s)-s*.5;
  vec2 g=dot(a,a)<dot(b,b)?a:b,h=abs(g);
  return vec3(.5-max(dot(h,s*.5),h.x),p-g);
}
vec3 hide(vec2 q,float size){
  vec3 g=plates(q*size+.5*(air(q*.9+.2).rg-.5));
  float seam=smoothstep(.02,.02+.12,g.x),id=hash(floor(g.yz*8.+.5)),old=air(q*1.7+.4).r;
  vec3 skin=mix(vec3(.5,.46,.54),mix(vec3(.15,.14,.22),vec3(.31,.28,.38),id),seam*(.7+.3*old));
  return mix(skin,vec3(.3,.27,.36),min(1.,soft*50.))*(.75+.5*old);
}
void limb(vec3 middle,vec3 r,float shade){
  vec3 q,n;
  vec2 h=ball(from-middle,to,r,q,n);
  if(h.y>0.)put(light(hide(q.xy+q.z*.5,7.),n,shade),h.y,h.x);
}
// A flipper is one flat blade in a bend: broad at the elbow, narrow at its end.
float taper(float u){return sqrt(min(1.,u*2.2))*arc(u*u*u)*(1.-.5*u);}
void web(float u,float v,float a,vec3 o,vec3 back,vec3 face,float wide){
  vec3 n=normalize(face*(arc(v)+.12)+back*v*.75);
  vec3 skin=hide(vec2(u*1.35,v*wide*.8)+.3,8.5-3.*u);
  // Its front edge is thick, and pale from a long life. Behind it thins out.
  skin=mix(skin,vec3(.47,.42,.48),.55*(1.-smoothstep(-.95,-.6,v)));
  put(light(skin,n,.3+.7*smoothstep(.02,.3,u)),a,dot(o,to));
}
void blade(vec3 root,vec3 mid,vec3 tip,vec3 back,vec3 flat1,float wide,float thick){
  vec2 p=seen(from),A=seen(root),M=seen(mid),T=seen(tip),B=seen(back);
  vec2 low=min(min(A,M),T)-wide,high=max(max(A,M),T)+wide;
  if(any(lessThan(p,low)) || any(greaterThan(p,high)))return;
  vec3 face=dot(flat1,to)<0.?flat1:-flat1;
  thick=max(thick,2.*soft);
  // The core, that you see when the blade is on its edge.
  float best=9.,at=0.;
  vec2 a=A;
  for(int i=1;i<=6;i++){
    float u=float(i)/6.;
    vec2 b=mix(mix(A,M,u),mix(M,T,u),u),n=b-a,q=p-a;
    float s=clamp(dot(q,n)/max(dot(n,n),1e-6),0.,1.),w=u-(1.-s)/6.,d=length(q-n*s)-thick*(1.-.8*w);
    if(d<best){best=d;at=w;}
    a=b;
  }
  // Every point of the blade is a place on the bend and a way across it. Both follow from where it is seen.
  float reach=max(length(B),1e-3);
  vec2 N=vec2(-B.y,B.x)/reach;
  // The core lies behind the skin.
  if(best<soft){
    float across=clamp(dot(p-mix(mix(A,M,at),mix(M,T,at),at),N)/thick,-1.,1.);
    web(at,across,1.-smoothstep(-soft,soft,best),mix(mix(root,mid,at),mix(mid,tip,at),at)-face*.05+to*.05,back,face,wide);
  }
  if(reach<.02)return;
  float k=dot(p-A,N),d1=dot(M-A,N),d2=dot(A-2.*M+T,N),root2=d1*d1+d2*k;
  if(root2<0.)return;
  float q=-(d1+(d1<0.?-1.:1.)*sqrt(root2));
  for(int i=0;i<2;i++){
    float under=i==0?d2:q,u=(i==0?q:-k)/(abs(under)<1e-5?1e-5:under);
    if(u<0. || u>=1.)continue;
    float half1=wide*taper(u)*reach,v=dot(p-mix(mix(A,M,u),mix(M,T,u),u),B)/reach/max(half1,1e-4);
    float a1=1.-smoothstep(-soft,soft,(abs(v)-1.)*half1);
    if(a1>0.){v=clamp(v,-1.,1.);web(u,v,a1,mix(mix(root,mid,u),mix(mid,tip,u),u)+back*v*wide*taper(u),back,face,wide);}
  }
}
void flipper(float side,vec2 pose,vec3 root,float long1,float wide,float bow){
  // It turns its flat side a little to you, so that you never see only its edge. In its shell there is less of it.
  long1*=.45+.55*uGlow.w;
  float up=pose.x,sweep=pose.y,up2=up*1.3,sweep2=sweep+bow;
  vec3 a=vec3(-sin(sweep)*cos(up),sin(up),side*cos(sweep)*cos(up));
  vec3 b=vec3(-sin(sweep2)*cos(up2),sin(up2),side*cos(sweep2)*cos(up2));
  vec3 along=normalize(a+b),turn=vec3(0.,1.,0.)-to*.75,flat1=normalize(turn-along*dot(turn,along)),back=cross(along,flat1)*side;
  // Its shoulder comes out from under the shell.
  limb(root+vec3(0.,-.04,side*.03),vec3(.3,.14,.3)*wide,.6);
  // The trailing side is the one towards its tail.
  if(back.x>0.)back=-back;
  blade(root,root+a*long1*.5,root+a*long1*.5+b*long1*.68,back,flat1,wide*.5,.06);
}
// The shell: old plates that rock has grown over, with light in the seams.
void shell(){
  vec3 q,n,skin;
  vec2 h=ball(from,to,vec3(1.,.5,.8),q,n);
  if(h.y>0. && q.y>=0.){
    // Measured along its curve, so that nothing stretches down the sides.
    vec2 flat1=vec2(q.x,q.z*1.25);
    float away=length(flat1);
    vec2 on=flat1/max(away,1e-3)*asin(clamp(away,0.,1.));
    vec3 g=plates(on*vec2(1.75,1.5)+vec2(.5,.0)+.2*(air(on*.4+.5).rg-.5));
    vec2 to2=on*.62+.5;
    float rock=air(to2).r*.6+air(on*1.7).g*.4,fine=air(on*3.9+.3).r;
    // Light and shade of the rough rock.
    float bump=air(to2+vec2(.012,.02)).r-air(to2).r;
    n=normalize(n+vec3(-1.6*bump,.0,-2.2*bump));
    float seam=1.-smoothstep(0.,.06+.08*rock,g.x),id=hash(floor(g.yz*8.+.5));
    // Rings of growth in every plate.
    skin=mix(vec3(.13,.11,.17),vec3(.43,.37,.4),smoothstep(.25,.75,rock))*(.72+.35*id)*(.6+.75*fine)*(.85+.1*sin(g.x*44.+5.*rock));
    // Pale moss on top, and in the seams where rain runs.
    skin=mix(skin,vec3(.42,.43,.4)*(.45+fine),.75*smoothstep(.5,.8,n.y*.8+.9*(rock-.5)+.2*seam));
    vec3 lit=light(skin*(1.-.75*seam),n,.55+.45*smoothstep(-.02,.2,q.y));
    lit+=mix(violet,milk,.25*uGlow.x)*seam*(.1+.9*uGlow.x)*(.35+.65*rock)*smoothstep(-.02,.12,q.y);
    put(lit,h.y,h.x);
  }
  h=ball(from,to,vec3(1.,.27,.8),q,n);
  if(h.y>0. && q.y<0.){
    vec3 g=plates(vec2(q.x*1.9,q.z*1.6+.5));
    float seam=1.-smoothstep(0.,.07,g.x),old=air(q.xz*.8+.3).r;
    skin=mix(vec3(.36,.3,.38),vec3(.56,.49,.52),old)*(1.-.6*seam);
    put(light(skin,n,.8),h.y,h.x);
  }
  // The rim: plates that overlap, each with a worn end.
  h=ball(from,to,vec3(1.05,.075,.85),q,n);
  if(h.y>0. && h.x<depth+.02){
    float a=atan(q.z/.85,q.x/1.05+1e-6),block=fract(a*3.5);
    float rock=air(q.xz*1.3+q.y*2.+.2).r;
    skin=mix(vec3(.13,.1,.17),vec3(.44,.37,.41),rock)*(.35+.65*smoothstep(0.,.1,block));
    put(light(skin,n,.9),h.y,h.x);
  }
}
// A spire on its back or a tooth of rock below it, with flat sides.
void spire(vec3 foot,vec3 tip,float wide,float id,float glass){
  vec2 a=seen(foot),n=seen(tip)-a,p=seen(from)-a;
  float long1=max(length(n),1e-3),u=dot(p,n)/(long1*long1),v=(p.x*n.y-p.y*n.x)/long1;
  if(u<0. || u>1.02 || abs(v)>wide*1.6)return;
  // Rock breaks off in steps, each side in its own way.
  float rough=air(vec2(u*.5+id,.2+.4*step(0.,v)+id*.3)).r-.5;
  float r=wide*(1.-u)*(1.+.95*rough*(1.-glass))*(1.+.35*(1.-glass)*sq(1.-u)*(1.-u))+1e-4,x=v/r;
  float edge=1.-smoothstep(r-soft,r+soft,abs(v));
  // Its foot is sunk in what lies around it.
  edge*=smoothstep(-soft,soft,u*long1-.09*air(vec2(v*2.2+id,id)).r);
  if(edge<=0.)return;
  // Three of its six sides show. Each has its own light.
  float turn=id*2.1,side=floor(asin(clamp(x,-1.,1.))*1.05+turn)+.5-turn,s=clamp(side/1.05,-1.5,1.5);
  vec3 v3=normalize(vec3(sin(s),.25,cos(s)));
  float sun=dot(v3,key),grain=air(vec2(x*.2+id,u*.6)).r*.6+air(vec2(x*.5+id,u*1.7)).g*.4;
  float ridge=min(1.,.1*r/soft)*(1.-smoothstep(0.,.12,abs(fract(asin(clamp(x,-1.,1.))*1.05+turn+.5)-.5)));
  vec3 rock=mix(vec3(.08,.07,.14),vec3(.5,.42,.52),smoothstep(.2,.8,grain))*(.7+.5*air(vec2(v*.8+id,u*long1*3.+v)).r)*(mix(.5,.95,uFrame.w)*(.8+.2*sun))*(1.+peach*1.5*smoothstep(0.,1.,sun));
  float in1=(.18+.82*uGlow.x)*(.25+.75*u)*(.6+.8*grain);
  vec3 gem=mix(vec3(.2,.1,.38),vec3(.5,.3,.82),.5+.5*sin(side*2.4+id*5.))*mix(.6,1.,uFrame.w)+mix(violet,milk,.6*u*uGlow.x)*in1+milk*ridge*(.12+.3*uGlow.x);
  // Moss and dust climb up from its foot.
  rock=mix(rock,vec3(.3,.29,.31)*(.4+.9*grain)*mix(.6,1.,uFrame.w),.7*(1.-smoothstep(.02,.16,u*long1-.1*(grain-.5))));
  put(mix(rock,gem,glass)*(.45+.55*smoothstep(0.,.1,u*long1)),edge,dot(foot,to)-wide*.5);
}
// While it sleeps it lies in an island of broken rock. Every block is a cell with one flat side to you.
float solid(vec2 m){
  m=vec2(m.x-m.y*.472,m.y*1.5)/5.4;
  float a=max(0.,1.-sq(m.x/1.3)),steps=hash(vec2(floor(m.x*3.3+7.),3.));
  float top=.6*sqrt(a)+.13*sin(m.x*2.3+.9)+.24*(steps-.35)*a,low=.06+(1.4-.3*m.x)*a*a*a*(1.1-.6*steps);
  // It ends in a point.
  low=min(low,max(.42*sqrt(a),1.3-2.4*abs(m.x-.12)));
  return step(m.y,top)*step(-low,m.y)*step(.05,a);
}
void island(vec2 p){
  float gone=uGlow.w;
  if(gone>.99)return;
  // When it wakes the blocks come loose, sink and grow less.
  p.y+=.45*gone*gone*(1.-smoothstep(-.4,.3,p.y));
  if(abs(p.x)>1.5 || p.y>1.1 || p.y<-1.6)return;
  float way=uAhead.x<0.?-1.:1.;
  p.x*=way;
  vec2 q=p+.09*(air(p*.6+.3).rg-.5)+.03*air(p*2.3).rg;
  q=vec2(q.x*5.4+q.y*1.7,q.y*3.6);
  vec2 cell=floor(q),near1=vec2(9.),near2=vec2(9.),id1=cell;
  float d1=99.,d2=99.;
  for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
    vec2 g=cell+vec2(float(i),float(j)),o=g+.12+.76*vec2(hash(g),hash(g+37.))-q;
    float d=dot(o,o);
    if(d<d1){d2=d1;near2=near1;d1=d;near1=o;id1=g;}
    else if(d<d2){d2=d;near2=o;}
  }
  if(solid(q+near1)<.5)return;
  float edge=(d2-d1)/(2.*max(length(near2-near1),1e-3)),open=1.-solid(q+near2),id=hash(id1+11.),px=5.*soft;
  float loose=smoothstep(0.,.45,gone-.45*id);
  float a=max(1.-open-step(.001,loose),smoothstep(0.,px,edge-1.1*loose));
  if(a<=0.)return;
  // A few great slabs run together to the lowest point, one side in the light and one in the dark.
  float across=(p.x-.2)/(1.75+clamp(p.y,-1.2,.6))*4.6,slab=across+.5*sin(across*1.7+1.)+.6*(air(p*.6+.7).r-.5),side=mod(floor(slab),2.)-.5,fold=.5-abs(fract(slab)-.5);
  float crest=smoothstep(-.03,.05,p.y-.36*sqrt(max(0.,1.-sq(p.x/1.3)))-.13*sin(p.x*2.3+.9)-.5*(air(p*vec2(1.5,.4)+.4).r-.5));
  vec3 n=normalize(vec3(1.2*(hash(id1+5.)-.5)+1.1*side*(1.-crest),hash(id1+19.)-.65+.7*p.y+1.5*crest,.7));
  n.x*=way;
  float rock=air(p*.9+.1).r*.55+air(p*2.6+.7).g*.45,fine=air(p*5.3).r;
  vec3 skin=mix(vec3(.07,.05,.13),vec3(.4,.31,.44),smoothstep(.2,.85,rock))*(.6+.75*fine)*(.55+.45*max(crest,smoothstep(0.,.15,fold)))*(.8+.4*id);
  skin=mix(skin,vec3(.42,.43,.4)*(.5+fine),.65*crest);
  // Each block has a dark broken side below. Light from within shows in a few deep cracks, until they part.
  float crack=1.-smoothstep(0.,.16+px,edge);
  vec2 out1=normalize(near2-near1+1e-4);
  vec3 lit=shine(skin,n,n.y,(1.-crack*max(.12*(1.-open),smoothstep(0.,.2,gone)*(.5-.4*out1.y)))*(.5+.6*smoothstep(-.9,.4,p.y)));
  lit+=mix(peach*.4,vec3(1.,.6,.3),uFrame.w)*open*(1.-smoothstep(0.,.25,edge))*smoothstep(-.1,.8,out1.x*way*key.x+out1.y*key.y)*(.6+1.5*rock);
  lit+=violet*crack*crack*smoothstep(.02,.2,gone)*(1.-loose)*smoothstep(.5,.7,air(p*.8).g);
  put(lit,a,-3.);
}
void head(){
  float turn=uAhead.w,up=uUp.w,out1=uGlow.w;
  vec3 ahead=vec3(cos(turn)*cos(up),sin(up),sin(turn)*cos(up)),side=vec3(-sin(turn),0.,cos(turn)),top=cross(side,ahead);
  vec3 skull=vec3(mix(.72,1.3,out1),mix(-.04,.05,out1)+.25*up,.12*turn);
  // A wrinkled neck.
  vec3 q,n,o=from-vec3(mix(.6,.98,out1),.6*skull.y-.02,.06*turn);
  vec2 h=ball(o,to,vec3(.42,.175,.2),q,n);
  if(h.y>0.){
    float fold=.5+.5*sin(q.x*46.+6.*air(q.xy*1.4+.3).r);
    put(light(hide(q.xy+q.z*.4,7.)*(.6+.4*fold),n,.22+.78*smoothstep(-.02,.3,q.x)),h.y,h.x);
  }
  o=from-skull;
  o=vec3(dot(o,ahead),dot(o,top),dot(o,side));
  vec3 d=vec3(dot(to,ahead),dot(to,top),dot(to,side));
  // Snout and beak.
  h=ball(o-vec3(.13,-.034,0.),d,vec3(.18,.112,.112),q,n);
  if(h.y>0.){
    float mouth=q.y+.035-.5*sq(q.x-.02);
    vec3 skin=mix(hide(q.xy+q.z*.5,8.),vec3(.46,.4,.44)*(.7+.5*air(q.xy*2.+.1).r),.1+.7*smoothstep(.02,.15,q.x));
    skin*=1.-.75*(1.-smoothstep(.004,.012+soft,abs(mouth)))*smoothstep(-.12,-.04,q.x);
    skin*=1.-.7*(1.-smoothstep(.008,.014,length(vec2(q.x-.14,q.y-.03))));
    put(light(skin,ahead*n.x+top*n.y+side*n.z,1.),h.y,h.x);
  }
  h=ball(o,d,vec3(.2,.155,.15),q,n);
  if(h.y>0.){
    vec3 skin=hide(q.xy+q.z*vec2(.2,.6),7.5);
    vec3 lit=light(skin,ahead*n.x+top*n.y+side*n.z,1.);
    // An eye with heavy lids and folds round it.
    vec2 e=(q.xy-vec2(.085,.018))*vec2(1.,1.12);
    float r=length(e),open=.024*uGlow.y;
    lit*=1.-.35*(1.-smoothstep(.04,.07,r));
    float lid=smoothstep(-.003,.003,min(e.y+.9*open+.002,open*.62-e.y+.3*e.x)),globe=(1.-smoothstep(.029,.033,r))*lid*smoothstep(.05,.12,uGlow.y);
    vec3 iris=mix(vec3(.2,.08,.22),vec3(.86,.55,.3),1.-smoothstep(.006,.028,r))*(.65+.5*uGlow.x);
    iris=mix(iris,vec3(.03,.01,.05),1.-smoothstep(.011,.014,length(e*vec2(.8,1.))));
    iris+=milk*exp(-dot(e-vec2(.008,.011),e-vec2(.008,.011))*42000.);
    lit=mix(lit,iris,globe);
    // Closed, one dark line.
    lit*=1.-.7*(1.-smoothstep(.05,.2,uGlow.y))*(1.-smoothstep(.002,.007,abs(e.y+.006-6.*sq(e.x))))*(1.-smoothstep(.028,.036,abs(e.x)));
    put(lit,h.y,h.x);
  }
}
void turtle(vec2 p){
  if(abs(p.x)>2.3 || abs(p.y)>1.9)return;
  from=vec3(dot(p,uAhead.xy),dot(p,uUp.xy),dot(p,uSide.xy));
  to=-vec3(uAhead.z,uUp.z,uSide.z);
  vec2 away=uLamp.xy-uBody.xy;
  key=normalize(vec3(away,.18*length(away)+.05));
  shell();
  head();
  flipper(1.,uFront.xy,vec3(.56,-.06,.55),1.2,.62,.6);
  flipper(-1.,uFront.zw,vec3(.56,-.06,-.55),1.2,.62,.6);
  flipper(1.,uHind.xy,vec3(-.7,-.06,.42),.6,.46,.25);
  flipper(-1.,uHind.zw,vec3(-.7,-.06,-.42),.6,.46,.25);
  // Its tail.
  limb(vec3(mix(-.75,-1.12,uGlow.w),-.03,0.),vec3(.2,.06,.07),.8);
  island(p);
  // Only one of the two can be near a pixel, except round the rim.
  if(p.y>-.15){
    // The spires grow where the shell is highest, with rubble at their feet. The teeth hang below the rim.
    for(int i=0;i<18;i++){
      float f=float(i),id=hash(vec2(f,4.)),r=.092*sqrt(f)+.03,tall=i<9?mix(.62,.2,r*3.)*(.75+.5*id):.12+.12*id;
      vec2 g=vec2(cos(f*2.4)*r*1.5-.05,sin(f*2.4)*r);
      vec3 foot=vec3(g.x,.5*sqrt(max(0.,1.-sq(g.x)-sq(g.y/.8)))-.06,g.y);
      spire(foot,foot+vec3(g.x*.25,tall,g.y*.25),i<9?.1-.1*r:.09+.07*id,id,i<9?smoothstep(.2,.5,fract(id*7.)):0.);
    }
  }
  if(p.y<.4){
    // Rock and roots hang under it and from the near side of its rim. They come out of the island with it.
    float bare=smoothstep(.3,.8,uGlow.w);
    for(int i=0;i<12;i++){
      float f=float(i),id=hash(vec2(f,9.)),a=.75+(f-7.)*.5+.4*id,x=-.72+f*.23;
      vec3 g=i<7?vec3(x,-.14,mix(-.35,.45,fract(id*5.))):vec3(cos(a)*.98,-.03,sin(a)*.78);
      spire(g,g-vec3(-.03,i<7?.18+.5*id*(1.-abs(x)):.1+.2*id,0.)*bare,(i<7?.12+.09*id:.03+.035*id)*bare,id,0.);
    }
  }
}
void main(){
  float aspect=uFrame.x,px=1./uFrame.y;
  vec2 p=vec2((outTexCoord.x-.5)*aspect,outTexCoord.y-.5);
  vec3 paint=texture2D(uDome,vec2(outTexCoord.x,outTexCoord.y*uView.y+uView.w)).rgb;
  float shade=uMood.x*(.3+.22*smoothstep(-.3,.5,p.y));
  vec3 sum=vec3(.03,.014,.07)*shade;
  // A wave goes out from the light in the sky, and all that it passes shines for a moment.
  if(uMood.z>0.){
    vec2 o=(p-uLamp.xy)*vec2(.8,1.5);
    float r=length(o)-uMood.y,wave=exp(-sq(r*(r>0.?26.:7.)));
    sum+=(paint*vec3(.75,.6,1.)+violet*.09)*wave*uMood.z;
  }
  if(uBody.w>0.){
    soft=.75*px/uBody.z;
    turtle((p-uBody.xy)/uBody.z);
    // Haze lies between you and what is far away. It has one colour, or the painting would show through the animal.
    c=mix(c,mix(vec3(.25,.16,.42),vec3(.62,.42,.8),uFrame.w)*cover,uGlow.z);
    float here=cover*uBody.w;
    sum=sum*(1.-here)+c*uBody.w;
    shade=1.-(1.-shade)*(1.-here);
    vec2 o=(p-uBody.xy)/uBody.z-uUp.xy*.6;
    sum+=violet*uGlow.x*uBody.w*(1.-here)*.22*exp(-dot(o,o)*1.6);
  }
  // Premultiplied: shade is what it covers, and colour beyond that is light added to the world.
  gl_FragColor=vec4(sum,clamp(shade,0.,1.))*uSide.w;
}`);
