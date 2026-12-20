// Part of SurfaceRock. Work in road units below the actual sampled surface,
// keeping reflected sky, wake and fractures on the upper skin of the ice.
export const leviathanGround = `
float shelf=max(1.-smoothstep(1220.,1800.,abs(p.x-7950.)),1.-smoothstep(1170.,1420.,abs(p.x-15500.)));
// Leave the date line and the family channel in the original reflected water,
// including at the widest camera setting.
shelf*=smoothstep(0.,510.,abs(uLamp.x-11100.)-1620.)*(1.-smoothstep(16800.,17300.,uLamp.x));
if(shelf>0. && depth<305.){
  float daylight=.36+.64*uDay.z;
  // The interior is solid ice. Cross the grain with a static fracture
  // field so the wave train is visible only in the thin surface film.
  vec2 fault=vec2(p.x-.49*p.y,p.y+.35*p.x)*.0021;
  float crystal=texture2D(uStone,abs(fract(fault)*2.-1.)).r;
  float clear=smoothstep(7490.,7820.,p.x+127.*(grain-.5)+49.*(crystal-.5));
  float shell=1.-smoothstep(3.,21.+13.*grain,depth*clear);
  vec3 frost=mix(vec3(.09,.32,.61),vec3(.84,.99,1.),.76*grain+.31*crystal);
  if(clear<1.){
    // The snow follows the road, but the tilted blocks fracture in world
    // space and meet the sea at its own level, not parallel to the slope.
    float cut=p.x-.18*p.y+43.*abs(fract((p.y+.41*p.x)/135.)-.5)+14.*crystal+8.*grain;
    float slab=cut/79.+1.68*abs(fract((cut+.16*p.y)/323.)-.5)+.46*abs(fract((cut-.39*p.y)/125.)-.5);
    float seed=fract(floor(slab)*.618);
    float side=fract(slab);
    float joint=1.-smoothstep(.008,.054,min(side,1.-side));
    float lip=depth-4.-12.*seed-26.*(grain-.5)-8.*abs(side-.37)+6.*joint;
    float toe=p.y+15.*(grain-.5)+8.*seed;
    float blue=.39*seed+.17*side+.69*grain+.34*(crystal-.5)-.39*smoothstep(9.,146.,depth);
    vec3 face=mix(vec3(.018,.12,.43),vec3(.38,.91,1.),clamp(blue,0.,1.));
    face+=vec3(.24,.41,.53)*smoothstep(.84,.99,side)*(.42+crystal);
    face*=1.-.30*joint-.23*(1.-smoothstep(0.,6.,abs(lip-3.)));
    face=mix(face,vec3(.69,.85,.98)+.24*(grain-.37),1.-smoothstep(-2.,2.,lip));
    face+=vec3(.26,.53,.74)*(1.-smoothstep(0.,3.,abs(toe)))*grain;
    frost=mix(face,frost,clear);
    shell*=1.-.82*(1.-clear)*smoothstep(-2.,31.,toe);
  }
  c=mix(c,frost*daylight,shelf*shell*(.99-.28*edge*edge));
  float glass=shelf*clear*smoothstep(5.,30.,depth);
  if(glass>0.){
    float camera=uPatch.z+.5*uPatch.x;
    float back=p.x-.67*camera;
    // Cold shafts widen into the blue, well behind the dark foreground weed.
    float beam=back-.37*depth+5.*grain+6.*sin(.24*uTime+.013*back);
    float bands=sin(.018*beam)+.34*sin(.052*beam)+.16*sin(.145*beam);
    float fog=smoothstep(12.,239.,depth+grain*21.+15.*bands);
    vec3 sea=mix(vec3(.025,.55,.69),vec3(.015,.071,.21),fog);
    float rays=smoothstep(.22,1.45,bands)*(1.-.57*fog);
    sea+=vec3(.22,.44,.37)*rays;
    sea*=.55+.45*uDay.z;

    // The head and forked tail never fit together in the view. A swept
    // dorsal rises out of the shoulder. The flukes follow a beat later.
    float pass=uIce.x;
    float shadow=0.;
    if(pass>0. && pass<1.){
      float a=outTexCoord.x-.5+3.1*(pass-.5);
      float beat=sin(9.*a-11.*pass);
      float line=depth-107.+14.*a+(.5-grain)*4.-beat*(6.+29.*smoothstep(.23,.86,a));
      float flank=sqrt(max(0.,1.-pow(max(0.,(-a-.37)*2.56),2.)))*53.*(1.-smoothstep(-.31,.76,a));
      float fin=a-.00145*max(0.,-line-41.);
      float dorsal=49.*smoothstep(-.18,.047,fin)*(1.-smoothstep(.046,.109,fin));
      float wing=54.*smoothstep(-.43,-.29,a-.002*line)*(1.-smoothstep(-.29,-.18,a-.002*line));
      float tail=smoothstep(.49,.84,a);
      float outline=min(line+flank+dorsal,flank+wing-line);
      outline=max(outline,10.+tail*(15.-9.*tail)-abs(abs(line)-tail*47.));
      outline=min(outline,min(a+.76,.77+.15*tail*abs(line)/64.-a)*620.);
      // Scattered light softens the penumbra, especially over the thin
      // flukes. The blue of the water still shows through the silhouette.
      float thin=smoothstep(.12,.95,a);
      shadow=smoothstep(-14.-4.*thin,14.,outline+6.*(crystal-.5))*uIce.y*(1.-.39*thin);
      vec3 shade=vec3(.009,.085,.219)*(.57+.43*uDay.z)*(.61+.51*grain+.39*rays);
      sea=mix(sea,shade+.115*sea,shadow);
    }

    // Dark foreground fronds stand out against the trailing blue meadow.
    for(int i=0;i<2;i++){
      float layer=float(i);
      float x=mix(back,p.x-.16*camera,layer);
      float width=16.+19.*layer;
      float sway=sin(x*.024+uTime*.65+depth*.045);
      float q=(x+(depth-185.)*(.09+.085*sway)+17.*sin(.017*x+depth*.009))/width;
      float id=floor(q);
      float seed=fract(id*.617*fract(id*.321));
      float tip=55.+40.*layer+31.*sin(.46*id+layer)+49.*seed;
      float dy=depth-tip;
      float bend=sin(dy*(.08+.063*seed)+seed*13.+.41*uTime);
      float dx=(fract(q)-.5+(seed-.5)*.37)*width+2.7*bend;
      float blade=abs(dx)-(.97+.67*bend)*(1.45+2.35*layer)*smoothstep(-2.,27.,dy);
      float leaf=(1.-smoothstep(-.8,1.5,blade))*smoothstep(-2.,4.,dy);
      vec3 weed=mix(vec3(.018,.28,.35),vec3(.008,.04,.096),layer);
      sea=mix(sea,weed*(1.-.84*shadow),leaf*(.65+.29*layer-.15*seed));
      float spark=1./(1.+.42*dx*dx+.23*dy*dy);
      sea+=mix(vec3(.12,.54,.88),vec3(.35,.99,.69),layer)*spark*(.87+.28*sway)*smoothstep(.22,.57,seed)*(1.-.85*shadow);
    }

    // A distant shoal travels freely between the shafts. Nearer fry rise
    // towards the lamp and dart apart in opposite directions on thrust.
    for(int i=0;i<4;i++){
      float row=float(i);
      bool close=i>=2;
      float gather=uIce.z;
      float spread=1.-gather;
      float signX=i==0 || i==2 ? -1. : 1.;
      float offset=close ? p.x-uIce.w-signX*spread*144. : p.x-.48*camera;
      float size=close ? 1.18 : .74;
      float drift=close ? 14.*sin(.93*uTime+row) : signX*27.*uTime;
      float lane=offset+row*23.-drift;
      float q=lane/(39.*size);
      float id=floor(q);
      float seed=fract((id+row*13.)*.791*fract(.414*id));
      float dy=close ? 29.+(row-2.)*19.+spread*(54.+29.*seed) : 76.+19.*row+21.*sin(.011*lane+row);
      float y=(depth-dy)/size-20.*seed-4.*sin(uTime*2.+id);
      float x=((fract(q)-.5)*39.+11.*(seed-.5))*signX;
      float group=close ? gather*(1.-smoothstep(61.,141.,abs(offset))) : .83*smoothstep(-.31,.7,cos(.013*lane));
      float tail=smoothstep(4.,10.,-x);
      y+=tail*1.6*sin(id+uTime*8.)+.11*x;
      float body=abs(y)-3.42+.041*(x-2.)*(x-2.);
      float fork=max(abs(abs(y)+.39*(x+6.))-1.3,abs(x+9.)-3.7);
      float fin=1.-smoothstep(-.6,.9,min(body,fork));
      vec3 scale=mix(vec3(.015,.093,.19),vec3(.58,.98,.92),1.-smoothstep(-2.,1.4,y));
      sea=mix(sea,scale*(.78+.22*seed),fin*group*uIce.y*(1.-.78*shadow));
    }

    c=mix(c,sea,glass*(.86+.11*shadow));
  }
  // The passing shoulder stresses the sheet. Two angular faults race
  // out from the hull and branch, fading after the tail passes.
  float stress=smoothstep(.12,.45,uIce.x)*(1.-smoothstep(.66,.98,uIce.x))*uIce.y;
  if(stress>0. && depth<69.){
    float span=abs(p.x-uLamp.x);
    float dx=p.x+6.*grain-8.*abs(fract(p.x/73.)-.5);
    float slit=depth-6.-25.*abs(fract(p.x/237.)-.5)-14.*abs(fract(dx/38.)-.5);
    float fork=abs(mod(dx,104.)-47.-1.48*slit);
    float fault=min(abs(slit),max(fork,max(-slit,slit-19.)));
    float ink=smoothstep(.0,53.,stress*342.-span)*clear*shelf;
    c*=1.-.55*ink*(1.-smoothstep(1.,3.,fault));
    c+=vec3(.43,.88,.97)*ink*(1.-smoothstep(.0,1.56,fault));
  }
}
`;
