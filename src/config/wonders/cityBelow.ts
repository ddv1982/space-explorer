import { shaderSource } from '../shaderSource.ts';

/** Seconds into the descent: the eye opens, it has seen you, it swims away, its tail stands over the sea. */
export const opens = 12.5,
  seen = 17,
  leaves = 20,
  stands = 27;
/** When it knocks: twice, like the calf under the ice. */
export const knocks = [7, 7.7, 17.5, 18.2];
/** A sleeping creature the size of a city, seen through the water: streets of light on its back, one eye, one tail. */
export const cityBelow = shaderSource(`
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 outTexCoord;
uniform sampler2D uAir;
uniform vec4 uFrame; // aspect, waterline from the top, height in pixels, clock
uniform vec4 uBody; // depth under the surface, drift along the road, distance swum away, strength
uniform vec4 uLit; // centre and radius of the lit quarter, warmth of life in it, flash of its answer
uniform vec4 uEye; // how far it is open, where it looks, distance of its centre, size
uniform vec4 uTail; // place, height above the sea, turn, size
uniform float uDay;
uniform float uShow; // how much of all this is here
uniform vec2 uRoad; // left edge and width of the view, in road units
uniform vec4 uNight; // darkness of the sea, darkness of the sky, ring on the water, its strength
vec3 air(vec2 p){
  return texture2D(uAir,(vec2(.5,297.5)+vec2(511.,-255.)*fract(p))/vec2(512.,298.)).rgb;
}
float sq(float x){return x*x;}
float hash(vec2 p){
  vec3 q=fract(vec3(p.xyx)*.1031);
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
// A lamp narrower than a pixel spreads over the pixel and loses its strength.
float lamp(float d,float size,float pixel){
  float w=size+pixel;
  float core=1.-smoothstep(w*.2,w,abs(d));
  return core*size/w;
}
// Both lobes of the tail, seen from behind: the notch and the swept tips point at the sky.
float tail(vec2 p,out float rim){
  float a=abs(p.x);
  float droop=.2*a*a*a*a;
  float upper=.5+.2*sin(2.35*min(a,1.2))-.17*exp(-a*11.)-.03*sin(a*21.)*a*(1.-a)-droop*1.5;
  float lower=.16+.46*pow(a,.86)-droop*1.1;
  float lobe=min(upper-p.y,p.y-lower)*1.3;
  lobe=min(lobe,(1.06-a)*.6);
  float stem=.1+.19*sq(1.-clamp(p.y/.5,0.,1.))-a;
  stem=min(stem,upper-p.y);
  float d=max(lobe,stem);
  rim=exp(-abs(upper-p.y)*30.)*(1.-smoothstep(.92,1.03,a));
  return d;
}
void main(){
  float aspect=uFrame.x,t=uFrame.w;
  vec2 at=vec2((outTexCoord.x-.5)*aspect,1.-outTexCoord.y);
  float v=at.y-uFrame.y;
  vec3 c=vec3(0.);
  float shade=uNight.y*(1.-smoothstep(-.3,.02,v))*.8+uNight.y*.2;
  if(v>0.){
    shade=max(shade,uNight.x*smoothstep(0.,.16,v));
    float far=smoothstep(.006,.06,v);
    // The swell bends everything below it, in long flat strips.
    vec2 sea=vec2(at.x,1.)/max(v,.012);
    vec3 wave=air(vec2(sea.x*.045+t*.011,sea.y*.17-t*.024));
    vec3 chop=air(vec2(sea.x*.16-t*.02,sea.y*.61+t*.03));
    vec2 bend=(wave.rg-.5)*vec2(.03,.012)+(chop.rg-.5)*vec2(.011,.006);
    vec2 p=vec2(at.x+bend.x*(.3+v*2.),max(v+bend.y*v*5.,.008));
    float pixel=1./(uFrame.z*p.y);
    float under=1.+uBody.x;
    vec2 ground=vec2(p.x,1.)*under/p.y;
    // Where the light of this quarter reaches.
    vec2 away=ground-vec2(uLit.x,1.)*uEye.z*under;
    float lit=1.-smoothstep(uLit.y*.35,uLit.y,length(away*vec2(.8,1.)));
    vec2 q=ground+vec2(uBody.y,-uBody.z);
    // The body narrows to the root of the tail, and the tail lies flat behind it.
    float s=q.y;
    float width=1.3+10.4*smoothstep(-21.,2.,s)+4.*smoothstep(0.,16.,s);
    float x=ground.x;
    width*=sqrt(max(0.,1.-sq(max(0.,s-9.)/27.)));
    float side=width-abs(x);
    // The flukes sweep back from the root, with a notch in the trailing edge.
    float lobe=min(abs(x)/7.,1.2);
    float front=-20.6-5.2*lobe*lobe;
    float back=-24.2-3.2*sin(2.4*min(lobe,1.1))+1.6*lobe*lobe*lobe;
    float fin=min(min(front-s,s-back),(7.2-abs(x))*.6);
    float flank=max(min(side,s+23.),fin);
    float body=smoothstep(-.5,1.9,flank+(wave.r-.5)*1.4+(chop.g-.5)*.8);
    // It is round: the streets sink away towards its sides.
    float dome=mix(.3,1.,smoothstep(0.,4.5,flank));
    // At rest it fills the sea. Its outline comes in as it swims away.
    float leaving=smoothstep(0.,2.5,uBody.z);
    body=mix(1.,body,leaving);
    dome=mix(1.,dome,leaving);
    vec2 e=vec2(ground.x,ground.y-uEye.z*under)/uEye.w;
    e.y-=uBody.z/uEye.w;
    float r=length(e);
    vec3 glow=vec3(0.);
    float haze=exp(-uBody.x*.17);
    float heat=0.;
    for(int i=0;i<4;i++){
      float k=float(i);
      // Towers rise from its back, so the lights stand in stacks and slide over each other.
      float d=under-k*.045;
      vec2 g=vec2(p.x,1.)*d/p.y;
      vec2 o=(g-vec2(0.,uEye.z*under+uBody.z))/uEye.w;
      g+=vec2(uBody.y,-uBody.z);
      float ring=length(o);
      vec2 size=vec2(.105,.15);
      vec2 grid=vec2(g.x+.5*sin(g.y*.31)+.21*sin(g.y*.83+1.),g.y+.34*sin(g.x*.42))/size;
      vec2 foot=vec2(pixel*d,pixel*d/p.y)/size;
      // Around the square the streets run in circles.
      if(ring<2.1){
        grid=vec2(atan(o.y,o.x)*28.648+400.,ring*16.);
        foot=vec2(pixel*d/uEye.w*28.648/max(ring,.3),pixel*d/(p.y*uEye.w)*16.);
      }
      vec2 cell=floor(grid),f=fract(grid)-.5;
      // Blocks of houses between streets, and a few wide avenues that cross the whole back.
      vec2 plan=mod(cell,vec2(6.,5.));
      vec2 block=floor(cell/vec2(6.,5.));
      vec2 wide=mod(block,vec2(5.,4.));
      float roadX=step(plan.x,.5),roadY=step(plan.y,.5);
      float road=max(roadX,roadY);
      float main=max(roadX*step(wide.x,.5),roadY*step(wide.y,.5));
      vec3 town=air(block*vec2(.021,.027)+.3+step(ring,2.1)*.4);
      float dense=smoothstep(.22,.66,town.g);
      float rank=hash(block+3.);
      float id=hash(cell+17.);
      float tall=floor(id*id*(1.6+4.*rank*dense));
      float seed=hash(cell*1.7+k*9.1+3.);
      float on=step(k,tall)*step(.92-.62*dense,seed)*(1.-road);
      float small=lamp(f.x+(seed-.5)*.3,.17,foot.x)*lamp(f.y+(id-.5)*.3,.15,foot.y);
      float halo=exp(-dot(f,f)*9.)*.16*(1.-smoothstep(.2,.7,foot.y));
      vec3 hue=mix(vec3(1.,.55,.2),vec3(1.,.87,.66),seed*seed);
      hue=mix(hue,vec3(.36,.82,1.),step(.8,fract(rank*7.3+.2*id)));
      float edge=smoothstep(1.05,1.09,ring);
      glow+=hue*(small*1.35+halo)*on*edge*(.9+1.5*id)*(k<.5?.75:1.15);
      if(i==0){
        // Lamps stand along every street. The avenues are rivers of them.
        float across=max(roadX*lamp(f.x,.12,foot.x)*lamp(f.y,.13,foot.y),roadY*lamp(f.y,.12,foot.y)*lamp(f.x,.13,foot.x));
        float river=max(roadX*step(wide.x,.5)*lamp(f.x,.2,foot.x),roadY*step(wide.y,.5)*lamp(f.y,.2,foot.y));
        float flow=.55+.45*sin(dot(cell,vec2(.9,.9))-t*2.);
        glow+=vec3(1.,.72,.38)*edge*(across*(.35+.9*dense)+river*(.55+.5*flow));
        // The light of all those windows hangs in the water between them.
        float quarter=smoothstep(.3,.7,air(g*.034+.3).g);
        heat=(.1+.8*quarter)*edge+.2*main*edge;
        heat+=.6*exp(-abs(ring-1.07)*22.);
      }
    }
    // Light travels over its skin in slow bands once it wakes.
    float band=pow(.5+.5*cos(q.y*.42+t*1.35+1.4*sin(q.x*.2)),5.);
    vec3 skin=mix(vec3(.05,.42,.62),vec3(.2,1.,.82),wave.g);
    vec3 warm=vec3(1.,.55,.22);
    glow+=mix(warm,skin,.55+.4*uDay)*heat*.12;
    // The square stays dark until it opens.
    float built=smoothstep(1.,1.12,r);
    glow=mix(glow,glow*vec3(.42,1.05,1.1)+skin*(.12+.3*chop.r)*built,uLit.z*band*.8);
    glow+=mix(warm,skin,max(.62+.38*uDay,uLit.z))*uLit.w*(.1*built+heat*.2);
    glow*=1.+1.5*uLit.w;
    // Its own dark mass covers the bed, with a thin line of light along the flank.
    glow*=body*lit*dome;
    glow+=skin*exp(-abs(flank)*1.9)*.3*lit*leaving;
    float there=min(1.,uBody.w);
    shade=max(shade,there*body*lit*(.82-.42*uDay)*haze*far);
    // The square in the middle of the city was never a square.
    if(uLit.z>0. && r<1.12){
      float open=uEye.x;
      float lid=open*.8*pow(max(0.,1.-e.x*e.x*1.12),.7)-abs(e.y+.2*(1.-open)*(1.-e.x*e.x));
      float ball=smoothstep(-.015,.05,lid)*smoothstep(0.,.12,open);
      vec2 look=e-vec2(uEye.y,.13)+(chop.rg-.5)*.05;
      float i=length(look)/.74;
      float a=atan(look.y,look.x);
      float fibre=air(vec2(a*.64+.03*sin(i*7.),i*.1+.1)).r*.55+air(vec2(a*1.91,i*.21)).g*.45;
      // A wide, dark pupil, as in every animal that lives where there is no light.
      float hole=length(look*vec2(.86,1.12))/.74;
      float pupil=smoothstep(.5,.6,hole+.03*(fibre-.5));
      vec3 iris=mix(vec3(.98,.66,.25),vec3(.16,.52,.5),smoothstep(.55,.86,i+.12*(fibre-.5)));
      iris=mix(iris,vec3(.02,.12,.2),smoothstep(.84,1.02,i));
      iris*=.18+1.25*fibre*fibre*1.5;
      iris+=vec3(1.,.8,.42)*exp(-sq((hole-.6)*15.))*.3;
      vec3 white=vec3(.025,.075,.12);
      vec3 orb=mix(iris*pupil,white,smoothstep(.97,1.06,i));
      // Far down in the pupil the same lights go on: a second city.
      orb+=vec3(1.,.72,.4)*(1.-pupil)*smoothstep(.62,.9,air(look*vec2(1.6,1.1)+.2).b)*.5;
      // The storm above is mirrored in it.
      vec2 sheen=(e-vec2(-.3,.33))*mat2(.95,.3,-.3,.95)*vec2(3.4,8.);
      orb+=vec3(.5,.78,1.)*exp(-dot(sheen,sheen))*.75;
      orb+=vec3(.5,.78,1.)*exp(-dot((e-vec2(.36,-.2))*13.,(e-vec2(.36,-.2))*13.))*.35;
      // The lids are thick and keep it in shade.
      orb*=smoothstep(-.02,.34,lid)*.85+.15;
      // Heavy folds, a wet inner edge, and the last few lamps of the city on the skin around it.
      float fur=air(vec2(atan(e.y,e.x)*.48,r*.42)).r-.5;
      float ply=-lid+.05*fur;
      float crease=exp(-sq((ply-.1)*24.))+.8*exp(-sq((ply-.21)*20.))+.55*exp(-sq((ply-.34)*18.));
      float hollow=exp(-sq((ply-.15)*26.))+.8*exp(-sq((ply-.27)*22.));
      vec3 fold=mix(vec3(.02,.07,.1),skin,.16+.2*fur)*(.4+1.1*crease)*(1.-.6*min(1.,hollow))*(1.-.6*smoothstep(.45,1.,r)*(1.-open));
      fold+=vec3(.55,.9,.95)*exp(-abs(ply-.02)*70.)*(.12+.4*chop.r)*(.25+.75*open);
      fold+=warm*exp(-abs(ply-.015)*34.)*.3*(1.-open);
      vec2 bead=vec2(atan(e.y,e.x)*9.,r*11.);
      vec2 bit=fract(bead)-.5;
      fold+=vec3(1.,.74,.42)*step(.72,hash(floor(bead)+31.))*exp(-dot(bit,bit)*40.)*smoothstep(.78,1.,r)*.8;
      float inside=1.-smoothstep(1.,1.05,r);
      glow=mix(glow,mix(fold,orb,ball),inside*uLit.z*body);
      shade=max(shade,.93*there*inside*uLit.z*body);
    }
    c=(glow*uBody.w+vec3(.008,.028,.06)*body*there)*haze*far;
    // Solid ice stays ice. The city only glows through it, and the eye is right against it.
    float road=uRoad.x+outTexCoord.x*uRoad.y;
    float ice=max(1.-smoothstep(1220.,1800.,abs(road-7950.)),1.-smoothstep(1170.,1420.,abs(road-15500.)));
    c*=1.-.3*ice;
    shade*=1.-.55*ice*(1.-min(1.,uEye.x*2.)*(1.-smoothstep(.95,1.12,r)));
    // The rings of its answer run out over the surface.
    if(uNight.w>0.){
      vec2 w=ground/under-vec2(0.,6.2);
      float reach=length(w)-uNight.z;
      c+=vec3(.45,.9,1.)*uNight.w*exp(-sq(reach*1.6))*(.12+.5*smoothstep(.45,.8,chop.g))*far;
    }
  }
  if(uTail.y>0.){
    // The last thing to leave the sea, far out and taller than the cliffs.
    float foot=uFrame.y+.035;
    // The sea heaps up around it and breaks.
    float surf=air(vec2(at.x*1.7+.01*t,.2+t*.05)).r;
    float mound=exp(-sq((at.x-uTail.x)/(uTail.w*.42)));
    foot-=mound*(.008+.016*surf)*uTail.y;
    float up=foot-at.y;
    float mirror=up<0.?1.:0.;
    vec2 p=vec2(at.x-uTail.x,abs(up)*(1.+.5*mirror))/uTail.w;
    p.x+=mirror*(air(vec2(at.x*.5,at.y*7.-t*.12)).r-.5)*.16;
    p.y+=(1.-uTail.y)*1.02;
    p.x/=1.-.12*uTail.z*p.y;
    p.x+=uTail.z*.1*p.y;
    float rim;
    float d=tail(p,rim);
    float soft=1.5/(uFrame.z*uTail.w);
    float solid=smoothstep(-soft,soft*2.,d);
    float veins=air(vec2(p.x*.5,p.y*.7)).r;
    vec2 lot=(p+.05*(veins-.5))*vec2(46.,54.);
    vec2 cell=floor(lot),f=fract(lot)-.5;
    float id=hash(cell+5.);
    f+=(vec2(hash(cell+9.),id*5.)-vec2(.5,4.5))*.5;
    float dots=step(.8,id)*(exp(-dot(f,f)*60.)*1.5+.25*exp(-dot(f,f)*12.))*smoothstep(.0,.03,d);
    // Long ridges fan out from the root to the edge.
    float a=atan(p.x,p.y+.18);
    float ridge=air(vec2(a*1.7,length(p)*.16)).r*.6+air(vec2(a*4.3,length(p)*.3+.4)).g*.4;
    vec3 flesh=mix(vec3(.012,.035,.085),vec3(.05,.16,.26),(.35*veins+.9*smoothstep(.3,.75,ridge))*smoothstep(-.1,.6,p.y));
    flesh=mix(flesh,vec3(.035,.13,.25)+vec3(.1,.24,.3)*smoothstep(.3,.8,ridge)+vec3(.3,.42,.46)*(1.-smoothstep(0.,.3,p.y)),.85*uDay);
    flesh+=vec3(.2,.72,.86)*(exp(-max(d,0.)*34.)*(.08+.36*rim+.14*smoothstep(.45,.8,ridge))+.09*smoothstep(.5,.72,veins)*exp(-max(d,0.)*7.));
    flesh+=mix(vec3(1.,.68,.32),vec3(.5,.95,1.),step(.93,id))*dots*(1.-.6*uDay)*(.7+.3*sin(t*1.3+id*40.));
    // Water runs off the trailing edge for as long as it stands.
    float fall=air(vec2(p.x*1.3,p.y*.13+t*.23)).r*.6+air(vec2(p.x*4.1,p.y*.21+t*.4)).g*.4;
    float below=(1.-smoothstep(.1,.62,p.y))*(1.-smoothstep(.86,1.,abs(p.x)))*smoothstep(-.32,.02,d);
    float sheet=smoothstep(.46,.78,fall)*below*(1.-solid*.7)*smoothstep(.2,.7,uTail.y);
    float mist=exp(-sq(at.x-uTail.x)/sq(uTail.w*.55))*exp(-abs(up)*26./uTail.w*.4)*smoothstep(0.,.3,uTail.y)*(.5+.6*fall);
    float level=mirror>0.?.42*(1.-smoothstep(0.,.3,-up)):1.;
    c=mix(c,flesh,solid*level);
    shade=mix(shade,1.,solid*level);
    vec3 spray=vec3(.55,.82,.95);
    c+=spray*(rim*solid*.35+sheet*.3)*level*(1.-shade*.2)+spray*mist*(.32-.2*uDay)*(1.-.6*mirror);
    // Foam at the foot, then rings that run out over the water.
    float foam=mound*smoothstep(.42,.7,surf*.6+fall*.5)*exp(-abs(up+.006)*85.);
    float swell=length(vec2((at.x-uTail.x)*.22,up))*18.4/uTail.w-t*1.1;
    float ringed=mirror*pow(max(0.,.5+.5*sin(swell*4.)),6.)*exp(-length(vec2((at.x-uTail.x)*.3,up))*13.)*(.4+.8*surf);
    c+=(vec3(.75,.93,1.)*foam*.8+spray*ringed*.22)*smoothstep(0.,.4,uTail.y)*.55;
    shade=max(shade,.3*mist);
  }
  gl_FragColor=vec4(c,clamp(shade,0.,1.))*uShow;
}`);
