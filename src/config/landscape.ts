import { trails } from './trails.ts';
import { shaderSource } from './shaderSource.ts';

export const landscape = shaderSource(`
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 outTexCoord;
uniform float uCovered;
uniform float uSweep;
uniform float uResponse;
uniform float uCave;
uniform vec4 uTrail; // wonder intensity, world, memory, longitude
uniform vec3 uWeather; // entry haze, rainbow, eruption
uniform vec4 uClimate; // clock, longitude, weather intensity, restoration
uniform vec4 uLight;  // daylight, twilight, sun position, aspect
uniform vec4 uView;

uniform sampler2D uGrotto;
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
  float day=uLight.x, dusk=uLight.y;
  vec2 d=(vec2(uv.x,1.-uv.y)-vec2(uLight.z,0.27+0.27*dusk))*vec2(uLight.w,1.);
  float haze=(.10+.51*dusk)*day/(1.+dot(d,d)*52.);

  sky+=mix(vec3(1.,.86,.68),vec3(1.,.46,.17),dusk)*
       haze*(.45+dot(sky,vec3(.27,.58,.15)));
  if(uTrail.x>0.){
    float world=uTrail.y, awake=uTrail.z, t=uClimate.x;
    vec2 at=vec2(uv.x*uLight.w+uTrail.w*(world==WORLD_SHOAL?.5:.00054),uv.y);
    float grain=air(at*.73).r;
    vec3 c=sky;
    if(world==WORLD_GARDEN){
      // A curtain of falling spray parts around the newly opened harbour.
      float x=(uv.x-.5)*uLight.w;
      // Travel chooses which falls can open. Lift from a thermal alone
      // does not change uResponse, which follows pilot altitude.
      float rise=smoothstep(.32,.68,uResponse);
      float dive=step(1.,awake)*(1.-smoothstep(.05,.29,uResponse));
      float orchard=max(0.,awake-1.)*rise;
      float gap=.13+.21*(1.-uResponse)+.32*dive+.21*orchard;
      // The spray anticipates the same rising columns as LocalForces.
      float shaft=sin((uTrail.w-${((trails.garden.span[0] + trails.garden.span[1]) / 2).toFixed(1)})/245.);
      c+=vec3(.09,.19,.24)*shaft*shaft*grain*exp(-abs(x)*5.);
      float veil=smoothstep(.03,.18,abs(x)-gap+grain*.07);
      float bank=smoothstep(.21,.81,uv.y+grain*.32-.21*rise);
      vec3 cloud=mix(vec3(.12,.25,.41),vec3(.8,.92,1.),day);
      c=mix(c,cloud,(.08+.48*rise)*(.26+.74*grain)*bank*(1.-orchard)*(1.-dive));
      float spray=air(vec2(at.x*3.7,uv.y*.21-t*.087)).r;
      float rising=shaft*shaft*exp(-abs(x)*7.);
      spray=mix(spray,air(vec2(at.x*3.7,uv.y*.21+t*.12)).r,rising);
      float foam=smoothstep(.3,.83,spray)*(.34+.66*grain);
      c=mix(c,mix(vec3(.31,.52,.9),vec3(.5,.91,1.),day)*(.46+spray),veil*(.11+.53*foam)*(.35+.65*day)*(1.-dive));
      // Reveal the old arches in the dive, then pick out the foliage
      // with slanting sunlight at the far fall. Keep midnight moonlit.
      float vault=exp(-9.*abs(p.y-.61));
      c+=vec3(.08,.19,.28)*vault*dive*(1.-c);
      float fruit=smoothstep(.04,.34,sky.r-sky.b);
      float ray=air(vec2(p.x*3.1-p.y*.68,.17-t*.009)).g;
      c+=mix(vec3(.23,.44,.74),vec3(1.,.72,.29),day)*orchard*(fruit+.7*ray*ray)*(.25+.47*vault)*(1.-c);
      float root=.96-.08*grain-.07*sin(at.x*14.);
      float vine=pow(.5+.5*cos(at.x*90.+grain*9.+sin(uv.y*17.)),16.);
      float canopy=smoothstep(root-.03,root+.04,uv.y+vine*.16);
      c=mix(c,c*vec3(.34,.72,.44)+grain*vec3(.14,.28,.13),canopy*(1.-uResponse)*.71);
    }
    if(uCave>.5 && world!=WORLD_SHOAL){
      float lip=.81+.055*sin(at.x*11.)+.087*sin(at.x*3.1)+grain*.21;
      vec3 mineral=world==WORLD_EMBERS?vec3(1.,.28,.04):vec3(.25,.87,1.);
      c*=.74+.19*awake;
      c=mix(c,vec3(.025,.046,.09)+mineral*grain*.18,smoothstep(lip-.025,lip,uv.y));
      c+=mineral*(grain+.18)*.72*exp(-25.*abs(uv.y-lip));
      if(world==WORLD_EMBERS)c+=mineral*(1.-awake*.83)*uWeather.z*pow(1.-uv.y,2.)*1.6;
    }
    if(world==WORLD_CHOIR){
      // A brief, fine streak above the crystals follows the last played note.
      if(t>0. && uResponse>.01){
        float trail=uv.x-(.84-.5*(1.-uResponse));
        float line=abs(uv.y-.18+.24*(uv.x-.5));
        c+=vec3(.44,.8,1.)*exp(-line*330.-abs(trail)*12.)*uResponse;
      }
      float crystal=pow(.5+.5*cos(at.x*48.+grain*3.),5.);
      c+=vec3(.11,.7,1.)*crystal*max(awake,uResponse)*.36*smoothstep(.35,.91,uv.y);
    }
    if(world==WORLD_SHOAL){
      // A level horizon, with shallow parallax on the far shore. Refract the
      // image through the two lips of water and disturb only the lake below.
      float pos=clamp(.5+uTrail.w*.41,.05,.95);
      vec2 lake=vec2(uv.x*uView.x+pos*(1.-uView.x),uv.y*uView.y+.012);
      float ripples=1.-smoothstep(.19,.28,lake.y);
      float sheet=4.*uTrail.x*(1.-uTrail.x);
      vec2 flow=air(lake*vec2(5.,.36)+vec2(0.,t*.38)).rg-.5;
      lake+=flow*.049*sheet;
      lake.x+=ripples*.009*sin(lake.y*417.+t*2.+4.*grain);
      vec3 rock=texture2D(uGrotto,clamp(lake,.001,.999)).rgb;
      float lit=smoothstep(.71,1.,awake);
      float note=exp(-abs(lake.x-pos)*19.);
      float frost=smoothstep(.14,.66,rock.b-rock.r);
      c=rock*mix(vec3(.48,.62,.82),vec3(.99,1.,1.04),lit);
      c+=frost*vec3(.24,.65,.79)*note*(.22+.73*(1.-uResponse));
      c+=lit*vec3(.41,.21,.08)*smoothstep(.35,.91,rock.b)*(.68+.32*sin(t+lake.x*17.));
      c+=sheet*(.26+flow.r*.39)*vec3(.34,.92,.79);
      c+=vec3(.08,.52,.33)*frost*note*(.3+grain)*smoothstep(.12,.82,abs(uTrail.w));
    }
    if(world==WORLD_WINDOWS) {
      float mist=grain*(1.-uResponse)*smoothstep(.24,.62,uv.y);
      c=mix(c,vec3(.21,.24,.39),mist*.34);
      float windows=smoothstep(.15,.55,c.r)*smoothstep(.15,.54,c.b);
      float lastLight=exp(-19.*abs((uv.x-.5)*uLight.w+(.35-uResponse*.46)+grain*.1));
      c*=.52+.39*awake;
      c+=vec3(.67,.37,.09)*lastLight*(.42+.41*grain);
      c+=vec3(.62,.54,.88)*windows*(.12+awake*.48+.23*uResponse);
    }
    if(world==WORLD_SUNS) {
      float gold=smoothstep(.35,1.,dot(c,vec3(.5,.4,.1)));
      c+=vec3(.63,.24,.065)*gold*dusk;
    }
    if(world==WORLD_SAILS){
      float part=1.-smoothstep(.0,.23,abs(uv.x-uResponse));
      c*=1.-.24*(1.-part)*uClimate.z*grain;
      float reflection=exp(-35.*abs(uv.y-.44-.1*grain+.07*sin(at.x*6.)));
      c+=vec3(.85,.52,.14)*reflection*(.12+uResponse)*(.33+.67*day)*(.68+.32*cos(at.x*10.-uTrail.w*.009));
    }
    if(world==WORLD_BEACON){
      float dust=air(vec2(at.x*.7-t*.15,uv.y*1.7+grain*.1)).r;
      c=mix(c,vec3(.94,.56,.27),(.09+.45*dust)*(1.-max(awake,uResponse)));
    }
    if(world==WORLD_CLOCK){
      float train=smoothstep(.5,.91,uResponse)*smoothstep(.36,.88,c.r);
      c+=vec3(.22,.14,.05)*train*grain;
      float brass=smoothstep(.15,.55,c.r-c.b);
      c+=vec3(.32,.23,.09)*brass*uResponse*(1.-c);
    }
    if(world==WORLD_DAWN){
      // Warm only the sunlit edges already present in the painting.
      float gold=smoothstep(.15,.55,c.r-c.b);
      c+=gold*c*(1.-clamp(c,0.,1.))*vec3(.48,.28,.10)*(.35+.65*uClimate.w)*uResponse;
      float harbour=floor(p.x*12.)/12.;
      float reply=1.-smoothstep(.0,.18,abs(harbour-uResponse));
      c+=vec3(.36,.21,.08)*gold*reply*(.24+.76*uClimate.w)*(1.-c);
    }
    if(world==WORLD_NURSERY||world==WORLD_MIGRATION){
      float lane=abs(uv.x-.5)*uLight.w;
      float shaft=sin(14.*at.x+uv.y*4.+sin(at.x*4.+t*.42));
      float bloom=exp(-11.*abs(lane-.28*uResponse-.13*grain));
      if(world==WORLD_MIGRATION){
        bloom*=.5+.5*shaft;
        c+=vec3(.09,.17,.19)*uResponse*exp(-lane*6.)*smoothstep(.2,.8,grain);
      }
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
