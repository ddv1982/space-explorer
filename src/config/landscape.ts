import { shaderSource } from './shaderSource.ts';

export const landscape = shaderSource(`
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 outTexCoord;
uniform float uTunnel;
uniform float uCovered;
uniform float uSweep;
uniform float uResponse;
uniform float uCave;
uniform vec4 uTrail; // wonder intensity, world, memory, longitude
uniform vec3 uWeather; // entry haze, rainbow, eruption
uniform vec4 uClimate; // clock, longitude, weather intensity, restoration
uniform vec4 uLight;  // daylight, twilight, sun position, aspect
uniform vec4 uView;

uniform sampler2D uAir;
uniform sampler2D uDome;
vec3 air(vec2 p){
  return texture2D(uAir,(vec2(.5,297.5)+vec2(511.,-255.)*fract(p))/vec2(512.,298.)).rgb;
}

void main(){
  vec2 uv=outTexCoord;
  if(1.-uv.y>uCovered){gl_FragColor=vec4(0.,0.,0.,1.);return;}
  vec2 p=uv*uView.xy+uView.zw;
  vec3 sky=texture2D(uDome,vec2(uv.x,p.y)).rgb;
  if(uWeather.y>0.){
    float arc=length((vec2(p.x,1.-p.y)-vec2(.55,.65))*vec2(2.,1.));
    vec3 spectral=1.-smoothstep(vec3(.001),vec3(.014),abs(arc-vec3(.505,.495,.485)));
    sky+=spectral*uLight.x*uWeather.y*.51;
  }
  if (uTunnel>0.) {
    // Layered basalt follows the vehicle, independent of the ambient clock.
    vec2 wall=vec2(uv.x*uLight.w,uv.y);
    vec3 gleam=mix(vec3(.21,.83,1.),vec3(1.,.43,.12),float(uTrail.y==WORLD_EMBERS));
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
  float haze=(.10+.51*dusk)*day/(1.+dot(d,d)*52.);

  sky+=mix(vec3(1.,.86,.68),vec3(1.,.46,.17),dusk)*
       haze*(.45+dot(sky,vec3(.27,.58,.15)));
  if(uTrail.x>0.){
    float world=uTrail.y, awake=uTrail.z, t=uClimate.x;
    vec2 at=vec2(uv.x*uLight.w+uTrail.w*.00054,uv.y);
    float grain=air(at*.73).r;
    vec3 c=sky;
    if(world==WORLD_SHOAL || world==WORLD_GARDEN){
      // A curtain of falling spray parts around the newly opened harbour.
      float x=(uv.x-.5)*uLight.w;
      bool falls=world==WORLD_SHOAL;
      float gap=falls?.06+.32*uResponse:.15+.21*(1.-uResponse);
      float veil=smoothstep(.03,.18,abs(x)-gap+grain*.07);
      float spray=air(vec2(at.x*3.7,uv.y*.21+t*(falls?.095:-.087))).r;
      float foam=smoothstep(.3,.83,spray)*(.34+.66*grain);
      c=mix(c,mix(vec3(.31,.52,.9),vec3(.5,.91,1.),day)*(.46+spray),veil*(.06+.45*foam)*(.35+.65*day));
      if(!falls){
        float root=.96-.08*grain-.07*sin(at.x*14.);
        float vine=pow(.5+.5*cos(at.x*90.+grain*9.+sin(uv.y*17.)),16.);
        float canopy=smoothstep(root-.03,root+.04,uv.y+vine*.16);
        c=mix(c,c*vec3(.34,.72,.44)+grain*vec3(.14,.28,.13),canopy*(1.-uResponse)*.71);
      }
    }
    if(uCave>.5){
      float lip=.81+.055*sin(at.x*11.)+.087*sin(at.x*3.1)+grain*.21;
      vec3 mineral=world==WORLD_EMBERS?vec3(1.,.28,.04):vec3(.25,.87,1.);
      c*=.74+.19*awake;
      c=mix(c,vec3(.025,.046,.09)+mineral*grain*.18,smoothstep(lip-.025,lip,uv.y));
      c+=mineral*(grain+.18)*.72*exp(-25.*abs(uv.y-lip));
      if(world==WORLD_EMBERS)c+=mineral*(1.-awake*.83)*uWeather.z*pow(1.-uv.y,2.)*1.6;
    }
    if(world==WORLD_SHOAL || world==WORLD_CHOIR){
      float crystal=pow(.5+.5*cos(at.x*48.+grain*3.),5.);
      c+=vec3(.11,.7,1.)*crystal*max(awake,uResponse)*.36*smoothstep(.35,.91,uv.y);
      if(world==WORLD_SHOAL){
        // The ridge parts the spray. The bell lights successive facets in the vault.
        float column=(at.x+.065*uv.y)*11.;
        float cell=floor(column), facet=fract(column)-.5;
        float depth=.09+.16*fract(sin(cell*31.7)*193.);
        float edge=.94-depth+.26*abs(facet)+.07*grain;
        float echo=.5+.5*sin(cell*1.4+t*1.6+uv.y*4.);
        float light=smoothstep(.34,1.,awake)*smoothstep(edge-.008,edge+.004,uv.y);
        vec3 quartz=mix(vec3(.06,.18,.38),vec3(.29,.8,.98),.27+.38*step(.01,facet)+grain*.29);
        c=mix(c,quartz*(.62+.49*echo),light*.68);
        c+=vec3(.33,.9,1.)*light*exp(-48.*abs(uv.y-edge))*echo;
      }
    }
    if(world==WORLD_WINDOWS) {
      float windows=smoothstep(.15,.55,c.r)*smoothstep(.15,.54,c.b);
      float lastLight=exp(-19.*abs((uv.x-.5)*uLight.w+(.35-uResponse*.46)+grain*.1));
      c*=.52+.39*awake;
      c+=vec3(.67,.37,.09)*lastLight*(.42+.41*grain);
      c+=vec3(.62,.54,.88)*windows*(.12+awake*.48);
    }
    if(world==WORLD_SUNS) {
      float gold=smoothstep(.35,1.,dot(c,vec3(.5,.4,.1)));
      c+=vec3(.63,.24,.065)*gold*dusk;
    }
    if(world==WORLD_SAILS){
      float reflection=exp(-35.*abs(uv.y-.44-.1*grain+.07*sin(at.x*6.)));
      c+=vec3(.85,.52,.14)*reflection*uResponse*(.33+.67*day);
    }
    if(world==WORLD_BEACON){
      float dust=air(vec2(at.x*.7-t*.15,uv.y*1.7+grain*.1)).r;
      c=mix(c,vec3(.94,.56,.27),(.09+.45*dust)*(1.-max(awake,uResponse)));
    }
    if(world==WORLD_DAWN){
      // Warm only the sunlit edges already present in the painting.
      float gold=smoothstep(.15,.55,c.r-c.b);
      c+=gold*c*(1.-clamp(c,0.,1.))*vec3(.48,.28,.10)*(.35+.65*uClimate.w)*uResponse;
    }
    if(world==WORLD_NURSERY||world==WORLD_MIGRATION){
      float lane=abs(uv.x-.5)*uLight.w;
      float shaft=sin(14.*at.x+uv.y*4.+sin(at.x*4.+t*.42));
      float bloom=exp(-11.*abs(lane-.28*uResponse-.13*grain));
      c+=vec3(.09,.49,.39)*bloom*uResponse*(.52+.48*grain);
      c+=mix(vec3(.12,.22,.52),vec3(.12,.48,.38),day)*pow(.5+.5*shaft,5.)*uv.y*(.25+.38*awake);
    }
    sky=mix(sky,c,uTrail.x);
  }
  if(uWeather.x>0.){
    // A curved limb gives way to two cloud decks at different depths.
    float entry=uWeather.x;
    float horizon=.33+.22*entry+.095*d.x*d.x;
    float altitude=uv.y-horizon;
    float light=1./(1.+abs(altitude)*41.);
    vec2 at=vec2(d.x,uv.y);
    float t=1.-entry;
    vec2 flow=air(at*.48+vec2(.17*t,.28*t)).rg;
    float cloud=air(at*vec2(.55,.93)-vec2(.33*t,.51*t)+flow*.16).r;
    float wisps=air(at*vec2(1.3,1.81)+vec2(.37*t,.74*t)+.21*flow).g;
    vec3 tint=mix(vec3(.12,.22,.38),vec3(.75,.88,1.),day);
    if(uTrail.y==WORLD_EMBERS||uTrail.y==WORLD_BEACON)tint*=vec3(1.32,.71,.52);
    vec3 space=vec3(.004,.01,.036)+light*tint*.8;
    space+=smoothstep(.84,1.,air(at*2.7).b)*.62;
    vec3 band=mix(.26*sky,tint,smoothstep(.22,.96,cloud*.81+wisps*.47));
    band+=light*vec3(.55,.75,1.);
    vec3 entrySky=mix(band,space,smoothstep(-.02,.024,altitude)*smoothstep(.65,.95,entry));
    sky=mix(sky,entrySky,smoothstep(.0,.68,entry+.25*(cloud-.5)*entry));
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
  // Compress only the brightest shafts and glints, leaving dark colours intact.
  vec3 peak=max(sky-.88,0.);
  gl_FragColor=vec4(sky-peak+peak/(1.+7.*peak),1.);
}
`);
