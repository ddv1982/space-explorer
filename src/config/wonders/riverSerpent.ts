import { shaderSource } from '../shaderSource.ts';

/** Seconds into the descent: the river gets up, it has looked at you, the fire comes back. */
export const rises = 6,
  looked = 21,
  returns = 31;
/** Links of its body, from the head to the tip of the tail. */
export const LINKS = 55;
/** They are drawn in groups, so that a pixel only looks at the links near it. */
export const GROUPS = 9;
export const GROUP = (LINKS - 1) / GROUPS;

/** What the graphics chip must hold for it: the links, their twist, their groups and the nine single uniforms. */
export const VECTORS = LINKS * 2 + GROUPS + 9;

/** The river of lava, asleep in every valley and awake in the sky: black glass over fire, with a mane of blue flame. */
export const riverSerpent = shaderSource(`
precision highp float;
varying vec2 outTexCoord;
uniform sampler2D uAir;
uniform sampler2D uDome;
uniform vec4 uView; // the part of the painting in view, as for the sky
uniform vec4 uFrame; // aspect, height in pixels, clock, height of the lava above the middle
uniform vec4 uFire; // place of the pulse, its strength, how far the fire has drained, the beat under you
uniform vec4 uHead; // facing, roll, how far the eye is open
uniform vec2 uLook; // the way to the pilot, as the head sees it
uniform float uAwake; // how much of the creature is here
uniform float uShow; // how much of all this is here
uniform vec4 uBody[${LINKS}]; // place, radius and closeness of every link
uniform vec3 uNear[${GROUPS}]; // a circle around everything that a group of links can touch
uniform float uTwist[${LINKS}]; // which side its back is on, seen along the body: 1 left, -1 right, 0 towards you
vec3 air(vec2 p){
  return texture2D(uAir,(vec2(.5,297.5)+vec2(511.,-255.)*fract(p))/vec2(512.,298.)).rgb;
}
float sq(float x){return x*x;}
// A tapered curve through three points: distance beyond its skin, and how far along it is.
vec2 horn(vec2 p,vec2 a,vec2 b,vec2 c,float thick){
  vec2 ab=b-a,bc=c-b;
  float h=clamp(dot(p-a,ab)/dot(ab,ab),0.,1.),k=clamp(dot(p-b,bc)/dot(bc,bc),0.,1.);
  vec2 one=vec2(length(p-a-ab*h)-thick*(1.-.45*h),h*.5),two=vec2(length(p-b-bc*k)-thick*.55*(1.-k),.5+k*.5);
  return one.x<two.x?one:two;
}
void main(){
  float aspect=uFrame.x,t=uFrame.z;
  vec2 p=vec2((outTexCoord.x-.5)*aspect,outTexCoord.y-.5);
  vec3 sky=texture2D(uDome,vec2(outTexCoord.x,outTexCoord.y*uView.y+uView.w)).rgb;
  // Whatever burns in the painting: orange, and not the red of the clouds.
  float hot=smoothstep(.3,.75,sky.r-sky.b)*smoothstep(.16,.5,sky.g);
  float low=1.-smoothstep(.1,.34,p.y-uFrame.w);
  float grain=air(p*vec2(.35,.6)+vec2(-t*.03,0.)).r;
  // As the fire flows together the country goes dark. The fire is what is more yellow than the sky, or white-hot.
  // Taking exactly that away leaves the brushwork, and no outline between the lava and the land.
  // High up the sun keeps some of it. Lightning is pink, so it only dims along with the country.
  float yellow=max(0.,sky.g-sky.b)*(1.-.45*smoothstep(.3,.42,p.y)),white=max(0.,min(sky.g,sky.b)-.42)*(1.-smoothstep(.2,.35,sky.r-sky.g));
  float warm=smoothstep(0.,.12,yellow+white)*min(1.,uFire.z*5.);
  // By degrees and red last, so that yellow goes through orange to red.
  vec3 cold=max(vec3(0.),sky*vec3(1.-.4*uFire.z*uFire.z,vec2(1.-.4*uFire.z))-uFire.z*(yellow*vec3(.4*uFire.z,.82,.16)+white*vec3(.4*uFire.z,1.25,1.1)));
  cold*=1.-uFire.z*(.2+.25*low)*smoothstep(0.,.35,yellow+white);
  float shade=1.-(1.-warm)*(1.-.4*uFire.z);
  vec3 c=warm*(cold+vec3(.5,.09,.02)*smoothstep(.56,.8,grain)*low*hot*.5*uFire.z);
  // One beat of light runs down every river at once.
  float pulse=exp(-sq((p.x-uFire.x)*3.4))*uFire.y;
  c+=hot*low*pulse*vec3(1.,.72,.34)*(.55+.9*grain);
  c+=hot*low*uFire.w*vec3(1.,.6,.24)*(.25+.5*grain);
  // The surface of the lava is never quite still.
  float level=p.y-uFrame.w+.03*(grain-.5)+.004*sin(p.x*46.+t*1.3);
  if(uAwake>0.){
    float best=-1.,first=-9.,along=0.,across=0.,rad=1.,lean=1.,haze=0.,mane=0.,maneAt=0.,maneUp=0.,maneZ=-1.,surf=0.;
    for(int g=0;g<${GROUPS};g++){
    vec2 off=p-uNear[g].xy;
    if(dot(off,off)>uNear[g].z*uNear[g].z)continue;
    for(int j=0;j<${GROUP};j++){
      vec4 a=uBody[g*${GROUP}+j],b=uBody[g*${GROUP}+j+1];
      vec2 pa=p-a.xy,ba=b.xy-a.xy;
      float span=max(1e-9,dot(ba,ba));
      float h=clamp(dot(pa,ba)/span,0.,1.);
      float r=mix(a.z,b.z,h);
      vec2 gap=pa-ba*h;
      float d=dot(gap,gap);
      // Beyond this there is not even a glow.
      if(d>=r*r*21.)continue;
      d=sqrt(d);
      float z=mix(a.w,b.w,h);
      // Where it has not left the lava yet it stays under it.
      float under=0.;
      if(z<.62){
        float sunk=1.-smoothstep(.5,.62,z);
        under=sunk*(1.-smoothstep(-.012,.012,level));
        // The lava lights up where it breaks the surface.
        surf=max(surf,sunk*exp(-abs(level)*130.)*(1.-smoothstep(.4,2.4,d/r)));
      }
      haze+=sq(1.-max(0.,d-r)/(r*3.6))*r*(1.-under)*smoothstep(.26,.6,z);
      // The flames reach no further than this.
      if(under>.5 || d>r*2.8)continue;
      float side=dot(pa,vec2(-ba.y,ba.x))/(sqrt(span)*r),turn=mix(uTwist[g*${GROUP}+j],uTwist[g*${GROUP}+j+1],h);
      float u=float(g*${GROUP}+j)+h;
      // Links overlap at every joint. The one that lies right across this point goes first, then the nearest joint.
      float fit=z-((h<=0.||h>=1.)?.12+.35*d/r:0.);
      // On the outside of a bend, between two links, the distance to the joint counts.
      if(d<r){if(fit>first){first=fit;best=z;along=u;across=side<0.?-d/r:d/r;rad=r;lean=turn;mane*=.15;}}
      // Flames along the spine, always on the upper side. They lie down where it climbs.
      else if(side*turn>0. && z>=best-.14){
        float tall=(d/r-.92)/(1.75*sq(turn)+.08);
        if(tall<1. && tall>0.){
          float lick=air(vec2(u*.11+t*.16-side*.05,side*.09-t*.21)).r*.6+air(vec2(u*.31+t*.3,side*.2-t*.3)).g*.4;
          float f=smoothstep(tall*.62+.2,tall*.62+.48,lick)*(1.-tall);
          if(f>mane){mane=f;maneAt=u;maneUp=tall;maneZ=z;}
        }
      }
    }
    }
    float px=rad*uFrame.y;
    vec3 blue=vec3(.22,.62,1.),pale=vec3(.86,.96,1.),gold=vec3(1.,.66,.2),ember=vec3(1.,.27,.04);
    // The body hides the flames behind it.
    if(best>=0. && maneZ<best+.17)mane=0.;
    vec3 skin=vec3(0.);
    float solid=0.;
    if(best>=0.){
      float edgeOn=clamp(across,-1.,1.);
      float round=sqrt(max(0.,1.-edgeOn*edgeOn));
      // The angle from its spine, so that it can roll over inside a bend.
      float bend=asin(edgeOn)/1.5708-lean;
      float v=cos(bend*1.5708);
      // Plates of cooled glass in rows, smaller towards the belly. Fire shows between them.
      vec2 q=vec2(along*3.6,bend*3.6);
      q.y+=.5*mod(floor(q.x),2.);
      vec2 cell=floor(q),f=vec2(fract(q.x),fract(q.y)-.5);
      // Each one lies over the next, as on a fish.
      float edge=length(f*vec2(.78,1.));
      if(edge>.56){cell+=vec2(1.,f.y>0.?.5:-.5);edge=length((f-vec2(1.,f.y>0.?.5:-.5))*vec2(.78,1.));}
      float id=fract(sin(dot(cell,vec2(12.9898,78.233)))*43758.55);
      float detail=smoothstep(7.,24.,px);
      float seam=smoothstep(.4,.53,edge)*detail+.22*(1.-detail);
      // The fire shows through in broad patches, as in a real crust, and goes out towards the head.
      vec3 crust=air(vec2(along*.043+.1,bend*.13+.2));
      seam*=(.2+1.05*smoothstep(.36,.68,crust.r))*(.55+.45*id)*(.3+.7*smoothstep(.5,7.,along));
      float flow=.45+.55*sq(sin(along*.55+t*1.5));
      float belly=1.-smoothstep(-.62,-.3,v);
      float rib=smoothstep(.1,.42,abs(fract(along*2.3)-.5))*detail;
      vec3 stone=vec3(.018,.014,.026)+vec3(.05,.04,.075)*id;
      // The sky it flies through is mirrored in every plate.
      stone+=vec3(.55,.3,.42)*sq(sq(round))*smoothstep(.15,.75,v)*(.18+.35*id)*(1.-seam);
      stone+=blue*smoothstep(.4,1.,v)*(.16+.16*crust.g)*(1.-.5*seam);
      // The neck has the slate blue of the head.
      stone+=vec3(.05,.1,.17)*(.35+.65*round)*smoothstep(-.7,.8,v)*(1.-smoothstep(1.,9.,along));
      stone*=.7+.7*crust.g;
      vec3 melt=mix(ember,gold,flow*(.35+.65*id));
      stone*=.55+1.1*edge;
      skin=mix(stone,melt*(.55+.75*flow)*(.3+.7*round),seam*(.66-.26*v));
      skin=mix(skin,mix(ember*.75,vec3(1.,.8,.42),rib*(.35+.65*flow)*(.45+1.1*crust.b))*(.35+.75*round),belly*(.25+.75*smoothstep(0.,5.,along)));
      // The flames take root in its back.
      float maned=smoothstep(.45,.85,v)*smoothstep(1.,6.,along);
      skin+=vec3(.42,.58,.95)*smoothstep(.8,1.,abs(edgeOn))*maned*.7;
      // Far away it takes the colour of the air.
      skin=mix(skin,sky*.8+vec3(.03,.01,.02),.3*(1.-smoothstep(.2,.55,best)));
      skin+=ember*.3*exp(-px*.07);
      solid=max(maned*.9,smoothstep(0.,1.6/px,1.-abs(edgeOn)))*smoothstep(.7,2.4,px);
    }
    // The light around it: fire below, blue above.
    c+=mix(ember,gold,.25)*min(.55,haze*1.15)*uAwake*.55;
    vec3 flame=mix(vec3(.62,.8,1.),blue,smoothstep(0.,.4,maneUp));
    flame=mix(flame,vec3(.3,.16,.75),smoothstep(.5,1.,maneUp));
    float live=(1.-smoothstep(${LINKS - 6}.,${LINKS - 1}.,maneAt))*(.3+.7*smoothstep(.5,5.,maneAt))*(.5+.5*smoothstep(.2,.6,maneZ))*uAwake;
    c=mix(c,skin,solid*uAwake);
    shade=mix(shade,1.,solid*uAwake);
    c+=vec3(1.,.46,.13)*surf*(.7+.8*grain)*hot*uAwake;
    c+=flame*mane*smoothstep(0.,.14,maneUp+.05)*live;
    shade=max(shade,.45*mane*live);
    // The head, in lengths of its own neck.
    vec4 root=uBody[0];
    vec2 fwd=uHead.xy;
    vec2 o=p-root.xy;
    vec2 q=vec2(dot(o,fwd),dot(o,vec2(-fwd.y,fwd.x))/uHead.z)/max(root.z*1.3,1e-4);
    // Just large enough for the horns, the whiskers and the glow of the eye.
    // It goes under together with the neck, by the same rule.
    float above=(1.-smoothstep(.5,.62,root.w))*(1.-smoothstep(-.012,.012,level))>.5?0.:uAwake;
    if(root.z>0. && above>0. && abs(q.x+.25)<3.5 && abs(q.y-.25)<2.4){
      float s=1./(root.z*uFrame.y);
      // A short, deep head: the snout is no longer than the skull.
      float x=q.x*(q.x>0.?1.32:1.),y=q.y;
      float top=.98+.24*exp(-sq((x-1.)*1.9))-.62*smoothstep(1.1,2.5,x)+.13*exp(-sq((x-3.35)*3.4))-.35*smoothstep(3.3,3.9,x);
      float lip=-.16+.09*sin(x*2.3)-.04*x;
      float jaw=-.98+.5*smoothstep(.2,2.6,x)+.16*smoothstep(2.6,3.4,x);
      float nose=sqrt(max(0.,1.-sq(max(0.,x-2.7)/1.15)));
      float skull=min(min(min(top*nose-y,y-lip),x+.9),(3.78-x)*.8);
      float chin=min(min(lip-.035-y,y-jaw*sqrt(max(0.,1.-sq(max(0.,x-2.4)/1.05)))),min(x+.9,(3.4-x)*.8));
      float head=max(skull,chin);
      // Horns and the spines of the cheek sweep back over the neck.
      vec2 h1=horn(q,vec2(.45,.95),vec2(-.9,1.75),vec2(-2.9,2.05),.2);
      vec2 h2=horn(q,vec2(.2,.5),vec2(-.75,.95),vec2(-1.9,1.),.17);
      vec2 h3=horn(q,vec2(.3,-.5),vec2(-.5,-1.),vec2(-1.5,-1.35),.15);
      float ridge=min(h1.x,min(h2.x,h3.x));
      float at=h1.x<=ridge?h1.y:(h2.x<=ridge?h2.y:h3.y);
      vec3 bone=mix(vec3(.03,.024,.045),vec3(1.,.5,.13),smoothstep(.45,1.,at))+blue*.25*(1.-smoothstep(-.12,-.03,-ridge-.15));
      float hs=1.-smoothstep(-s,s,ridge);
      c=mix(c,bone+vec3(.3,.2,.3)*smoothstep(.0,.1,-ridge)*.35,hs*above);
      shade=mix(shade,1.,hs*above);
      // It grows out of the neck, without a seam.
      float on=smoothstep(-s,s,head)*smoothstep(-.9,.15,x);
      // The scales of the neck run out over the cheek. The snout is one smooth plate.
      vec2 g=q*vec2(-2.3,2.6);
      g.y+=.5*mod(floor(g.x),2.);
      vec2 gc=floor(g),gf=vec2(fract(g.x),fract(g.y)-.5);
      float ge=length(gf*vec2(.78,1.));
      if(ge>.56){gc+=vec2(1.,gf.y>0.?.5:-.5);ge=length((gf-vec2(1.,gf.y>0.?.5:-.5))*vec2(.78,1.));}
      float gid=fract(sin(dot(gc,vec2(39.3,11.1)))*43758.55);
      float crack=smoothstep(.42,.54,ge)*smoothstep(8.,40.,root.z*uFrame.y)*(1.-smoothstep(.1,1.3,q.x));
      float lightUp=smoothstep(-.6,1.1,y);
      vec3 face=vec3(.02,.016,.03)+vec3(.05,.04,.07)*mix(gid,.4+.5*air(q*.09).r,smoothstep(.1,1.3,q.x));
      face+=mix(vec3(.5,.24,.3),blue,.45)*lightUp*(.2+.2*gid*(1.-smoothstep(.1,1.3,q.x)))*(1.-crack);
      face+=blue*exp(-abs(top*nose-y)*9.)*.55;
      face+=mix(ember,gold,.4*gid)*crack*(1.-smoothstep(-.3,.75,y))*(.4+.3*(1.-smoothstep(-.6,1.4,-x)));
      // The line of the mouth glows from inside, and so does the breath in its nose.
      face+=gold*exp(-abs(y-lip+.018)*24.)*smoothstep(.5,1.1,x)*1.1;
      face+=gold*exp(-dot((vec2(x,y)-vec2(3.2,.27))*vec2(5.,9.),(vec2(x,y)-vec2(3.2,.27))*vec2(5.,9.)))*(.8+.4*sin(t*1.7));
      // A heavy brow over one calm eye.
      vec2 e=q-vec2(.98,.42);
      e=vec2(e.x*.96+e.y*.28,e.y*.96-e.x*.28);
      float open=uHead.w;
      float almond=.25*open*(1.-sq(e.x/.42))-abs(e.y);
      // The upper lid hangs over it.
      almond=min(almond,.12*open-.12*e.x-e.y);
      float socket=exp(-dot(e*vec2(1.7,2.6),e*vec2(1.7,2.6))*2.);
      face*=1.-.75*socket;
      face+=blue*socket*.3*open;
      float eye=smoothstep(-s,s*2.,almond)*step(abs(e.x),.42);
      float iris=length(e*vec2(1.,.9));
      vec3 orb=mix(pale,blue,smoothstep(.05,.24,iris))*(1.-.75*smoothstep(.18,.32,iris));
      // A wide, soft pupil that follows the pilot.
      vec2 aim=e-uLook*vec2(.14,.06);
      orb*=.06+.94*smoothstep(.095,.14,length(aim*vec2(1.35,.8)));
      orb+=vec3(1.)*exp(-dot(e-vec2(.07,.08),e-vec2(.07,.08))*900.);
      face=mix(face,orb,eye);
      face+=vec3(.5,.35,.4)*exp(-abs(e.y-.3*(1.-.6*sq(e.x/.5)))*22.)*step(abs(e.x),.6)*.35;
      c=mix(c,face,on*above);
      shade=mix(shade,1.,on*above);
      // Two long whiskers of light trail from its lip.
      for(int k=0;k<2;k++){
        float side=float(k);
        float back=2.9-x;
        float wave=mix(.05,-.32,side)-(.1+.28*side)*back+.05*back*back+.24*sin(back*1.05-t*(1.5+.3*side)+side*2.)*smoothstep(0.,2.5,back);
        float hair=exp(-abs(y-wave)/(.035+s))*smoothstep(0.,.25,back)*(1.-smoothstep(3.6,6.4,back));
        c+=mix(gold,pale,.4)*hair*.8*above;
      }
      c+=blue*exp(-dot(e,e)*1.3)*.16*open*above;
    }
  }
  // Premultiplied: shade is what it covers, and colour beyond that is light added to the sky.
  gl_FragColor=vec4(c,clamp(shade,0.,1.))*uShow;
}`);
