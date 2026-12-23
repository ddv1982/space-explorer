import { shaderSource } from '../shaderSource.ts';

/** Seconds into the descent: it glides beside you, looks, lets its leaves fall over the road, and goes. */
export const glides = 12,
  looks = 15,
  shares = 19,
  leaves = 28;

/** A bird with autumn for a tail. Its bones come from `livingGarden.ts`, seen in perspective. */
export const leafBird = shaderSource(`
precision highp float;
varying vec2 outTexCoord;
uniform sampler2D uAir;
uniform sampler2D uDome;
uniform vec4 uView; // the part of the painting in view, as for the sky
uniform vec4 uFrame; // aspect, height in pixels, clock, daylight
uniform vec4 uMood; // darkness, where the wind is or the leaves come down, how bright the wind is, how many leaves fall
uniform vec4 uBody; // middle, size, how much of it is here
uniform vec4 uGlow; // light in the tail, light in the eye, haze before it, how far it is a tree
uniform vec4 uSun; // where the sun is, which way the animal looks, how much of all this is here
uniform vec4 uTrunk; // shoulder, hip
uniform vec4 uNeck; // bend of the neck, head
uniform vec4 uFace; // the way its head points, shorter when it turns to you; how far its crest is up, how far it sits
uniform vec4 uTail; // which way the tail points, half its angle, how much it bends, its length
uniform vec4 uNearA; // elbow and wrist of the near wing
uniform vec4 uNearB; // the ends of the feathers at the flank and at the wrist
uniform vec4 uNearC; // the end of the longest feather, and of the feather beside it
uniform vec4 uFarA;
uniform vec4 uFarB;
uniform vec4 uFarC;
const vec3 gold=vec3(1.,.72,.24),milk=vec3(1.,.94,.8),teal=vec3(.06,.42,.5);
vec3 c=vec3(0.);
float shade=0.,soft=.003;
float sq(float x){return x*x;}
float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.55);}
float cross2(vec2 a,vec2 b){return a.x*b.y-a.y*b.x;}
vec3 air(vec2 p){
  return texture2D(uAir,(vec2(.5,297.5)+vec2(511.,-255.)*fract(p))/vec2(512.,298.)).rgb;
}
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
vec2 toSun(){return normalize(uSun.xy-uBody.xy+vec2(1e-4,.25));}
// Small feathers, with the sun on one side.
void plumage(vec3 d,vec2 q,vec3 dark,vec3 bright,float far){
  if(d.x>=soft)return;
  float up=dot(d.yz,toSun()),edge=smoothstep(.35,1.,length(d.yz));
  vec2 g=q*vec2(40.,52.)+1.5*(air(q+.1).rg-.5);
  g.x+=.5*mod(floor(g.y),2.);
  float row=.7+.3*(1.-smoothstep(.1,.55,length(fract(g)-vec2(.5,.35))));
  row=mix(row,.9,smoothstep(.004,.012,soft));
  vec3 skin=mix(dark,bright,clamp(.35+.5*up,0.,1.))*row*mix(.62,1.05,uFrame.w);
  skin+=gold*edge*smoothstep(0.,.9,up)*(.3+.35*uFrame.w);
  skin+=vec3(.05,.12,.16)*edge*smoothstep(0.,.8,-up);
  put(skin*(1.-.4*far),1.-smoothstep(-soft,soft,d.x));
}
// One leaf of its tail. l goes along it and v across, both from -1 or 0 to 1.
vec3 leaf(float l,float v,float id,float deep,float eye){
  vec3 hue=mix(mix(vec3(.72,.16,.05),vec3(.95,.42,.07),smoothstep(0.,.5,id)),vec3(1.,.72,.16),smoothstep(.4,.9,id));
  float vein=(1.-smoothstep(.04,.12+soft*8.,abs(v)))*.5+.22*(1.-smoothstep(.1,.3,abs(fract((l-.35*abs(v))*7.)-.5)))*(1.-smoothstep(.004,.012,soft));
  float round1=.62+.38*sqrt(max(0.,1.-v*v)),side=.5+.5*v;
  hue*=(.55+.5*round1)*mix(.75,1.1,side)*mix(vec3(.36,.46,.55),vec3(1.05),uFrame.w)*deep;
  hue+=gold*vein*(.1+.35*uFrame.w)*deep;
  // In every leaf sleeps an eye. It opens.
  float e=length(vec2((l-.55)*2.1,v*.95))/max(eye,.01),blur=soft*6.;
  hue=mix(hue,gold*mix(.7,1.2,uFrame.w)*deep,1.-smoothstep(.36,.46+blur,e));
  hue=mix(hue,mix(teal,vec3(.2,.85,.85),.5)*(.7+.5*side)*deep,1.-smoothstep(.24,.31+blur,e));
  return mix(hue,vec3(.03,.06,.2),1.-smoothstep(.1,.15+blur,e));
}
// The tail: four rows of long feathers from one root, each with a leaf at its end.
void train(vec2 p){
  vec2 d=p-uTrunk.zw,ax=vec2(cos(uTail.x),sin(uTail.x));
  float r=length(d),L=uTail.w,S=uTail.y;
  if(r>L*1.1 || r<.01)return;
  float way=uSun.z,open=smoothstep(.2,1.,S),wave=.07*(1.-open)*sin(r*4.-uFrame.z*1.6);
  float th=atan(cross2(ax,d),dot(ax,d)+1e-5)*way-uTail.z*r-wave;
  if(abs(th)>S+.3/max(r,.1))return;
  // From the front to the back, until nothing shows through.
  vec4 all=vec4(0.);
  // Short feathers cover its root, row over row.
  float R=L*mix(.3,.24,open),tall=r/R*9.,wide0=S*r+.075*(1.-r/R);
  if(r<R*1.15){
    float line=th*r/max(wide0,.01)*(3.5+5.*open)+.5*mod(floor(tall),2.),id0=hash(vec2(floor(line),floor(tall)));
    float x0=fract(line)-.5,y0=fract(tall)+1.4*x0*x0,fall0=smoothstep(.45,1.05,y0);
    vec3 down=mix(vec3(.74,.36,.1),vec3(.98,.64,.22),.6*id0+.4*r/R)*(1.-.4*fall0)*(.75+.25*smoothstep(0.,.12,abs(x0)));
    // Its edge is made of loose tips.
    all=vec4(down*mix(vec3(.4,.48,.55),vec3(1.05),uFrame.w),1.)*(1.-smoothstep(-soft,soft,abs(th)*r-wide0))*(1.-smoothstep(-soft,soft,r-R*(1.1-1.3*x0*x0-.25*hash(vec2(floor(line),7.)))));
  }
  for(int k=0;k<4;k++){
    float row=3.-float(k),n=14.-2.*row;
    float x=(th/S+1.)*.5*n;
    for(int j=0;j<2;j++){
      float odd=1.-float(j),i=2.*floor((x-odd)*.5+.5)+odd;
      if(i<0. || i>n)continue;
      float id=hash(vec2(i,row+3.)),out1=i/n*2.-1.;
      float len=L*(1.-.19*row)*(1.-(.12+.4*(1.-open))*hash(vec2(i,row)))*(1.-.16*open*out1*out1),u=r/len;
      if(u>1.)continue;
      float l=clamp((u-.5)*2.,0.,1.),wide=L*mix(.012,.135,2.6*pow(l,.6)*(1.-l))*(1.-.3*(1.-open))*(1.+.1*fract(l*9.));
      float at=(x-i)*2.*S/n*r;
      float a=(1.-smoothstep(-soft,soft,abs(at)-wide));
      if(a<=0.)continue;
      float deep=(.5+.5*smoothstep(.1,1.,r/L))*(.86+.14*row/3.);
      vec3 skin=l>0.?leaf(l,at/wide,id,deep,uGlow.x):vec3(.35,.2,.08)*deep;
      all+=vec4(skin,1.)*a*(1.-all.a);
      if(all.a>.99)break;
    }
    if(all.a>.99)break;
  }
  c=c*(1.-all.a)+all.rgb;
  shade=mix(shade,1.,all.a);
}
// Feathers side by side between two edges: from a to a2, and from b to b2.
void vanes(vec2 p,vec2 a,vec2 b,vec2 a2,vec2 b2,float n,vec3 near1,vec3 end1,float far){
  vec2 low=min(min(a,b),min(a2,b2))-.05,high=max(max(a,b),max(a2,b2))+.05;
  if(any(lessThan(p,low)) || any(greaterThan(p,high)))return;
  vec2 e=b-a,f=a2-a,g=a-b+b2-a2,h=p-a;
  float k2=cross2(g,f),k1=cross2(e,f)+cross2(h,g),k0=cross2(h,e),root=k1*k1-4.*k0*k2;
  if(root<0.)return;
  root=sqrt(root);
  float q=-.5*(k1+(k1<0.?-1.:1.)*root);
  for(int s=0;s<2;s++){
    float under=s==0?q:k2;
    if(abs(under)<1e-6)continue;
    float v=(s==0?k0:q)/under;
    vec2 span=e+g*v,rest=h-f*v;
    float u=dot(rest,span)/max(dot(span,span),1e-6),wide=length(span)/n,len=length(mix(f,b2-b,clamp(u,0.,1.)));
    if(v<0. || v>1.04 || u<-.1 || u>1.1)continue;
    float x=u*n-.5;
    for(int j=0;j<2;j++){
      float i=2.*floor((x-float(j))*.5+.5)+float(j);
      if(i<0. || i>n-.5)continue;
      float w=x-i,id=hash(vec2(i,n)),slim=n>8.5?.72-.34*smoothstep(.45,1.,v):.72;
      float a1=(1.-smoothstep(-soft,soft,(abs(w)-slim)*wide))*(1.-smoothstep(-soft,soft,(v-1.+.09*id+.3*w*w)*len));
      if(a1<=0.)continue;
      float bar=smoothstep(.55,.8,abs(fract(v*5.+.35*abs(w)+.3*id)*2.-1.)),line=1.-smoothstep(.03,.08+soft/max(wide,.004)*.7,abs(w+.12));
      vec3 skin=mix(near1,end1,smoothstep(.45,.95,v+.1*(id-.5)))*(.66+.34*smoothstep(-.7,.5,w))*(.8+.3*id)*(1.-.32*bar*smoothstep(.2,.5,v))*mix(.62,1.05,uFrame.w);
      // The sun shines through it.
      skin+=near1*gold*.25*(.4+.6*v)*uFrame.w;
      skin=mix(skin,skin*1.35+.06,line*.6);
      put(skin*(1.-.35*far),a1);
    }
  }
}
void wing(vec2 p,vec4 arm,vec4 ends,vec4 tips,float far){
  if(uFace.w>.5){
    // Folded, it lies along its flank.
    if(far>.5)return;
    vec2 a=mix(uTrunk.xy,uTrunk.zw,.15),b=uTrunk.zw+(uTrunk.zw-uTrunk.xy)*.55;
    plumage(limb(p,a,b+vec2(0.,-.02),.03,.008),p,vec3(.03,.14,.2),vec3(.1,.42,.5),0.);
    plumage(limb(p,a,mix(a,b,.72),.075,.018),p,vec3(.5,.22,.07),vec3(1.,.74,.36),0.);
    return;
  }
  vec2 s=uTrunk.xy,e=arm.xy,w=arm.zw,back=mix(uTrunk.xy,uTrunk.zw,.7);
  vec3 cream=vec3(.93,.72,.42),blue=vec3(.05,.3,.42),rust=vec3(.86,.4,.1);
  vec2 hand=w+(w-e)*.12;
  vanes(p,w,hand,ends.zw,tips.xy,9.,cream,blue,far);
  vanes(p,e,w,ends.xy,ends.zw,8.,cream,blue,far);
  vanes(p,back,e,mix(back,ends.xy,.75),ends.xy,5.,cream,blue,far);
  // Two rows of short feathers lie over them.
  vanes(p,w,hand,mix(w,ends.zw,.5),mix(hand,tips.xy,.45),7.,rust,cream,far);
  vanes(p,e,w,mix(e,ends.xy,.5),mix(w,ends.zw,.5),9.,rust,cream,far);
  vanes(p,back,e,mix(back,ends.xy,.4),mix(e,ends.xy,.5),5.,rust,cream,far);
  vec3 d=limb(p,mix(s,uTrunk.zw,.15),e,.06,.035);
  d=join(d,limb(p,e,w,.034,.022),.03);
  d=join(d,limb(p,w,hand+(hand-w)*.6,.022,.008),.02);
  plumage(d,p,vec3(.42,.16,.05),vec3(.95,.55,.16),far);
}
void leg(vec2 p,float far){
  if(length(p-uTrunk.zw)>.6)return;
  float sit=uFace.w,way=uSun.z;
  vec2 hip=uTrunk.zw+vec2(way*(.02+.05*far),-.04),knee=mix(hip+vec2(-way*.12,-.03),hip+vec2(-way*.02,-.09),sit),foot=mix(hip+vec2(-way*.3,-.05),vec2(hip.x+way*.03,0.),sit);
  vec3 d=join(limb(p,hip,knee,.06,.02),limb(p,knee,foot,.013,.01),.02);
  for(int i=0;i<3;i++)d=join(d,limb(p,foot,foot+mix(vec2(-way*.06,.012*(float(i)-1.)),vec2(way*(float(i)*.05-.04),-.004),sit),.009,.003),.008);
  plumage(d,p,vec3(.16,.1,.06),vec3(.5,.34,.16),far);
}
void head(vec2 p){
  if(length(p-uNeck.zw)>.34)return;
  // In its own frame it looks to the right.
  float far=length(uFace.xy);
  vec2 d=uFace.xy/max(far,.05),q=p-uNeck.zw;
  q=vec2(dot(q,d),dot(q,vec2(-d.y,d.x))*uSun.z);
  q.x/=mix(.5,1.,clamp(far,0.,1.));
  // A crown of five stalks, each with a leaf.
  for(int i=0;i<5;i++){
    float f=float(i),a=mix(2.85,2.35-.27*f,uFace.z)+.05*f,reach=.17+.02*f;
    vec2 to=vec2(cos(a),sin(a)),root=vec2(-.02,.035),n=q-root;
    float u=dot(n,to)/reach,v=cross2(to,n),l=clamp((u-.55)/.45,0.,1.),wide=mix(.0055,.021,sin(3.1416*l));
    if(u>0. && u<1.)put(mix(vec3(.5,.3,.1),leaf(l,clamp(v/wide,-1.,1.),.35+.13*f,1.,uGlow.x),step(.001,l)),1.-smoothstep(-soft,soft,abs(v)-max(wide,soft*.6)));
  }
  vec3 s=limb(q,vec2(-.012,.004),vec2(.03,.002),.05,.036);
  plumage(s,q,vec3(.02,.16,.22),vec3(.1,.55,.62),0.);
  // A pale face, and a short bent beak.
  put(mix(vec3(.75,.62,.42),milk,.5+.5*uFrame.w)*mix(.65,1.,uFrame.w),(1.-smoothstep(.7,1.,length((q-vec2(.026,-.002))/vec2(.034,.028))))*step(s.x,0.));
  vec3 beak=limb(q,vec2(.05,.002),vec2(.098,-.014),.018,.003);
  put(mix(vec3(.2,.13,.08),vec3(.85,.6,.25),.5+.5*beak.z)*mix(.65,1.,uFrame.w),1.-smoothstep(-soft,soft,beak.x));
  put(vec3(.1,.05,.03),.7*(1.-smoothstep(.001,.003+soft*.5,abs(q.y+.006+.12*(q.x-.05))))*smoothstep(.045,.055,q.x)*step(beak.x,0.));
  vec2 e=q-vec2(.026,.008);
  float r=length(e),lid=smoothstep(-.001,.002,.013*uGlow.y*1.4-.004-e.y);
  put(vec3(.03,.04,.07),1.-smoothstep(.011,.0135,r));
  put(mix(vec3(.8,.42,.08),gold,.5),(1.-smoothstep(.0085,.0105,r))*lid);
  put(vec3(.01,.01,.03),(1.-smoothstep(.0045,.006,r))*lid);
  put(vec3(.1,.4,.46)*mix(.6,1.,uFrame.w),(1.-smoothstep(.011,.0135,r))*(1.-lid));
  c+=milk*.9*lid*exp(-dot(e-vec2(.003,.004),e-vec2(.003,.004))*260000.);
}
void bird(vec2 p){
  if(abs(p.x)>2.3 || abs(p.y)>1.6)return;
  vec2 s=uTrunk.xy,h=uTrunk.zw;
  wing(p,uFarA,uFarB,uFarC,1.);
  if(uGlow.w<.98)train(p);
  if(uGlow.w<.5)leg(p,1.);
  float there=1.-smoothstep(.35,.75,uGlow.w);
  if(there<=0.)return;
  vec3 before=c;
  float cover=shade;
  vec3 d=limb(p,s,h,.105,.085);
  vec2 n=normalize(s-h+vec2(1e-5,0.));
  d=join(d,limb(p,s-n*.03+vec2(0.,-.03),h,.1,.06),.05);
  plumage(d,p,vec3(.4,.15,.05),vec3(.98,.6,.2),0.);
  vec3 neck=vec3(9.,0.,0.);
  vec2 a=s-n*.02;
  for(int i=1;i<=6;i++){
    float u=float(i)/6.,v=u-1./6.;
    vec2 b=(1.-u)*(1.-u)*(s-n*.02)+2.*(1.-u)*u*uNeck.xy+u*u*uNeck.zw;
    neck=join(neck,limb(p,a,b,mix(.1,.034,sqrt(v)),mix(.1,.034,sqrt(u))),.03);
    a=b;
  }
  plumage(neck,p,vec3(.02,.13,.2),vec3(.08,.5,.58),0.);
  head(p);
  leg(p,0.);
  wing(p,uNearA,uNearB,uNearC,0.);
  c=mix(before,c,there);
  shade=mix(cover,shade,there);
}
// As long as it sleeps it is a tree among the others. It wakes leaf by leaf.
void tree(vec2 p){
  if(abs(p.x)>1.3 || p.y>1.5 || p.y<-.1)return;
  float grain=air(vec2(p.x*3.,p.y*.7)).r,x=p.x+.035*sin(p.y*9.+.6),still=smoothstep(.3,.7,uGlow.w);
  vec3 d=limb(vec2(x,p.y),vec2(0.,-.02),vec2(.02,.42),.075,.045);
  d=join(d,limb(p,vec2(-.02,-.03),vec2(0.,.12),.13,.04),.06);
  d=join(d,limb(p,vec2(0.,.36),vec2(-.42,.72),.036,.014),.05);
  d=join(d,limb(p,vec2(.02,.4),vec2(.46,.66),.034,.014),.05);
  d=join(d,limb(p,vec2(0.,.4),vec2(.06,.95),.036,.014),.05);
  put(mix(vec3(.1,.06,.05),vec3(.5,.34,.21),clamp(grain*.8+.4*dot(d.yz,toSun())-.1,0.,1.))*mix(.6,1.,uFrame.w),(1.-smoothstep(-soft,soft,d.x))*still*smoothstep(-.09,-.04,p.y));
  // Clouds of leaves, the lower ones behind.
  vec2 to=p/1.16-uNeck.zw;
  p.x-=.16*(p.y-.7);
  vec2 rag=air(p*.55+.3).rg-.5,g=mat2(.8,.6,-.6,.8)*p*34.+2.*(air(p*.9).rg-.5);
  g.y+=.5*mod(floor(g.x),2.);
  float kind=hash(floor(g)),dab=length((fract(g)-.5)*vec2(1.,1.5)+.3*(kind-.5));
  // Which leaves have gone already.
  float left1=1.-smoothstep(-.02,.02,dab-1.1*smoothstep(0.,.3,uGlow.w*1.3-kind-(1.-uGlow.w)*exp(-dot(to,to)*9.)));
  float fleck=mix((kind-.5)*(1.-smoothstep(.3,.55,dab))*1.5,0.,smoothstep(.006,.02,soft));
  for(int i=0;i<13;i++){
    float f=float(i),id=hash(vec2(f,9.)),row=i<5?0.:i<9?1.:i<12?2.:3.,at0=f-(row<.5?0.:row<1.5?5.:row<2.5?9.:12.);
    float r=.33-.02*row+.08*id;
    vec2 at=vec2((at0-.5*(5.-row-1.)+step(2.5,row)*.5)*(.33-.03*row)+.1*(id-.5),.62+.18*row+.08*hash(vec2(f,2.)));
    vec2 q=(p-at)/vec2(r*(.8+.5*fract(id*7.)),r*.58)+.8*rag;
    float l=length(q);
    if(l>1.1)continue;
    float up=dot(q,toSun())*.6+q.y*.4,clump=air(p*1.3+f*.37).g-.5;
    vec3 skin=mix(vec3(.5,.17,.04),mix(vec3(.98,.5,.08),vec3(1.,.78,.22),.3+.6*id),clamp(.45+.75*up+1.1*clump+.55*fleck,0.,1.));
    skin+=gold*.4*smoothstep(.3,.95,up+.5*fleck);
    put(skin*mix(vec3(.27,.42,.45),vec3(1.),uFrame.w),(1.-smoothstep(.84,.96,l+.35*fleck+.12*clump))*left1);
  }
}
// Loose leaves that turn as they come down.
void fall(vec2 p){
  // Every leaf has its own column.
  float col=floor((p.x-uMood.y)/.056);
  if(abs(col+.5)>9. || p.y>uBody.y+.08)return;
  for(int i=0;i<2;i++){
    float f=col+20.*float(i),id=hash(vec2(f,5.)),t=uFrame.z*(.09+.05*id)+id*7.,u=fract(t),turn=floor(t);
    vec2 at=vec2(uMood.y+(col+.5+.2*(hash(vec2(f,turn))-.5))*.056+.01*sin(u*9.+f),mix(uBody.y+.05,-.3,u));
    vec2 q=p-at;
    if(dot(q,q)>.0002)continue;
    float a=f+u*7.,flat1=.35+.65*abs(sin(u*11.+f));
    q=vec2(q.x*cos(a)-q.y*sin(a),q.x*sin(a)+q.y*cos(a))/vec2(.011,.0055*flat1);
    float px=1./(uFrame.y*.0055*flat1),edge=abs(q.y)+q.x*q.x;
    put(leaf(q.x*.5+.5,clamp(q.y,-1.,1.),id,1.2,0.),uMood.w*step(.4,hash(vec2(f,turn+3.)))*(1.-smoothstep(1.-px,1.+px,edge))*smoothstep(0.,.15,u)*(1.-smoothstep(.85,1.,u)));
  }
}
void main(){
  float aspect=uFrame.x,px=1./uFrame.y,here=0.;
  vec2 p=vec2((outTexCoord.x-.5)*aspect,outTexCoord.y-.5);
  vec3 paint=texture2D(uDome,vec2(outTexCoord.x,outTexCoord.y*uView.y+uView.w)).rgb;
  shade=uMood.x*(.3+.2*smoothstep(-.2,.5,p.y));
  c=vec3(.02,.035,.05)*shade;
  // Wind goes through every tree in the painting.
  if(uMood.z>0.){
    float tree=smoothstep(.2,.5,paint.r-paint.b*1.1)*smoothstep(.1,.3,paint.r-paint.g),x=p.x-uMood.y+.3*p.y+.12*(air(p*.6+uFrame.z*.02).r-.5);
    c+=(paint*gold+gold*.1)*tree*uMood.z*exp(-sq(x*4.5))*(.6+.8*air(p*2.+uFrame.z*.11).r);
  }
  if(uBody.w>0.){
    vec3 behind=c;
    float cover=shade;
    soft=.8*px/uBody.z;
    vec2 q=(p-uBody.xy)/uBody.z;
    if(uGlow.w<1.)bird(q);
    if(uGlow.w>0.)tree(q*1.16);
    if(uFace.w>.5 && abs(q.x)<.5 && abs(q.y)<.2){
      // Grass and fallen leaves around its feet, in the colours of the bank.
      float blade=air(vec2(q.x*4.7,.3)).r-.5,moss=air(q*vec2(3.,1.3)+.2).g,top=-.05+.05*exp(-sq(q.x*4.))+.09*blade;
      vec3 turf=mix(mix(vec3(.2,.2,.06),vec3(.8,.62,.16),moss),paint,.35)*(.75+3.*clamp(q.y-top+.08,0.,.1));
      put(turf*mix(vec3(.35,.46,.5),vec3(1.),uFrame.w),.95*(1.-smoothstep(-soft,.012,q.y-top))*smoothstep(-.17,-.06,q.y+.12*(moss-.5))*(1.-smoothstep(.16,.36,abs(q.x)+.15*blade)));
    }
    here=clamp((shade-cover)/max(1.-cover,1e-3),0.,1.);
    // Haze lies between you and what is far away. It has one colour, or the painting would show through the animal.
    c=mix(c,mix(vec3(.1,.17,.24),vec3(.55,.62,.62),uFrame.w)*shade,uGlow.z*here);
    c=mix(behind,c,uBody.w);
    shade=mix(cover,shade,uBody.w);
    c+=gold*uGlow.x*uBody.w*(1.-here)*.07*exp(-dot(q-vec2(0.,.3),q-vec2(0.,.3))*1.3);
  }
  if(uMood.w>0.)fall(p);
  // Premultiplied: shade is what it covers, and colour beyond that is light added to the world.
  gl_FragColor=vec4(c,clamp(shade,0.,1.))*uSun.w;
}`);
