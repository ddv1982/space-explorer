import { trails } from './trails.ts';
import { aureliaSky } from './aurelia.ts';
import { embersSky } from './embers.ts';
import { shoalsSky } from './shoals.ts';
import { geology } from './geology.ts';
import { shaderSource } from './shaderSource.ts';

const centre = ([a, b]: readonly number[]) => ((a + b) / 2).toFixed(1);

export const landscape = shaderSource(`
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
#ifndef PLANET
#define PLANET uTrail.y
#endif
varying vec2 outTexCoord;
uniform float uCovered;
uniform float uSweep;
uniform float uResponse;
uniform float uCave;
uniform vec4 uRig; // projected bridge fixture, mirror x or balance, reply time or accepted notes
uniform vec4 uTrail; // wonder intensity, world, memory, longitude
uniform vec3 uWeather; // entry haze, rainbow, eruption
uniform vec4 uClimate; // clock, longitude, weather intensity, restoration
uniform vec4 uLight;  // daylight, twilight, sun position, aspect
uniform vec3 uSunset;
uniform vec4 uView;

uniform sampler2D uInterior;
uniform float uCanyon;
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
  float haze=(.10+.51*dusk)*day*(1.-.78*uClimate.z)/(1.+dot(d,d)*52.);
  float luminance=dot(sky,vec3(.27,.58,.15));
  float veil=1.-smoothstep(.48,.91,luminance);
  vec3 rays=mix(vec3(1.,.86,.68),uSunset,dusk);
  if(PLANET==WORLD_DAWN){
    rays=vec3(1.,.73,.26);
    haze*=1.52;
  }
  sky+=rays*haze*(.45+luminance)*(.24+.76*veil);
  if(uTrail.x>0.){
    float world=PLANET, awake=uTrail.z, t=uClimate.x;
    vec2 at=vec2(uv.x*uLight.w+uTrail.w*(world==WORLD_SHOAL?.5:.00054),uv.y);
    float grain=air(at*.73).r;
    vec3 c=sky;
    float reveal=uTrail.x;
    if(world==WORLD_GARDEN){
      ${aureliaSky}
    }
    if(uCave>.5 && world!=WORLD_SHOAL && world!=WORLD_EMBERS){
      float lip=.81+.055*sin(at.x*11.)+.087*sin(at.x*3.1)+grain*.21;
      vec3 mineral=vec3(.25,.87,1.);
      c*=.74+.19*awake;
      c=mix(c,vec3(.025,.046,.09)+mineral*grain*.18,smoothstep(lip-.025,lip,uv.y));
      c+=mineral*(grain+.18)*.72*exp(-25.*abs(uv.y-lip));
    }
    if(world==WORLD_CHOIR){
      // Accepted low, high, middle. The three peaks share the positions
      // of the painted spires. Neither airtime nor a saved discovery counts.
      float chord=0.;
      if(uRig.w>=1.)chord+=exp(-length((p-vec2(.495,.58))*vec2(57.,24.)));
      if(uRig.w>=2.)chord+=exp(-length((p-vec2(.568,.59))*vec2(63.,20.)));
      if(uRig.w>=3.)chord+=exp(-length((p-vec2(.535,.668))*vec2(62.,12.)));
      float facet=smoothstep(.22,.6,sky.b)*smoothstep(.01,.19,sky.b-sky.g);
      c+=vec3(.39,.72,1.)*chord*(.26+.63*facet)*(1.-.7*c);
    }
    if(world==WORLD_SHOAL){
      // A level horizon, with shallow parallax on the far shore. Refract the
      // image through the two lips of water and disturb only the lake below.
      float pos=clamp(.5+uTrail.w*.41,.05,.95);
      vec2 lake=vec2(uv.x*uView.x+pos*(1.-uView.x),uv.y*uView.y+.012);
      float ripples=1.-smoothstep(.19,.28,lake.y);
      // A curtain of falling spray moves across the lens from the bank
      // ahead. Keep the sky and grotto separate outside that narrow curtain.
      vec2 flow=air(lake*vec2(5.,.36)+vec2(0.,t*.38)).rg-.5;
      float bank=(.5-uv.x)*sign(uTrail.w);
      float edge=(uTrail.x-.5)*1.58+bank+.065*flow.x;
      reveal=smoothstep(-.105,.105,edge);
      float sheet=1.-smoothstep(.0,.245,abs(edge));
      lake+=flow*.016*sheet;
      lake.x+=ripples*.009*sin(lake.y*417.+t*2.+4.*grain);
      vec3 rock=texture2D(uInterior,clamp(lake,.001,.999)).rgb;
      float lit=smoothstep(.71,1.,awake);
      float note=exp(-abs(lake.x-pos)*19.);
      float frost=smoothstep(.14,.66,rock.b-rock.r);
      // Only the crystals keep their own light at night. The roof and
      // shafts receive cool skylight instead of the full noon painting.
      float facets=frost*smoothstep(.57,.98,rock.b);
      vec3 moon=rock*vec3(.27,.53,.73)+facets*vec3(.06,.17,.19);
      c=mix(moon*(.68+.32*lit),rock*mix(vec3(.48,.62,.82),vec3(.99,1.,1.04),lit),day);
      c+=frost*vec3(.24,.65,.79)*note*(.22+.73*(1.-uResponse))*(1.-.84*(1.-day)*c);
      // Collect the moonlight on the brightest blue faces, leaving the roof dark.
      c+=vec3(.38,.56,.14)*facets*smoothstep(.55,.88,rock.g)*(1.-day);
      c+=lit*mix(vec3(.01,.08,.07),vec3(.41,.21,.08),day)*smoothstep(.35,.91,rock.b)*(.68+.32*sin(t+lake.x*17.));
      vec3 mist=mix(vec3(.08,.31,.48),vec3(.52,.87,.94),day);
      float spray=sheet*(.8+.28*flow.r+.16*flow.g);
      sky=mix(sky,mist,spray);
      c=mix(c,mist,spray);
      c+=vec3(.08,.52,.33)*frost*note*(.3+grain)*smoothstep(.12,.82,abs(uTrail.w));
      vec3 excess=max(c-.87,0.);
      c-=(1.-day)*excess*(1.-1./(1.+6.*excess));
    }
    if(world==WORLD_WINDOWS) {
      float mist=grain*(1.-uResponse)*smoothstep(.24,.62,uv.y);
      c=mix(c,vec3(.21,.24,.39),mist*.34);
      // Small groups of lancets sit within the dark masonry itself.
      // Cruise in the float band and one row draws the neighbours out.
      vec2 block=p*vec2(98.,28.);
      float blockId=floor(block.x/5.)+floor(block.y)*7.;
      float on=smoothstep(.0,.24,uResponse-.73*fract(17.31*sin(blockId)));
      vec2 pane=abs(fract(block)-.5);
      float arch=1.-smoothstep(.13,.21,pane.x+.56*max(0.,pane.y-.11));
      arch*=1.-smoothstep(.22,.33,pane.y);
      float stone=(1.-smoothstep(.075,.23,sky.b))*smoothstep(.29,.48,p.y)*(1.-smoothstep(.68,.77,p.y));
      float home=step(.24,fract(block.x*.2))*step(.27,fract(9.7*sin(floor(block.x)*2.1+blockId)));
      c*=.77+.16*awake;
      c+=vec3(1.,.72,.38)*stone*home*on*(.08+.73*arch);
    }
    if(world==WORLD_SUNS) {
      float gold=smoothstep(.35,1.,dot(c,vec3(.5,.4,.1)));
      c+=uSunset*gold*dusk*.39*(1.-c);
    }
    if(world==WORLD_SAILS){
      // The raised collector darkens the lower workshops. Its reflected
      // light picks out the gold leaf overhead on the opposite side.
      float azimuth=uLight.z-.5;
      float pitch=uResponse*azimuth;
      float path=(uTrail.w-${centre(trails.sails.span)})*.00031;
      float crosswind=p.x-.49-path+pitch*.45+(.58-p.y)*azimuth;
      float shade=1.-smoothstep(.056,.17,abs(crosswind)+.029*(grain-.5));
      float valley=1.-smoothstep(.51,.68,p.y+.029*grain);
      float gold=smoothstep(.15,.55,sky.r-sky.b);
      float under=shade*valley*(.3+.7*uResponse);
      c*=1.-under*(.55+.18*day)*(1.-.7*gold);
      // The glassworkers' windows stay warm as each workshop falls into shade.
      float windows=gold*smoothstep(.22,.62,sky.g);
      c+=vec3(.69,.31,.05)*windows*under*(1.-c);
      float seam=p.x-.49+.31*path-.49*(p.y-.65)-pitch*.32;
      float sunlit=exp(-19.*abs(seam))*gold*uResponse;
      c+=vec3(.69,.46,.13)*sunlit*(.35+.65*day)*(1.-c);
      // Follow a single reflection over the ribs into the physical sail.
      // The endpoint is the same on the return trip, even after braking.
      if(uRig.w>0.){
        float open=t==0.?1.:smoothstep(.0,1.4,uRig.w);
        vec2 spot=vec2(mix(uRig.z,uRig.x,open),uRig.y+.119+.19*sin(3.14159*open));
        vec2 dist=(uv-spot)*vec2(uLight.w,1.);
        float rib=smoothstep(.036,.29,sky.r-sky.b);
        float glint=exp(-19.*length(dist*vec2(1.,.64)));
        c+=vec3(1.,.71,.26)*glint*(.27+.63*rib)*(1.-.71*c);
      }
    }
    if(world==WORLD_BEACON){
      float dust=air(vec2(at.x*.7-t*.15,uv.y*1.7+grain*.1)).r;
      c=mix(c,vec3(.94,.56,.27),(.09+.45*dust)*(1.-max(awake,uResponse)));
    }
    if(world==WORLD_CLOCK){
      // One moving spoke casts a shadow down to the actual loaded deck.
      // Work in the painting's square pixels to keep a constant width.
      vec2 hub=vec2(.52,.624);
      vec2 arm=(uRig.xy*uView.xy+uView.zw-hub)*vec2(2.,1.);
      vec2 delta=(p-hub)*vec2(2.,1.);
      float along=clamp(dot(delta,arm)/max(.001,dot(arm,arm)),0.,1.);
      float weight=abs(uRig.z);
      float belt=length(delta-arm*along);
      float shade=1.-smoothstep(.018,.032,belt);
      vec2 axis=vec2(sin(uRig.z*1.3),-cos(uRig.z*1.3));
      float spoke=abs(dot(delta,vec2(axis.y,-axis.x)));
      float wheel=(1.-smoothstep(.015,.028,spoke))*(1.-smoothstep(.16,.18,length(delta)));
      c*=1.-max(wheel,shade)*(.12+.28*weight+.14*uResponse);
      c+=vec3(.26,.17,.045)*smoothstep(.17,.55,c.r-c.b)*uResponse*(1.-c);
    }
    if(world==WORLD_DAWN){
      // Through the valley the keeper follows the aircraft. Mist catches
      // the widening light, and the painted rivers shine through it.
      vec2 keeper=(p-vec2(.619,.645))*vec2(2.,1.);
      vec2 path=(uRig.xy*uView.xy+uView.zw-vec2(.619,.645))*vec2(2.,1.);
      float descent=1.-smoothstep(.0,1400.,abs(uTrail.w-${centre(trails.dawn.span)}));
      float reach=.19+.68*descent+.13*uResponse;
      float along=clamp(dot(keeper,path)/max(.001,dot(path,path)),0.,reach);
      float breadth=.009+(.013+.061*along)*reach;
      vec2 offset=keeper-along*path;
      float beam=exp(-dot(offset,offset)/(breadth*breadth));
      float glow=exp(-length(keeper)*48./reach);
      float mist=air(vec2(p.x*1.6,p.y*3.+t*.008)).r;
      float valley=1.-smoothstep(.49,.65,p.y+.035*(mist-.5));
      float thread=smoothstep(.16,.66,c.r-c.b);
      float shade=valley*(.24+.52*descent)*(1.-.57*beam)*(1.-.61*smoothstep(.53,.91,c.g));
      c*=mix(vec3(1.),vec3(.17,.21,.45),shade);
      vec3 gold=vec3(1.,.53,.14);
      c+=gold*(glow*.52+beam*(.055+.135*mist+.46*thread))*(1.-c);
      // A few points of light climb out of the mist on the exposed banks.
      vec2 bank=vec2(p.x*1.1,p.y*2.8-.026*t);
      float lights=air(bank+mist*.008).b;
      c+=gold*lights*beam*valley*(.34+.42*mist);
      // The east keeper answers even on the first flight. Each restored
      // port lights one more aperture on alternating sides of the arch.
      if(uRig.w>0.){
        float age=t==0.?6.:uRig.w;
        float lens=exp(-length(keeper)*29.);
        float flash=exp(-abs(keeper.y-.13*keeper.x)*195.-abs(keeper.x)*7.);
        float lit=smoothstep(.0,.26,age);
        c+=vec3(1.,.77,.4)*lit*(1.1*lens+.59*flash)*(1.-.78*c);
        float dx=abs(p.x-.5);
        float slot=clamp(floor((dx-.14)/.047),0.,6.);
        float port=2.*slot+2.-step(.5,p.x);
        float reply=smoothstep(.0,.27,age-port*.34)*step(port,uClimate.w*14.+.1);
        vec2 windowAt=vec2(2.*(dx-.1635-.047*slot),p.y-.584-.84*dx*dx);
        c+=vec3(1.,.84,.5)*reply*exp(-length(windowAt*vec2(1.,.68))*82.);
      }
    }
    if(world==WORLD_NURSERY||world==WORLD_MIGRATION){
      float lane=abs(uv.x-.5)*uLight.w;
      float shaft=sin(14.*at.x+uv.y*4.+sin(at.x*4.+t*.42));
      float bloom=exp(-11.*abs(lane-.28*uResponse-.13*grain));
      if(world==WORLD_MIGRATION){
        bloom*=.5+.5*shaft;
        c=mix(c,vec3(.49,.94,.81),.36*uResponse*exp(-lane*3.)*smoothstep(.26,.68,uv.y)*veil);
      }else{
        // Only the raised reef darkens. Water and the hull keep their values.
        c*=1.-.22*uResponse*smoothstep(.48,.57,p.y)*(1.-smoothstep(.69,.88,p.y));
        bloom*=.36;
      }
      vec3 scatter=world==WORLD_MIGRATION?vec3(.09,.49,.39):vec3(.53,.19,.24);
      c+=scatter*bloom*uResponse*(.52+.48*grain)*(1.-.8*c);
      c+=mix(vec3(.12,.22,.52),scatter,day)*pow(.5+.5*shaft,5.)*uv.y*(.25+.38*awake)*(.24+.76*veil);
    }
    ${geology}
    sky=mix(sky,c,reveal);
  }
  ${embersSky}
  ${shoalsSky}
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
    if(PLANET==WORLD_EMBERS||PLANET==WORLD_BEACON)tint*=vec3(1.32,.71,.52);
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
    float echo=air(vec2(p.x*1.75,PLANET*.117)).r;
    float answer=smoothstep(.05,.4,uSweep)*(1.-smoothstep(.4,.8,uSweep));
    sky+=vec3(1.,.75,.38)*answer*sqrt(echo)*(.12+.46*edges);
    sky+=vec3(.11,.62,.7)*(edges*.34+wave)*sweep;
  }
  // Compress only the brightest shafts and glints, leaving dark colours intact.
  vec3 peak=max(sky-.88,0.);
  gl_FragColor=vec4(sky-peak+peak/(1.+7.*peak),1.);
}
`);
