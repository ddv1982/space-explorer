#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 outTexCoord;
uniform float uTunnel;
uniform float uCovered;
uniform float uSweep;
uniform float uCave;
uniform vec4 uTrail; // side trail intensity, world, memory, longitude
uniform vec4 uWeather; // entry haze, rainbow, eruption, repair
uniform vec4 uClimate; // clock, longitude, weather intensity, restoration
uniform vec4 uLight;  // daylight, twilight, sun position, aspect
uniform vec4 uView;

uniform sampler2D uAir;
uniform sampler2D uDome;
vec3 air(vec2 p){
  return texture2D(uAir,(vec2(.5,255.5)+vec2(511.,-255.)*fract(p))/vec2(512.,256.)).rgb;
}

vec3 landscape(vec2 p) {
  float t=uClimate.x, day=uLight.x, world=uTrail.y;
  float depth=p.y-.56;
  vec3 view=texture2D(uDome,vec2(p.x,1.-p.y/.75)).rgb;
  if(world==4. || world==6. || world==10. || world==13. || world==14.) {
    // Layer the valley in front of the footings so nothing ends in midair.
    if(p.y<.395)return view;
    vec3 dust=world==6.?vec3(.78,.32,.11):world==13.?vec3(.17,.57,.53):vec3(.35,.29,.49);
    if(world==14.)dust=vec3(.86,.43,.22);
    for(int i=0;i<2;i++){
      float layer=float(i);
      float x=p.x*(.72+.21*layer)+uClimate.y*(2.+layer)-t*(.013+.011*layer);
      vec2 n=air(vec2(x,.16+.53*layer)).rg;
      float edge=.537+.065*layer-.112*(n.r-.3)-.037*n.g;
      float z=p.y-edge;
      float vapour=air(vec2(x*1.35,p.y*5.+.012*t)).g;
      vec3 bank=dust*(.24+.73*day)*(.37+.64*vapour+.32*n.g);
      bank+=vec3(.71,.64,.49)*exp(-44.*abs(z))*day*.35;
      float fade=world==6.?.005:.056;
      view=mix(view,bank*(1.-layer*.46),smoothstep(-fade,fade,z));
    }
    return view;
  }
  if(depth<=0.)return view;
  vec2 waves=air(vec2(p.x-t*.017,1.46*log(.08+depth)+.075*t)).rg;
  float swell=waves.x*2.-1.+.42*sin(p.x*64.-t*.73+p.y*28.);
  float chop=sin(p.y*636.+11.*waves.g+t*1.87+swell*3.);
  float slope=(.035*swell+.007*chop)*smoothstep(0.,.04,depth);
  vec2 uv=vec2(p.x+.16*slope,1.-(.56-depth+slope)/.75);
  vec3 reflection=texture2D(uDome,clamp(uv,0.,1.)).rgb;

  vec3 deep=mix(vec3(.005,.021,.063),vec3(.018,.245,.31),day);
  float crest=smoothstep(.48,.81,waves.g+.11*chop);
  vec3 colour=mix(reflection,deep,clamp(.24+1.23*depth+.17*swell,0.,1.));
  colour+=reflection*crest*.37+vec3(.07,.17,.19)*crest*(.33+.67*day);
  if(world==3.)colour=mix(colour,vec3(1.,.26,.06),(.38+.45*crest)*(1.-uWeather.w*.77));
  if(world==2. || world==12.)colour+=vec3(.29,.57,.97)*crest*.15;
  if(uClimate.z>.01){
    vec2 at=p*vec2(79.,117.);
    vec2 jitter=fract(air(floor(at)/71.).rg*53.);
    float age=fract(t*1.8+jitter.x);
    float drop=(1.-age)*(1.-smoothstep(.01,.055,abs(length(fract(at)-.26-.48*jitter)-age*.26)));
    colour+=vec3(.39,.67,.91)*drop*uClimate.z*.48;
  }
  return mix(colour,deep*.28,smoothstep(.06,.32,depth));
}

