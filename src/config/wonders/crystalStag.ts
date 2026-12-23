import { shaderSource } from '../shaderSource.ts';

/** Seconds into the descent: it stops and bows, its young answers you, they walk on. */
export const bows = 17,
  answers = 22,
  leaves = 29;

/** A stag as high as the spires, with crystals for antlers that ring, and its young. */
export const crystalStag = shaderSource(`
precision highp float;
varying vec2 outTexCoord;
uniform sampler2D uAir;
uniform sampler2D uDome;
uniform vec4 uView; // the part of the painting in view, as for the sky
uniform vec4 uFrame; // aspect, height in pixels, clock, daylight
uniform vec4 uMood; // darkness, light that runs over the crystals, where it runs, mist at its feet
uniform vec4 uStag; // middle, height of the ground under it, size, which way it looks
uniform vec4 uHead; // where its head is, and the direction it points
uniform vec4 uGlow; // light in the antlers, how far it has run up in them, the eye, how much of it is here
uniform vec4 uKneeA; // knees and hooves: near front, near hind, far front, far hind
uniform vec4 uKneeB;
uniform vec4 uKneeC;
uniform vec4 uKneeD;
uniform vec4 uYoung; // the same for its young: middle, size, how much of it is here, how high it holds its head
uniform vec4 uCalfA;
uniform vec4 uCalfB;
uniform vec4 uCalfC;
uniform vec4 uCalfD;
uniform float uShow; // how much of all this is here
const vec3 chime=vec3(.86,.66,1.),frost=vec3(.7,.86,1.);
vec3 c=vec3(0.);
float shade=0.,soft=.002,dim=1.;
float sq(float x){return x*x;}
float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.55);}
vec3 air(vec2 p){
  return texture2D(uAir,(vec2(.5,297.5)+vec2(511.,-255.)*fract(p))/vec2(512.,298.)).rgb;
}
void put(vec3 colour,float a){
  a=clamp(a,0.,1.)*dim;
  c=mix(c,colour,a);
  shade=mix(shade,1.,a);
}
// A limb from a to b that gets thinner: how far outside it, and which way its skin faces.
vec3 limb(vec2 p,vec2 a,vec2 b,float ra,float rb){
  vec2 n=b-a,q=p-a;
  float u=clamp(dot(q,n)/dot(n,n),0.,1.),r=mix(ra,rb,u);
  q-=n*u;
  return vec3(length(q)-r,q/r);
}
// Two parts of one body flow into each other, and so does the way their skin faces.
vec3 join(vec3 a,vec3 b,float k){
  float u=clamp(.5+.5*(b.x-a.x)/k,0.,1.);
  return mix(b,a,u)-vec3(k*u*(1.-u),0.,0.);
}
vec3 fur(vec2 n,vec2 q,float far){
  float up=n.y*.8-n.x*.25*uStag.w,edge=smoothstep(.45,1.,length(n));
  float hair=air(q*vec2(1.7,.9)+.13).g*.6+air(vec2(q.x*5.+q.y*2.,q.y*3.1)).r*.4;
  vec3 low=mix(vec3(.045,.03,.10),vec3(.17,.1,.31),uFrame.w),high=mix(vec3(.34,.28,.56),vec3(.72,.58,.9),uFrame.w);
  vec3 skin=mix(low,high,clamp(.24+.42*up+.62*(hair-.5),0.,1.));
  // The moon behind it draws its outline.
  skin+=mix(vec3(.36,.3,.62),vec3(.62,.44,.66),uFrame.w)*edge*smoothstep(-.2,.9,up)*.65;
  return skin*(1.-.4*far);
}
void part(vec3 d,vec2 q,float far){put(fur(d.yz,q,far),1.-smoothstep(-soft,soft,d.x));}
// The upper leg belongs to the body; below the knee it is thin.
vec3 thigh(vec2 q,vec4 k,vec2 hip,float ra){return limb(q,hip,k.xy,ra,.029);}
void shin(vec2 q,vec4 k,float far){
  vec3 d=limb(q,k.xy,k.zw+vec2(0.,.03),.027,.0165);
  d=join(d,limb(q,k.xy+vec2(0.,.012),k.xy-vec2(0.,.012),.03,.028),.02);
  part(d,q,far);
  // The hoof is of the same stone as the antlers.
  vec3 hoof=limb(q,k.zw+vec2(.0,.028),k.zw+vec2(.018,.006),.019,.022);
  put(mix(vec3(.12,.09,.22),chime,.25+.4*uFrame.w)*(1.-.4*far),1.-smoothstep(-soft,soft,hoof.x));
}
// One splinter of crystal, sharp at b: bright along its ridge, one side in the light.
void shard(vec2 p,vec2 a,vec2 b,float r,float tone,float far){
  vec2 n=b-a,q=p-a;
  float l=length(n);
  n/=l;
  float u=dot(q,n)/l,v=q.x*n.y-q.y*n.x;
  float wide=r*min(1.,(1.-u)*3.2)*smoothstep(-.06,.02,u);
  if(abs(v)<wide+.05){
    float body=(1.-smoothstep(-soft,soft,abs(v)-wide))*step(-.06,u)*step(u,1.);
    float facet=v>wide*.2?.42:v>-wide*.45?1.:.68;
    vec3 glass=mix(vec3(.2,.13,.36),vec3(.62,.42,.86),uFrame.w)*facet+.08*air(p*3.1).g;
    glass+=mix(chime,frost,.5*facet)*tone*(.35+.75*facet);
    put(glass*(1.-.45*far),body*.94);
    float end=clamp(u,0.,1.);
    vec2 o=q-n*end*l;
    c+=chime*tone*(1.-.6*far)*exp(-dot(o,o)*900.)*.17*dim;
  }
}
// A beam that sweeps back and then up, with tines on its front.
void antler(vec2 p,float far){
  // Light climbs from the root to the tips.
  float g=uGlow.x,run=uGlow.y*1.5;
  float a=g*smoothstep(0.,.25,run),b=g*smoothstep(.3,.6,run),d=g*smoothstep(.65,.95,run),e=g*smoothstep(1.,1.35,run);
  shard(p,vec2(-.205,.3),vec2(-.36,.41),.013,d,far);
  shard(p,vec2(-.2,.4),vec2(-.29,.6),.014,e,far);
  shard(p,vec2(.0,.02),vec2(.1,.05),.013,a,far);
  shard(p,vec2(.075,.036),vec2(.19,.16),.0115,a,far);
  shard(p,vec2(-.075,.085),vec2(.015,.14),.013,b,far);
  shard(p,vec2(-.012,.118),vec2(.07,.27),.012,b,far);
  shard(p,vec2(-.17,.21),vec2(-.085,.27),.013,d,far);
  shard(p,vec2(-.11,.245),vec2(-.045,.42),.012,d,far);
  shard(p,vec2(.012,-.02),vec2(-.11,.125),.02,a,far);
  shard(p,vec2(-.075,.075),vec2(-.205,.265),.0195,b,far);
  shard(p,vec2(-.172,.2),vec2(-.216,.44),.018,d,far);
  shard(p,vec2(-.21,.36),vec2(-.125,.62),.016,e,far);
}
void beast(vec2 q,vec4 a,vec4 b,vec4 d,vec4 e,vec4 head,float young){
  float thin=1.-.22*young;
  vec2 front=vec2(.23,-.06),back=vec2(-.27,-.02),knee=vec2(-.2,-.2);
  vec2 o=q-vec2(.035,.012);
  shin(o,d,1.);
  part(thigh(o,d,front,.075*thin),q,1.);
  shin(o,e,1.);
  part(thigh(o,e,knee,.07*thin),q,1.);
  vec2 dir=head.zw,side=vec2(-dir.y,dir.x);
  vec2 h=q-head.xy;
  vec2 f=vec2(dot(h,dir),dot(h,side));
  if(young<.5)antler(mat2(.95,-.3,.3,.95)*(f-vec2(.02,.055)),1.);
  // The trunk, with a deep chest and a high shoulder.
  vec3 body=limb(q,vec2(.2,.01),vec2(-.06,-.005),.165*thin,.138*thin);
  body=join(body,limb(q,vec2(-.06,.0),vec2(-.28,.03),.136*thin,.142*thin),.07);
  body=join(body,limb(q,vec2(.17,.1),vec2(.05,.09),.09*thin,.07*thin),.08);
  body=join(body,limb(q,mix(vec2(.25,.05),vec2(.2,.04),young),head.xy-dir*.02,.125*thin-.03*young,.062),.09);
  // A mane under its neck.
  if(young<.5){
    vec2 mid=mix(vec2(.27,.0),head.xy,.45);
    body=join(body,limb(q,vec2(.3,-.06),mid+vec2(.035,-.03),.07,.05),.07);
  }
  body=join(body,limb(q,back,knee,.13*thin,.085*thin),.07);
  body=join(body,thigh(q,b,knee,.078*thin),.06);
  body=join(body,thigh(q,a,front,.085*thin),.075);
  float ragged=(air(vec2(q.x*4.+q.y*3.,q.y*4.)).r-.5)*.012;
  body.x+=ragged;
  // Tail.
  vec3 tail=limb(q,vec2(-.4,.07),vec2(-.455,-.03+.012*sin(uFrame.z*1.3)),.024,.014);
  shin(q,a,0.);
  shin(q,b,0.);
  part(join(body,tail,.03),q,0.);
  // Where the shoulder and the haunch lie under its skin.
  float fold=exp(-sq(length((q-vec2(.19,.0))*vec2(1.,.72))-.135)*2600.)*(1.-smoothstep(.05,.22,q.x))+exp(-sq(length((q-vec2(-.27,-.01))*vec2(1.,.75))-.145)*2600.)*smoothstep(-.3,-.16,q.x);
  put(vec3(.03,.02,.07),fold*.22*(1.-smoothstep(-.03,0.,body.x)));
  // Ear, skull, muzzle.
  part(limb(f,vec2(-.03,.035),vec2(-.13,.075+.006*sin(uFrame.z*.9)),.021,.006),q,.3);
  vec3 skull=limb(f,vec2(.0,.01),vec2(.075,-.008),.062,.045);
  skull=join(skull,limb(f,vec2(.07,-.012),vec2(.17-.04*young,-.03),.042,.027),.03);
  part(skull,q,0.);
  // Nose.
  put(vec3(.06,.04,.1),1.-smoothstep(.008,.014+soft,length(f-vec2(.19-.04*young,-.018))));
  vec2 eye=f-vec2(.055,.018);
  put(vec3(.03,.02,.05),1.-smoothstep(.009,.012+soft,length(eye*vec2(1.,1.3))));
  c+=frost*uGlow.z*(1.4*(1.-smoothstep(.003,.009+soft,length(eye)))+.35*exp(-dot(eye,eye)*1800.))*dim;
  if(young<.5){
    antler(f-vec2(.01,.06),0.);
  }
}
void main(){
  float aspect=uFrame.x,t=uFrame.z,px=1./uFrame.y;
  vec2 p=vec2((outTexCoord.x-.5)*aspect,outTexCoord.y-.5);
  vec3 paint=texture2D(uDome,vec2(outTexCoord.x,outTexCoord.y*uView.y+uView.w)).rgb;
  shade=uMood.x*(.5+.2*smoothstep(-.2,.5,p.y));
  c=vec3(.03,.018,.07)*shade;
  // A tone runs through the crystals of the valley.
  if(uMood.y>0.){
    float stone=smoothstep(.34,.8,dot(paint,vec3(.4,.2,.4)))*(1.-smoothstep(-.02,.28,p.y));
    float wave=exp(-sq((p.x-uMood.z)*5.));
    float grain=.6+.8*air(vec2(p.x*.9,p.y*.35+t*.02)).g;
    c+=mix(chime,paint,.35)*stone*wave*grain*uMood.y;
  }
  float s=uStag.z;
  if(uGlow.w>0. && s>0.){
    vec2 q=(p-uStag.xy)/s;
    q.x*=uStag.w;
    soft=.8*px/s;
    dim=uGlow.w;
    if(abs(q.x)<1. && q.y>-.05 && q.y<1.9)beast(q-vec2(0.,.68),uKneeA,uKneeB,uKneeC,uKneeD,uHead,0.);
    if(uYoung.z>0.){
      vec2 y=(p-vec2(uYoung.x,uStag.y))/uYoung.y;
      y.x*=uStag.w;
      if(abs(y.x)<.85 && y.y>-.05 && y.y<1.5){
        soft=.8*px/uYoung.y;
        dim=uYoung.z*uGlow.w;
        float up=uYoung.w;
        vec2 dir=normalize(vec2(1.,mix(-.7,.12,up)));
        beast(y-vec2(0.,.68),uCalfA,uCalfB,uCalfC,uCalfD,vec4(mix(vec2(.42,.08),vec2(.345,.27),up),dir),1.);
      }
    }
    dim=1.;
    // Mist lies in the valley, and it stands in that.
    float bank=air(vec2(p.x*.33-t*.012,p.y*.8+.2)).g*.6+air(vec2(p.x*.9+t*.02,p.y*1.9)).r*.4;
    float low=(p.y-uStag.y)/s;
    float mist=exp(-sq(max(0.,low-.02)*(3.4-2.*bank)))*smoothstep(-.9,-.1,low)*exp(-sq((p.x-uStag.x)/s*.75));
    vec3 cloud=mix(vec3(.2,.15,.34),vec3(.62,.44,.78),uFrame.w)+.2*chime*uGlow.x*exp(-low);
    float a=mist*smoothstep(.15,.75,bank+.25*(1.-low))*uMood.w*uGlow.w;
    c=mix(c,cloud,a);
    shade=mix(shade,1.,a);
    // The antlers light the air around them.
    vec2 crown=q-vec2(0.,.68)-uHead.xy-uHead.wz*vec2(-.3,.3);
    c+=chime*uGlow.x*uGlow.y*uGlow.w*.12*exp(-dot(crown,crown)*3.5);
  }
  // Premultiplied: shade is what it covers, and colour beyond that is light added to the world.
  gl_FragColor=vec4(c,clamp(shade,0.,1.))*uShow;
}`);
