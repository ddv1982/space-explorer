import { shaderSource } from '../shaderSource.ts';

/** Seconds into the descent: it hangs in the wind beside you, looks, gives you some of its sun, and goes. */
export const glides = 12,
  looks = 15,
  shares = 19,
  leaves = 28;

/** A dragon with sails for wings. Its bones come from `livingSails.ts`, seen in perspective. */
export const sailDragon = shaderSource(`
precision highp float;
varying vec2 outTexCoord;
uniform sampler2D uAir;
uniform sampler2D uDome;
uniform vec4 uView; // the part of the painting in view, as for the sky
uniform vec4 uFrame; // aspect, height in pixels, clock, daylight
uniform vec4 uMood; // darkness, where light runs over the sails or falls on the road, how bright it runs, how bright it falls
uniform vec4 uBody; // middle, size, how much of it is here
uniform vec4 uGlow; // sun in the wings, light in the eye, haze before it, how far it sits
uniform vec4 uSun; // where the sun is, which way the animal looks, how much of all this is here
uniform vec4 uTrunk; // shoulder, hip
uniform vec4 uNeck; // bend of the neck, head
uniform vec4 uFace; // the way its head points, shorter when it turns to you; first bend of the tail
uniform vec4 uTail; // second bend of the tail, its end
uniform vec4 uNearA; // elbow and wrist of the near wing
uniform vec4 uNearB; // the tips of its fingers
uniform vec4 uNearC;
uniform vec4 uFarA;
uniform vec4 uFarB;
uniform vec4 uFarC;
const vec3 gold=vec3(1.,.64,.2),ember=vec3(1.,.36,.08),milk=vec3(1.,.93,.74);
vec3 c=vec3(0.),world=vec3(0.);
float shade=0.,soft=.003;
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
// Bronze scales, with the sun on one side.
vec3 hide(vec2 n,vec2 q,float far){
  vec2 to=normalize(uSun.xy-uBody.xy+vec2(1e-4,.25));
  float up=dot(n,to),edge=smoothstep(.4,1.,length(n));
  float worn=air(q*vec2(1.3,1.7)).r;
  // No two rows of scales are quite alike.
  vec2 g=q*vec2(58.,66.)+1.6*(air(q*.8+.1).rg-.5);
  g.x+=.5*mod(floor(g.y),2.);
  vec2 f=fract(g)-.5;
  float scale=(.55+.45*(1.-smoothstep(.1,.5,length(f+vec2(0.,.18)))))*(.8+.4*hash(floor(g)));
  vec3 low=mix(vec3(.055,.03,.045),vec3(.13,.065,.05),uFrame.w),high=mix(vec3(.38,.195,.11),vec3(.68,.36,.14),uFrame.w);
  vec3 skin=mix(low,high,clamp(.3+.45*up+.55*(worn-.5),0.,1.))*mix(1.,scale,(.35+.5*worn)*(1.-.7*smoothstep(-.1,.6,-n.y)));
  // Broad pale plates under its neck and belly.
  float under=smoothstep(.35,.8,-n.y);
  skin=mix(skin,mix(vec3(.3,.17,.1),vec3(.72,.5,.28),uFrame.w)*(.55+.5*smoothstep(.0,.3,fract(q.x*24.+q.y*5.)))*(.75+.5*(worn-.3)),.6*under);
  skin+=mix(ember,gold,.6)*edge*smoothstep(.0,.9,up)*(.3+.5*uGlow.x+.4*uFrame.w)*(.6+.4*scale);
  // The sky lights its other side.
  skin+=mix(vec3(.1,.09,.17),vec3(.2,.12,.1),uFrame.w)*edge*smoothstep(-.1,.8,-up);
  return skin*(1.-.45*far);
}
void part(vec3 d,vec2 q,float far){if(d.x<soft)put(hide(d.yz,q,far),1.-smoothstep(-soft,soft,d.x));}
// A piece of sail between two fingers that come from one joint. It hangs a little between their tips.
void sail(vec2 p,vec2 o,vec2 a,vec2 b,float slack,float id,float far){
  a-=o;b-=o;p-=o;
  float area=a.x*b.y-a.y*b.x;
  if(abs(area)<1e-4)return;
  float u=(p.x*b.y-p.y*b.x)/area,v=(a.x*p.y-a.y*p.x)/area,r=u+v;
  if(u<-.02 || v<-.02 || r>1.05)return;
  float w=clamp(v/max(r,1e-3),0.,1.),hang=1.-slack*4.*w*(1.-w);
  float reach=min(length(a),length(b)),line=soft/max(reach,.05),thin=line*max(1.,reach*reach/abs(area));
  float inside=(1.-smoothstep(-line,line,r-hang))*smoothstep(-thin,thin,min(u,v)+thin);
  if(inside<=0.)return;
  // Panes of foil, sewn together: long seams from the joint, and seams across that hang like the edge.
  float along=r/hang,rows=along*7.+.6*sin(id*2.4),cols=w*3.;
  vec2 pane=vec2(floor(rows),floor(cols)),in1=fract(vec2(rows,cols));
  float tone=hash(pane+id*7.1),far1=max(length(a),.2);
  // A seam is never thinner than a pixel. Then it is fainter instead, or it would break into dots.
  vec2 wide=vec2(.05,.03/max(r,.2)),least=soft*vec2(9./reach,4.*max(length(a),length(b))/max(r*abs(area),1e-3)),line2=max(wide,least);
  vec2 sew=(1.-smoothstep(vec2(0.),line2,min(in1,1.-in1)))*clamp(wide/line2,0.,1.)*(1.-smoothstep(.25,.6,line2));
  float seam=max(sew.x,sew.y*.8);
  float crease=air(vec2(w*.7+id*.31,along*.9+tone*.05)).g*.6+air(vec2(w*2.1+id*.17,along*2.3)).r*.4;
  // A pane that lies flat to you shows its colour, one that slants shows a sheen.
  float flat1=clamp(abs(area)/max(length(a)*length(b),1e-3)*1.5,0.,1.);
  float belly=.55+.45*sin(3.14*w);
  float sun=exp(-length(uBody.xy+(p+o)*uBody.z-uSun.xy)*1.5);
  float lit=(.3+.5*crease+.28*tone)*mix(.62,1.,flat1)*belly;
  // The sun shines through it, most where nothing lies behind.
  float through=uGlow.x*(.42+.75*sun)*(.45+.55*along);
  vec3 foil=mix(vec3(.2,.075,.035),vec3(.78,.4,.12),lit)*mix(.62,1.05,uFrame.w);
  foil+=mix(ember,gold,clamp(lit*1.25,0.,1.))*lit*through*1.15;
  // The world behind it glows through.
  foil=mix(foil,foil*.7+world*gold*1.5,.42*(1.-.5*far));
  // Bright streaks, as on the sails over the works.
  foil+=mix(gold,milk,.5)*smoothstep(.62,.86,crease+.3*(tone-.5))*(.12+.5*through)*belly;
  foil*=1.-.42*seam;
  foil+=gold*seam*through*.1;
  // The hem is thicker, and the light runs along it.
  float hem=smoothstep(hang-.035,hang-.012,r);
  foil=mix(foil,mix(vec3(.3,.13,.05),vec3(1.,.74,.36),.35+.5*through),hem*.75);
  put(foil*(1.-.38*far),inside*.985);
}
void bone(vec2 p,vec2 a,vec2 b,float ra,float rb,float far){part(limb(p,a,b,ra,rb),p-a,far);}
// Whether a point is near the box round four others.
bool near(vec2 p,vec4 a,vec4 b,float room){
  vec2 low=min(min(a.xy,a.zw),min(b.xy,b.zw))-room,high=max(max(a.xy,a.zw),max(b.xy,b.zw))+room;
  return all(greaterThan(p,low)) && all(lessThan(p,high));
}
// The inner sail, from the last finger to the flank. It comes from behind the back.
void root(vec2 p,vec4 arm,vec4 tipB,float far){
  vec2 s=uTrunk.xy,hip=mix(uTrunk.xy,uTrunk.zw,.92),e=arm.xy;
  sail(p,e,hip,tipB.zw,.16,1.,far);
  sail(p,e,mix(s,e,.4),hip,0.,3.,far);
}
void wing(vec2 p,vec4 arm,vec4 tipA,vec4 tipB,float far){
  bool hand=near(p,vec4(arm.zw,tipA.xy),vec4(tipA.zw,tipB.zw),.04) || near(p,vec4(arm.zw,tipB.xy),tipB,.04);
  vec2 s=uTrunk.xy,e=arm.xy,w=arm.zw;
  // The fan, then the small piece before the elbow.
  sail(p,e,tipB.zw,w,0.,2.,far);
  if(hand){
  sail(p,w,tipB.zw,tipB.xy,.17,4.,far);
  sail(p,w,tipB.xy,tipA.zw,.15,5.,far);
  sail(p,w,tipA.zw,tipA.xy,.13,6.,far);
  }
  if(near(p,uTrunk,arm,.12))sail(p,e,w,mix(s,e,.45),.3,7.,far);
  if(hand){
  bone(p,w,tipB.zw,.013,.004,far);
  bone(p,w,tipB.xy,.013,.004,far);
  bone(p,w,tipA.zw,.014,.004,far);
  bone(p,w,tipA.xy,.017,.004,far);
  }
  if(!near(p,uTrunk,arm,.12))return;
  vec3 d=limb(p,s,e,.075,.03);
  d=join(d,limb(p,e,w,.031,.02),.03);
  // The upper arm grows out of the chest without a seam.
  if(d.x<soft)put(hide(d.yz,p,far),(1.-smoothstep(-soft,soft,d.x))*smoothstep(.0,.2,dot(p-s,normalize(e-s+vec2(1e-5,0.)))));
  // A claw on the wrist.
  vec2 out1=normalize(w-e+vec2(1e-5,0.));
  bone(p,w,w+out1*.055+vec2(uSun.z*.02,.012),.012,.002,far);
}
void leg(vec2 p,float far){
  if(abs(p.x-uTrunk.z)>.42 || abs(p.y-uTrunk.w)>.42)return;
  float sit=uGlow.w,way=uSun.z;
  vec2 hip=uTrunk.zw+vec2(way*mix(.1,.02,sit)*far,-.02-.02*far*(1.-sit)),back=normalize(uTrunk.zw-uTrunk.xy+vec2(1e-5,0.));
  vec2 knee=mix(hip+back*.05+vec2(0.,-.1),hip+vec2(way*(.09+.05*far),-.07),sit);
  vec2 heel=mix(hip+back*.2+vec2(0.,-.1),hip+vec2(way*(.0+.05*far),-.2),sit);
  vec3 d=join(limb(p,hip,knee,.075,.045),limb(p,knee,heel,.036,.02),.04);
  // Three toes in front and one behind, each with a claw.
  vec2 t=mix(normalize(back+vec2(0.,-.55)),vec2(way,-.1),sit);
  for(int i=0;i<4;i++){
    float a=(float(i)-1.)*.5*way,reach=.062;
    if(i==3){a=2.6*way;reach=.035;}
    vec2 u=vec2(t.x*cos(a)-t.y*sin(a),t.x*sin(a)+t.y*cos(a))*reach;
    u.y=mix(u.y,u.y*.45-.012,sit);
    vec2 toe=heel+u,claw=toe+u*.42+mix(vec2(0.,-.014),vec2(way*.012,-.012),sit);
    if(length(p-toe)<.12)put(vec3(.09,.05,.045)*(1.-.4*far),1.-smoothstep(-soft,soft,limb(p,toe,claw,.0085,.001).x));
    d=join(d,limb(p,heel,toe,.017,.0105),.012);
  }
  part(d,p,far);
}
vec2 bend(vec2 a,vec2 b,vec2 d,vec2 e,float u){
  float v=1.-u;
  return v*v*v*a+3.*v*v*u*b+3.*v*u*u*d+u*u*u*e;
}
void head(vec2 p){
  if(length(p-uNeck.zw)>.4)return;
  // In its own frame it looks to the right.
  float far=length(uFace.xy);
  vec2 d=uFace.xy/max(far,.05),q=p-uNeck.zw;
  q=vec2(dot(q,d),dot(q,vec2(-d.y,d.x))*uSun.z);
  q.x/=mix(.45,1.,clamp(far,0.,1.));
  // A crest of three horns with sail between them. It folds back over the neck when the animal rests.
  float rest=uGlow.w*(1.-smoothstep(.0,.3,uNeck.w-uTrunk.y));
  vec2 root=vec2(-.045,.03),mid=mix(vec2(-.24,.005),vec2(-.27,.085),rest),low=mix(vec2(-.17,-.075),vec2(-.235,.06),rest);
  sail(q,root,vec2(-.27,.115),mid,.2,8.,.1);
  sail(q,root,mid,low,.2,9.,.1);
  bone(q,root,low,.012,.002,.1);
  bone(q,root,mid,.013,.002,.0);
  bone(q,root+vec2(.01,.012),vec2(-.29,.13),.021,.002,.0);
  // Skull, long snout, and a jaw that is a little open.
  vec3 jaw=limb(q,vec2(-.02,-.035),vec2(.15,-.052),.03,.013);
  part(jaw,q,.35);
  vec3 s=limb(q,vec2(-.03,.0),vec2(.045,.004),.058,.046);
  s=join(s,limb(q,vec2(.05,.0),vec2(.185,-.02),.036,.021),.035);
  s=join(s,limb(q,vec2(.02,.042),vec2(.065,.034),.016,.009),.02);
  s=join(s,limb(q,vec2(.17,-.006),vec2(.185,-.01),.014,.01),.015);
  // The back of the skull goes over into the neck.
  s.yz*=mix(.25,1.,smoothstep(-.09,.0,q.x));
  part(s,q,0.);
  // A dark line for its mouth, and a nostril.
  put(vec3(.03,.012,.012),.7*(1.-smoothstep(.002,.005+soft,abs(q.y+.036+.03*(q.x-.05))))*smoothstep(.0,.03,q.x)*(1.-smoothstep(.17,.19,q.x)));
  put(vec3(.03,.012,.012),.8*(1.-smoothstep(.004,.008,length((q-vec2(.182,-.008))*vec2(.7,1.)))));
  // The eye: amber round a slit.
  vec2 e=(q-vec2(.042,.017))*vec2(.8,1.15);
  float r=length(e);
  put(vec3(.03,.014,.012),1.-smoothstep(.015,.02,r));
  vec3 iris=mix(vec3(.45,.2,.05),mix(gold,milk,.2),uGlow.y)*(.7+.5*smoothstep(.0,.012,r));
  put(iris,1.-smoothstep(.0105,.0135,r));
  put(vec3(.02,.008,.0),1.-smoothstep(.002,.0045,length(e*vec2(1.,.28))));
  // A heavy lid with a brow over it.
  float lid=e.y-.0055+.22*e.x+.0075*rest*(1.-uGlow.y);
  put(vec3(.16,.075,.04)*(.7+.6*smoothstep(.004,.014,lid)),smoothstep(-.001,.002,lid)*(1.-smoothstep(.017,.022,r)));
  put(vec3(.03,.012,.01),(1.-smoothstep(.0012,.003,abs(lid)))*(1.-smoothstep(.016,.021,r)));
  c+=milk*.7*exp(-dot(e-vec2(-.004,.003),e-vec2(-.004,.003))*200000.);
  c+=gold*uGlow.y*(.2*exp(-r*r*900.)+.06*exp(-r*r*90.));
}
void dragon(vec2 p){
  if(abs(p.x)>2.1 || abs(p.y)>2.1)return;
  // Where it stands, the wall is dark.
  vec2 ground=(p-uTrunk.zw-vec2(uSun.z*.05,-.25))*vec2(1.5,8.);
  put(vec3(.03,.012,.015),.8*uGlow.w*exp(-dot(ground,ground)*30.));
  root(p,uFarA,uFarC,1.);
  wing(p,uFarA,uFarB,uFarC,1.);
  leg(p,1.);
  vec2 s=uTrunk.xy,h=uTrunk.zw;
  // Tail with a small sail at its end.
  vec2 tip=uTail.zw,last=bend(h,uFace.zw,uTail.xy,tip,.86),run=tip-last,side=vec2(-run.y,run.x);
  sail(p,last,tip+run*.9,last+run*.75+side*.75,.12,10.,0.);
  sail(p,last,tip+run*.9,last+run*.75-side*.75,.12,11.,0.);
  root(p,uNearA,uNearC,0.);
  if(!near(p,uTrunk,vec4(uFace.zw,uTail.xy),.16) && !near(p,uTrunk,uNeck,.2) && !near(p,uTail,vec4(tip,tip),.12)){
    wing(p,uNearA,uNearB,uNearC,0.);
    leg(p,0.);
    return;
  }
  vec3 d=vec3(9.,0.,0.);
  vec2 a=h;
  for(int i=1;i<=8;i++){
    float u=float(i)/8.;
    vec2 b=bend(h,uFace.zw,uTail.xy,tip,u);
    d=join(d,limb(p,a,b,mix(.082,.006,sqrt(u-.125)),mix(.082,.006,sqrt(u))),.012);
    a=b;
  }
  // The trunk is deep at the chest. The neck grows out of it.
  d=join(d,limb(p,s,h,.128,.085),.06);
  vec2 n=normalize(s-h+vec2(1e-5,0.));
  d=join(d,limb(p,s+n*.02+vec2(0.,-.035),s-n*.12+vec2(0.,-.025),.105,.08),.05);
  a=s+n*.03;
  for(int i=1;i<=6;i++){
    float u=float(i)/6.,v=u-1./6.;
    vec2 b=(1.-u)*(1.-u)*s+2.*(1.-u)*u*uNeck.xy+u*u*uNeck.zw;
    d=join(d,limb(p,a,b,mix(.105,.045,sqrt(v)),mix(.105,.045,sqrt(u))),.035);
    a=b;
  }
  part(d,p,0.);
  head(p);
  wing(p,uNearA,uNearB,uNearC,0.);
  leg(p,0.);
}
void main(){
  float aspect=uFrame.x,px=1./uFrame.y,here=0.;
  vec2 p=vec2((outTexCoord.x-.5)*aspect,outTexCoord.y-.5);
  vec3 paint=texture2D(uDome,vec2(outTexCoord.x,outTexCoord.y*uView.y+uView.w)).rgb;
  world=paint;
  shade=uMood.x*(.34+.22*smoothstep(-.2,.5,p.y));
  c=vec3(.05,.022,.03)*shade;
  // One sail after the other catches the sun.
  float foil=smoothstep(.12,.42,paint.r*.7+paint.g*.5-paint.b*.75);
  if(uMood.z>0.){
    float x=p.x-uMood.y+.35*p.y;
    c+=(paint*gold*1.1+gold*.12)*foil*uMood.z*exp(-sq(x*5.5));
    // And behind that light goes a shade with the shape of a wing.
    float back=x*uSun.z+.42+.5*sq(p.y-.05);
    put(vec3(.06,.026,.03),.5*uMood.z*exp(-sq(back*5.))*(1.-smoothstep(.3,.55,abs(p.y-.05))));
  }
  if(uBody.w>0.){
    vec3 behind=c;
    float cover=shade;
    soft=.8*px/uBody.z;
    vec2 q=(p-uBody.xy)/uBody.z;
    dragon(q);
    here=clamp((shade-cover)/max(1.-cover,1e-3),0.,1.);
    // Haze lies between you and what is far away. It has one colour, or the painting would show through the animal.
    c=mix(c,mix(vec3(.17,.12,.17),vec3(.6,.36,.2),uFrame.w)*shade,uGlow.z*here);
    c=mix(behind,c,uBody.w);
    shade=mix(cover,shade,uBody.w);
    c+=gold*uGlow.x*uBody.w*(1.-here)*.075*exp(-dot(q-vec2(0.,.3),q-vec2(0.,.3))*1.3);
  }
  // It holds a wing in the sun, and the light falls down on you.
  if(uMood.w>0.){
    vec2 from=uBody.xy+uBody.z*mix(uNearA.zw,mix(uNearC.zw,uTrunk.zw,.5),.5),to=vec2(uMood.y,-.2),n=to-from;
    float u=dot(p-from,n)/max(dot(n,n),1e-4),v=abs((p.x-from.x)*n.y-(p.y-from.y)*n.x)/max(length(n),1e-3);
    float wide=mix(.34*uBody.z,.19,clamp(u,0.,1.)),dust=air(vec2(.5+p.x*.28,.5+p.y*.6+.1*sin(uFrame.z*.13))).r;
    c+=mix(gold,milk,.3)*uMood.w*exp(-sq(v/wide)*1.6)*smoothstep(0.,.55,u)*(1.-smoothstep(.9,1.35,u))*(.28+.7*dust)*(1.-.85*here*uBody.w);
  }
  // Premultiplied: shade is what it covers, and colour beyond that is light added to the world.
  gl_FragColor=vec4(c,clamp(shade,0.,1.))*uSun.w;
}`);