void main(){
  vec2 uv=outTexCoord;
  if(1.-uv.y>uCovered){gl_FragColor=vec4(0.,0.,0.,1.);return;}
  vec2 p=uv*uView.xy+uView.zw;
  vec3 sky=landscape(vec2(uv.x,1.-p.y));
  if(uWeather.y>0.){
    float arc=length((vec2(p.x,1.-p.y)-vec2(.55,.65))*vec2(2.,1.));
    vec3 spectral=1.-smoothstep(vec3(.001),vec3(.014),abs(arc-vec3(.505,.495,.485)));
    sky+=spectral*uLight.x*uWeather.y*.51;
  }
  if (uTunnel>0.) {
    // Layered basalt follows the vehicle, independent of the ambient clock.
    vec2 wall=vec2(uv.x*uLight.w,uv.y);
    vec3 gleam=mix(vec3(.21,.83,1.),vec3(1.,.43,.12),float(uTrail.y==3.));
    sky*=.47;
    for(int i=0;i<3;i++){
      float layer=float(i);
      vec2 at=wall*(.73+.19*layer)+vec2(uTunnel*(.00045+.00042*layer),layer*.27);
      float rock=air(at).r;
      float far=.54+.145*layer+.084*sin(at.x*10.)+.063*sin(at.x*17.+layer)+rock*.092;
      float edge=smoothstep(far-.008,far+.005,uv.y);
      vec3 stone=vec3(.11,.135,.18)*rock*(1.4-.31*layer);
      stone+=gleam*(.12+rock)*exp(-17.*abs(uv.y-far));
      sky=mix(sky,stone,edge);
    }
  }
  float day=uLight.x, dusk=uLight.y;
  vec2 d=(vec2(uv.x,1.-uv.y)-vec2(uLight.z,0.27+0.27*dusk))*vec2(uLight.w,1.);
  float haze=(.14+.66*dusk)*day/(1.+dot(d,d)*52.);

  sky+=mix(vec3(1.,.86,.68),vec3(1.,.46,.17),dusk)*
       haze*(.45+dot(sky,vec3(.27,.58,.15)));
  if(uTrail.x>0.){
    float world=uTrail.y, awake=uTrail.z, t=uClimate.x;
    vec2 at=vec2(uv.x*uLight.w+uTrail.w*.00054,uv.y);
    float grain=air(at*.73).r;
    vec3 c=sky;
    if(world==1. || world==11.){
      // A curtain of falling spray parts around the newly opened harbour.
      float x=(uv.x-.5)*uLight.w;
      float veil=smoothstep(.03,.16,abs(x)-awake*.33+grain*.07);
      float spray=air(vec2(at.x*2.7,uv.y*.19+t*.12)).r;
      c=mix(c,mix(vec3(.31,.52,.9),vec3(.5,.91,1.),day)*(.46+spray),veil*(.25+.53*spray)*(.35+.65*day));
    }
    if(uCave>.5){
      float lip=.81+.055*sin(at.x*11.)+.087*sin(at.x*3.1)+grain*.21;
      vec3 mineral=world==3.?vec3(1.,.28,.04):vec3(.25,.87,1.);
      c*=.43+.32*awake;
      c=mix(c,vec3(.025,.046,.09)+mineral*grain*.18,smoothstep(lip-.025,lip,uv.y));
      c+=mineral*(grain+.24)*exp(-25.*abs(uv.y-lip));
      if(world==3.)c+=mineral*(1.-awake*.83)*uWeather.z*pow(1.-uv.y,2.)*1.6;
    }
    if(world==8.) {
      float windows=smoothstep(.15,.55,c.r)*smoothstep(.15,.54,c.b);
      c*=.23+.6*awake;
      c+=vec3(.62,.54,.88)*windows*(.12+awake*.48);
    }
    if(world==12.) {
      float gold=smoothstep(.35,1.,dot(c,vec3(.5,.4,.1)));
      c+=vec3(.63,.24,.065)*gold*dusk;
    }
    if(world==6.) c=mix(c,vec3(.94,.56,.27),(.29+.27*grain)*(1.-awake));
    if(world==5.||world==13.||world==14.){
      float shaft=sin(14.*at.x+uv.y*4.+sin(at.x*4.+t*.42));
      c+=mix(vec3(.12,.22,.52),vec3(.12,.48,.38),day)*pow(.5+.5*shaft,5.)*uv.y*(.25+.38*awake);
    }
    sky=mix(sky,c,uTrail.x);
  }
  if(uWeather.x>0.){
    vec2 vapour=vec2(uv.x*uLight.w,uv.y+uWeather.x);
    float grain=air(.33*vapour).r;
    float cloud=.37+.29*grain+.21*sin(uv.x*11.+uv.y*8.+uWeather.x*9.)+.12*sin(uv.y*19.-uv.x*9.+sin(uv.x*42.));
    float haze=smoothstep(.04,1.,uWeather.x)*(.92-.44*uv.y+.2*grain);
    sky=mix(sky,mix(vec3(.13,.21,.33),vec3(.93,.79,.65),day*cloud),haze);
  }
  if(uSweep>0.){
    float sweep=mix(.42,.12,abs(uv.x-.5))*uSweep;
    float wave=1.-smoothstep(.0,.13,abs(uv.x-(1.-uSweep)*1.3+.15));
    float edges=abs(sky.r-sky.b)+abs(sky.g-sky.b);
    // A return pulse starts at the brightest part of this region.
    float echo=air(vec2(p.x*1.75,uTrail.y*.117)).r;
    float answer=smoothstep(.05,.4,uSweep)*(1.-smoothstep(.4,.8,uSweep));
    sky+=vec3(1.,.75,.38)*answer*sqrt(echo)*(.12+.46*edges);
    sky+=vec3(.11,.62,.7)*(edges*.34+wave)*sweep;
  }
  gl_FragColor=vec4(sky,1.);
}
