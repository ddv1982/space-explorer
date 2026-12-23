import { shaderSource } from '../shaderSource.ts';

/** Seconds into the descent: she turns towards you, her young are all around you, she dives. */
export const turns = 9,
  held = 21,
  dives = 27;
/** One beat of its bell, in seconds. */
export const BEAT = 3.4;

/** The mother of the lanterns: a medusa longer than any ship, with a nest of young rays in her heart. She never leaves the sea. */
export const lanternMedusa = shaderSource(`
precision highp float;
varying vec2 outTexCoord;
uniform sampler2D uAir;
uniform sampler2D uDome;
uniform vec4 uView; // the part of the painting in view, as for the sky
uniform vec4 uFrame; // aspect, height in pixels, clock, daylight
uniform vec4 uMood; // darkness, place of the blush, its strength, height of the water
uniform vec4 uBell; // middle of the rim, half its width, how far it is drawn together
uniform vec4 uPool; // the same seen from above, under the water: place, width, strength
uniform vec4 uHeart; // how far the young have swum out, light of the heart, drift of what hangs below
uniform vec3 uSeed; // the seeds she leaves: where, how bright. How far away she is
uniform vec3 uAwake; // how much of her is here, and which way she swims
uniform float uShow; // how much of all this is here
const vec3 coral=vec3(1.,.42,.46),rose=vec3(1.,.62,.72),sea=vec3(.36,1.,.88),gold=vec3(1.,.76,.38),milk=vec3(1.,.93,.84);
vec3 air(vec2 p){
  return texture2D(uAir,(vec2(.5,297.5)+vec2(511.,-255.)*fract(p))/vec2(512.,298.)).rgb;
}
float sq(float x){return x*x;}
vec3 c=vec3(0.);
float shade=0.;
// Light in jelly: some of it hides what is behind, most of it only adds.
void jelly(vec3 light,float body){
  body=clamp(body,0.,1.);
  c=c*(1.-body)+light;
  shade=1.-(1.-shade)*(1.-body);
}
// A young ray, seen from above: how much of it is here.
float ray(vec2 q,float turn,float size,float flap){
  float s=sin(turn),k=cos(turn);
  q=vec2(k*q.x+s*q.y,k*q.y-s*q.x)/size;
  float x=abs(q.y)/(1.-.28*sq(flap));
  if(x>1.2||abs(q.x)>2.4)return 0.;
  float wing=max(0.,1.-x);
  // Round shoulders, broad wings that only end in a point, and a thin tail.
  float front=.46-.72*x*x-.1*x,back=-.42*wing*wing-.46*x*x;
  float edge=.12;
  float body=smoothstep(0.,edge,front-q.x)*smoothstep(0.,edge,q.x-back)*step(x,1.);
  float tail=(1.-smoothstep(.0,.05,abs(q.y)))*smoothstep(-1.5,-.5,q.x)*step(q.x,-.3);
  return max(body,tail*.5);
}
void main(){
  float aspect=uFrame.x,t=uFrame.z;
  vec2 p=vec2((outTexCoord.x-.5)*aspect,outTexCoord.y-.5);
  vec3 paint=texture2D(uDome,vec2(outTexCoord.x,outTexCoord.y*uView.y+uView.w)).rgb;
  float deep=1.-smoothstep(uMood.w-.012,uMood.w+.012,p.y);
  // Coral and lanterns: what is pink or golden in the painting.
  float bloom=smoothstep(.1,.42,paint.r-paint.g*.72)*smoothstep(.3,.75,paint.r)*(1.-deep);
  float dark=uMood.x*(.5+.12*smoothstep(-.1,.5,p.y));
  shade=1.-(1.-dark)*(1.-.4*uMood.x*bloom);
  c=vec3(.018,.024,.075)*shade;
  // A blush runs through the reef.
  float wave=exp(-sq((p.x-uMood.y+.12*sin(p.y*5.))*2.6))*uMood.z;
  // Coral is redder than any cloud or nebula behind it.
  float branch=smoothstep(.16,.42,paint.r-max(paint.g,paint.b*.94))*(1.-deep);
  c+=mix(coral,gold,.3)*branch*wave*(.12+.8*paint.r)*(1.-.68*uFrame.w);
  c+=rose*deep*wave*.12*smoothstep(.45,.75,air(vec2(p.x*.7+t*.02,p.y*6.-t*.03)).r)*smoothstep(-.5,-.1,p.y);
  // From above, under the water: a pale flower that opens and closes.
  if(uPool.w>0.){
    vec2 q=p-uPool.xy;
    q.y*=3.1;
    vec3 swell=air(vec2(p.x*.55+t*.012,p.y*1.7-t*.02));
    q+=(swell.rg-.5)*.07;
    float r=length(q)/uPool.z,a=atan(q.y,q.x+1e-5);
    if(r<2.4){
      // Eight petals.
      float petal=.5+.5*cos(a*8.);
      float disc=1.-smoothstep(.8,1.02,r+.13*(1.-petal)*smoothstep(.3,1.,r));
      float rib=.5+.5*cos(a*32.+sin(r*7.)*.8);
      float leaf=0.;
      // Four horseshoes of gold, as every moon jelly has.
      for(int i=0;i<4;i++){
        float b=float(i)*1.5708+.6;
        vec2 o=q/uPool.z-.27*vec2(cos(b),sin(b));
        float ring=length(o*vec2(1.,1.));
        float mouth=smoothstep(-.12,.1,dot(o,vec2(cos(b),sin(b)))+.05);
        leaf+=exp(-sq((ring-.13-.02*float(i))*17.))*(.35+.65*mouth);
      }
      float rim=exp(-sq((r-.93)*11.))*(.25+.95*smoothstep(.42,.62,air(vec2(a*.159*2.,t*.01)).g))*(1.-.25*uFrame.w);
      vec3 light=mix(sea,mix(rose,coral,.55*uFrame.w),smoothstep(.1,.8,r))*disc*(.55+.6*petal)*(.2+.22*rib*smoothstep(.3,.9,r)+.25*sq(1.-min(1.,r)));
      light+=rose*rim*(.55+.35*cos(a*16.));
      light+=gold*leaf*.85*disc;
      light+=mix(sea,rose,.4)*exp(-r*r*1.1)*.2;
      float lines=.5+.75*smoothstep(.4,.7,air(vec2(p.x*1.1,p.y*7.-t*.03)).g);
      float at=deep*uPool.w*lines*smoothstep(-.52,-.3,p.y);
      c+=light*at*.8;
    }
  }
  float R=uBell.z;
  // All of her stays in the sea: the water bends her outline and the waves draw lines over her.
  float sea1=1.-smoothstep(uMood.w+.005,uMood.w+.055,p.y);
  if(uAwake.x>0. && R>0. && sea1>0.){
    vec3 swell=air(vec2(p.x*.33+t*.008,p.y*2.1-t*.035)),lines=air(vec2(p.x*.8-t*.01,p.y*7.5-t*.05));
    vec2 o=p-uBell.xy+(swell.rg-.5)*vec2(.045,.02)+vec2((lines.r-.5)*.014,0.);
    o=vec2(o.x*uAwake.z-o.y*uAwake.y,o.x*uAwake.y+o.y*uAwake.z);
    // Deeper is darker, and nearer to the surface the waves break her up.
    float keep=uAwake.x*sea1*(1.-uSeed.z*(.08+.06*uFrame.w))*(.76+.38*smoothstep(.36,.66,lines.g))*smoothstep(-.56,-.38,p.y);
    vec3 above=c;
    vec2 q=o/R;
    float pull=uBell.w,w=1.-.17*pull,h=.98+.17*pull;
    float px=1./(R*uFrame.y);
    // Threads from the rim, that trail far behind her.
    if(abs(q.x)<2.2 && q.y<.3 && q.y>-5.){
      float down=max(0.,-q.y);
      for(int i=0;i<15;i++){
        float k=(float(i)-7.)/7.,id=fract(float(i)*.618);
        float len=(2.3+1.9*id)*(1.5-.7*uSeed.z);
        if(down>len)continue;
        float u=down/len;
        float bend=sin(down*(1.3+.5*id)-t*(.7+.25*id)+float(i)*1.7)*.12*sqrt(down)+uHeart.z*down*(.4+.3*id)+k*.12*down*(1.-pull*1.4)*(1.-.35*down/2.);
        float x=k*w*.94+bend;
        float gap=abs(q.x-x),thin=.006+px*.8;
        float line=exp(-sq(gap/thin))*min(1.,.006/thin+.35);
        // Lights climb along them.
        float bead=exp(-sq((fract(down*1.7-t*.28+id)-.5)*9.))*exp(-sq(gap/(.02+px)));
        float fade=(1.-u)*smoothstep(0.,.12,down);
        c+=keep*fade*(mix(rose,sea,smoothstep(0.,1.,u))*(line*.7+.1*exp(-gap*30.))+gold*bead*.75);
      }
      // Four soft arms, pleated like petals.
      for(int i=0;i<5;i++){
        float k=float(i)-2.,id=fract(float(i)*.37+.2);
        float len=(2.1+1.1*id)*(1.-.2*uSeed.z);
        if(down>len)continue;
        float u=down/len;
        float x=k*.13*(1.-.3*pull)+sin(down*1.7-t*.8+k*1.3)*.13*down+uHeart.z*down*.45;
        float ruffle=.5+.5*sin(down*17.-t*1.6+k*2.+3.*air(vec2(down*.2,k*.17)).r);
        float wide=(.15-.1*u)*(.72+.5*ruffle)*(.55+.45*smoothstep(0.,.35,down));
        float at=(q.x-x)/wide;
        if(abs(at)>1.)continue;
        float fold=.5+.5*sin(at*5.+down*9.-t*.9+k);
        float edge=smoothstep(.55,.98,abs(at)),soft=smoothstep(0.,.16,1.-abs(at));
        float some=(1.-smoothstep(.45,1.,u))*soft*keep*(1.-smoothstep(-.12,.26,q.y));
        vec3 silk=mix(mix(milk,rose,.35+.5*u),coral,.55*(1.-fold));
        jelly(silk*(.13+.3*fold*fold+.42*edge)*some,some*(.2+.16*fold));
      }
    }
    // The bell.
    float up=q.y/h;
    float x=q.x/w;
    if(abs(x)<1.3 && up>-.45 && up<1.25){
      float full=up>0.?pow(max(0.,1.-pow(min(1.,up),2.25)),.444):1.;
      float side=clamp(x/max(full,.02),-1.,1.);
      float turn=asin(side);
      float d=up>0.?pow(pow(abs(x),2.25)+pow(up,2.25),.444):abs(x);
      // The near lip hangs lower, in lappets.
      float lip=sqrt(max(0.,1.-x*x))*(.23+.05*cos(turn*15.)*(1.-.4*pull));
      float in1=up>0.?1.-smoothstep(1.-px*3.,1.+px,d):smoothstep(-px*2.,px*2.,q.y+lip)*(1.-smoothstep(1.-px*3.,1.+px,abs(x)));
      float halo=sq(max(0.,1.-max(0.,d-1.)*3.6))*smoothstep(-.42,.1,up);
      c+=mix(coral,rose,.5)*halo*(1.-in1)*.2*keep;
      if(in1>0.){
        float high=clamp(up,0.,1.);
        float edge=pow(clamp(d,0.,1.),7.)*smoothstep(-.02,.2,up);
        vec3 grain=air(vec2(turn*.13+.5,up*.24+.1));
        // Canals that branch like the coral does.
        float vein=1.-smoothstep(0.,.055+.05*high,abs(air(vec2(turn*.21+.3,pow(1.-high,1.4)*.27)).r-.52));
        float rib=pow(abs(cos(turn*7.5)),14.);
        vec3 tone=mix(coral,mix(rose,sea,.75),smoothstep(.12,.95,high+.16*(grain.g-.5)));
        // Far away the sea lies over her.
        tone=mix(tone,sea,uSeed.z*.3);
        float shine=.12+.5*edge+.28*rib*(1.-.6*high)+.13*vein*(1.-high)*(.4+.6*abs(side))+.16*grain.r;
        // Light of the sky that reaches her shoulder.
        float gloss=exp(-sq((d-.84)*15.))*exp(-sq((atan(x,up+1e-5)+.62)*3.4))*(.35+1.1*smoothstep(.35,.7,grain.b));
        vec3 light=tone*shine+milk*gloss*.3;
        // The rim: a bright hem with a lamp on every lappet.
        float hem=q.y+lip;
        if(up<.12){
          light+=rose*exp(-max(0.,hem)*30.)*.75;
          float cell=turn*15./6.28318,near=(fract(cell+.5)-.5)*6.28318/15.*cos(turn);
          light+=mix(gold,milk,.4)*exp(-(near*near+sq(hem-.035))*900.)*1.15;
          light*=.75+.25*smoothstep(-.12,.06,up);
          light+=coral*exp(-sq(up*13.))*.16;
        }
        jelly(light*in1*keep,in1*keep*(.26+.3*edge+.12*vein+.08*(1.-high)));
      }
      // Her heart is a lantern, and it is a nest.
      vec2 f=vec2(q.x,q.y-.4*h);
      vec3 stir=air(vec2(f.x*.35+.2,f.y*.35-t*.012));
      f+=(stir.rg-.5)*.07;
      float drop=length(vec2(f.x*(1.+.45*smoothstep(-.05,.3,f.y)),f.y*.9))/.27;
      // Four folds of silk around it.
      float fold=.5+.5*cos(atan(f.x,f.y+.34001)*13.+stir.b*3.);
      fold=mix(.4,fold,smoothstep(.04,.3,length(vec2(f.x,f.y+.34))));
      float lamp=uHeart.y*keep*(.88+.12*sin(t*1.9));
      c+=gold*lamp*(.5*exp(-drop*drop*.55)+.12*exp(-drop*.7));
      float shell=smoothstep(.35,.95,drop)*(1.-smoothstep(.95,1.3,drop));
      c+=mix(gold,rose,.45)*lamp*shell*(.1+.34*fold*fold);
      c+=milk*lamp*.5*exp(-drop*drop*2.6);
      for(int i=0;i<4;i++){
        float k=float(i),turnBy=k*1.5708+t*.42;
        vec2 at=vec2(cos(turnBy)*(.1+.02*k),sin(turnBy+.3*k)*.12);
        float small=ray(f-at,turnBy+1.2+.35*k,.07+.012*k,sin(t*4.+k*2.))*(1.-uHeart.x);
        c=mix(c,vec3(.95,.44,.3)*keep,small*.5*uHeart.y);
      }
    }
    // The young swim out, once around you and home again.
    if(uHeart.x>0.){
      float tight=min(1.,aspect*1.4);
      for(int i=0;i<6;i++){
        float k=float(i),s=uHeart.x*1.4-k*.078;
        if(s<=0.||s>=1.)continue;
        float a=s*6.28318;
        vec2 home=uBell.xy+vec2(-uAwake.y,uAwake.z)*.4*R,far=vec2(uHeart.w,uMood.w-.1);
        float out1=.5-.5*cos(a);
        // Each on a course of its own, so that they never crowd where they turn.
        vec2 reach=vec2((.17+.052*k)*tight,.036*(mod(k*2.,5.)-2.));
        vec2 at=mix(home,far,out1)+vec2(sin(a)*reach.x,.03*sin(a*2.+k)+reach.y*out1);
        float e=a+.03,out2=.5-.5*cos(e);
        vec2 next=mix(home,far,out2)+vec2(sin(e)*reach.x,.03*sin(e*2.+k)+reach.y*out2);
        vec2 go=next-at;
        float size=(.052+.03*fract(k*.618))*(.45+.55*tight);
        vec2 b=p-at+(swell.rg-.5)*.008;
        if(dot(b,b)>.04)continue;
        float whole=smoothstep(0.,.08,s)*(1.-smoothstep(.92,1.,s))*uAwake.x*sea1*(.55+.6*smoothstep(.36,.66,lines.g));
        // They glide level, so you see them at a slant.
        b.y*=1.75;
        float one=ray(b,atan(go.y*1.75,go.x+1e-6),size,sin(t*3.+k*1.9));
        // Rosy wings with light at the edge, and a warm lamp in the middle.
        float core=exp(-dot(b,b)/sq(size*.42));
        jelly((mix(gold,rose,.25+.6*fract(k*.41))*(.3+.4*(1.-smoothstep(0.,size*1.1,length(b))))*one+milk*core*one*.22)*whole,one*whole*.6);
        c+=gold*exp(-dot(b,b)*700.)*.1*whole;
      }
    }
    // The sea takes the red out of her light, the more the deeper.
    c=above+(c-above)*mix(vec3(1.),vec3(.62,.96,1.04),clamp((uMood.w-p.y)*2.6+.22+.3*uSeed.z,0.,1.));
    // Her light on the waves above her.
    c+=mix(rose,gold,.3)*deep*exp(-dot(o,o)/(R*R*3.4))*.17*uAwake.x*smoothstep(.46,.7,lines.b);
  }
  // What she leaves behind: seeds of light that rise out of the sea and into the reef.
  if(uSeed.y>0.){
    for(int i=0;i<2;i++){
      float k=float(i),scale=9.+5.*k;
      vec2 g=vec2((p.x-uSeed.x)*scale+.35*sin(p.y*7.+t*.5+k*2.),p.y*scale-t*(.42+.12*k));
      vec2 cell=floor(g);
      float id=fract(sin(dot(cell,vec2(12.9898,78.233))+k)*43758.55);
      vec2 o=fract(g)-.5-.3*vec2(cos(id*40.),sin(id*40.));
      float lit=step(.55,id)*(.6+.4*sin(t*2.+id*50.));
      float spread=exp(-sq((p.x-uSeed.x)*1.5));
      c+=mix(gold,rose,fract(id*7.))*lit*spread*uSeed.y*(1.-.6*deep)*(1.-smoothstep(-.1,.48,p.y))*(exp(-dot(o,o)*900.)+.22*exp(-dot(o,o)*90.));
    }
  }
  // Premultiplied: shade is what it covers, and colour beyond that is light added to the world.
  gl_FragColor=vec4(c,clamp(shade,0.,1.))*uShow;
}`);
