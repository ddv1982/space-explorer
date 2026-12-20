import { cyclones } from './cyclones.ts';
import { signals } from './recognition.ts';
import { shaderSource } from './shaderSource.ts';

// Author the shader tints from the same pigments as the flight.
function pigment(hue: number) {
  return 'vec3(' + [16, 8, 0].map((shift) => (((hue >> shift) & 255) / 255).toFixed(3)).join(',') + ')';
}

export const firmament = shaderSource(`
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 outTexCoord;
uniform sampler2D uAir;
uniform sampler2D uSky;
uniform sampler2D uNext;
uniform sampler2D uFlow;
uniform sampler2D uCyclone;
uniform vec2 uEye; // common centre during a regional dissolve
uniform vec2 uTurn; // inner and outer circulation
uniform float uMoment;
uniform vec4 uLife; // gust, wetness, return visit, wonder proximity
uniform vec4 uEffects; // incident light, eruption or lighthouse, repair, lightning
uniform float uEclipse;
uniform vec4 uSun; // daylight, twilight, sun x, lightning x in plate coordinates
uniform vec3 uFill;
uniform vec3 uRim;
uniform vec3 uSunset;
uniform vec4 uClimate; // clock, longitude, weather intensity, restoration
uniform vec4 uWorld; // world, region, transition, fine detail
uniform vec4 uView;
uniform vec4 uWater; // swell per bound painting, channel speed, rain

float sq(float x){return x*x;}
vec3 air(vec2 p){
  return texture2D(uAir,(vec2(.5,297.5)+vec2(511.,-255.)*fract(p))/vec2(512.,298.)).rgb;
}

// The skyline, shore and reflected light paths share one row per view.
// Both sides of a crossing are lit independently before the dissolve.
vec3 profile(float x,float row){
  return texture2D(uAir,vec2(.5+511.*x,41.5-(uWorld.x-1.)*3.-row)/vec2(512.,298.)).rgb;
}
vec3 paint(sampler2D art,vec2 p){
  return texture2D(art,clamp(vec2(p.x,1.-p.y),.0006,.9994)).rgb;
}

vec2 turn(vec2 p,float a){
  float c=cos(a),s=sin(a);
  return mat2(c,s,-s,c)*p;
}
// Rotate only the completed cloud discs, behind the same ridge in the
// sky and the lake. The sampler is bound across regional dissolves.
vec3 cloudAt(vec2 d,float row){
  return texture2D(uCyclone,vec2(.5,.75-.5*row)+d*vec2(.5,-.25)).rgb;
}
vec3 weatherArt(sampler2D art,vec2 q,float row,float ridge){
  vec3 original=paint(art,q);
  if(uWorld.x!=WORLD_LEVIATHAN||row>1.||uClimate.x==0.||q.y>=ridge)return original;
  vec2 radius=row==0.?vec2(${cyclones[0].width},${cyclones[0].height}):vec2(${cyclones[1].width},${cyclones[1].height});
  vec2 d=(q-uEye)/radius;
  float r=length(d);
  if(r>=1.)return original;
  // Keep the taller clouds round on quarter turns. Ease back to the
  // disc coordinates at the rim so the sample stays within the plate.
  float stretch=row==0.?1.:1.+.37*(1.-smoothstep(.40,.98,r));
  vec2 body=vec2(stretch,1.);
  vec3 clouds=cloudAt(turn(d*body,uTurn.y)/body,row);
  // The tight eye is nearly round. Correct the foreshortening of the
  // broad arms before turning it, so it never stretches on a quarter turn.
  if(r<.28){
    vec2 aspect=vec2(1.72,1.);
    vec2 core=turn(d*aspect,uTurn.x)/aspect;
    clouds=mix(cloudAt(core,row),clouds,smoothstep(.11,.28,r));
  }
  // Distant spray softens the transition below the spiral. Feather
  // the storm itself before clipping it against the fixed skyline.
  float bank=row==0.?smoothstep(.20,.35,q.y):smoothstep(.37,.53,q.y);
  float mask=(1.-smoothstep(.75,1.,r))*smoothstep(.004,.064,ridge-q.y)*(1.-bank);
  if(row==0.)mask*=1.-smoothstep(.60,.71,q.x)*smoothstep(.03,.18,q.y);
  else mask*=smoothstep(.07,.23,q.x);
  return mix(original,clouds,mask*smoothstep(0.,1.5,uClimate.x));
}

vec3 current(vec3 c,vec2 q,vec3 stream,float t,float day,float storm,float shade){
  float w=uWorld.x;
  vec3 mist=mix(uFill,mix(vec3(1.),uRim,.23),day);
  if(stream.r>.006){
    // Path length is premultiplied by coverage. The offline map accounts
    // for acceleration over each lip and for bends along lava channels.
    float travel=stream.g/stream.r;
    float phase=travel-uWater.z*t;
    vec2 vein=air(vec2(q.x*5.,phase*1.7)).rg;
    float curl=.5+.5*sin(phase*96.+vein.r*4.+q.x*117.);
    float flux=.55*vein.r+.32*vein.g+.28*curl;
    if(w==WORLD_EMBERS || w==WORLD_CLOCK || w==WORLD_SAILS || w==WORLD_GRAVITY || w==WORLD_DAWN){
      vec3 heat=w==WORLD_EMBERS?mix(uRim,uSunset,smoothstep(.57,.97,flux)):uRim;
      float power=w==WORLD_EMBERS?(1.+uEffects.y)*(1.-.84*uEffects.z):.73+.37*uEffects.z;
      if(w==WORLD_EMBERS){
        // A darker crust breaks up the incandescent centre of the flow.
        c*=1.-.26*stream.r*(1.-vein.g);
        power*=.52+.58*stream.r;
        float crack=1.-smoothstep(.0,.046,abs(vein.g+.16*vein.r-.61));
        c+=heat*crack*stream.r*(.14+.27*uEffects.y);
      }
      c+=heat*power*stream.r*smoothstep(.42,.98,flux);
    }else{
      // Dark filaments matter even in white water. Keep the rock visible
      // between streams and feather the outside instead of drawing a sheet.
      float fibre=air(vec2(12.*q.x+.036*vein.g,phase*.63)).g;
      float fall=stream.r*smoothstep(.05,.62,c.b+c.g);
      fall*=.55+.45*smoothstep(.0,.041,travel);
      float impact=smoothstep(.75,1.,travel)*fall;
      c+=mist*impact*(.08+.21*vein.r)*(.6+.4*day);
      c*=1.-fall*(.07+.24*(1.-fibre));
      c+=mist*fall*(.34+.16*storm)*smoothstep(.21,.98,flux*.72+fibre*.5);
    }
  }
  if(stream.b>.0){
    float gust=.025*t+.035*uLife.x+.06*storm*sin(.43*t+q.x*8.);
    vec2 spray=air(vec2(q.x*3.1-gust,q.y*3.8+.075*t)).rg;
    float drift=smoothstep(.23,.86,spray.r+.33*spray.g);
    vec3 vapour=w==WORLD_EMBERS?vec3(1.,.32,.08):w==WORLD_BEACON?vec3(.88,.52,.24):mist;
    vapour*=mix(vec3(1.),vec3(1.18,.88,.69),uSun.y*day);
    // Mist follows the authored spray masks. Sunset catches the thin
    // edge of a plume while a passing cloud takes the light off it.
    if(w==WORLD_SHOAL||w==WORLD_GARDEN){
      float scatter=day*(1.-shade)*(.4+.6*uSun.y);
      vapour+=vec3(.34,.22,.11)*scatter*smoothstep(.22,.62,drift);
    }
    c=mix(c,vapour,stream.b*drift*(.17+.13*storm));
  }
  return c;
}

vec3 region(sampler2D art,vec2 q,float row,float swell){
  float t=uClimate.x,storm=uClimate.z,w=uWorld.x;
  float day=uSun.x,dusk=uSun.y;
  vec3 horizon=profile(q.x,row);
  float sky=1.-smoothstep(horizon.r-.073,horizon.r+.002,q.y);
  vec2 panel=clamp(vec2(q.x,1.-q.y),vec2(.5/512.,.5/256.),1.-vec2(.5/512.,.5/256.));
  panel=vec2(panel.x*.5,(panel.y+2.-row)/3.);
  vec3 field=(texture2D(uFlow,panel).rgb*255.-128.)/126.;
  vec3 stream=texture2D(uFlow,panel+vec2(.5,0.)).rgb;
  float sea=max(0.,-field.b),glow=max(0.,field.b);
  vec2 wind=vec2(t*.012-uClimate.y,-.003*t);
  vec2 weather=air(q*vec2(.93,.78)-wind+row*.27).rg;
  float shade=smoothstep(.4,.76,weather.r+.19*weather.g);
  vec2 uv=q;
  float wave=0., crest=0., foam=0.;
  if(sea>.0){
    // Compress the ripples towards the horizon and leave the bank fixed.
    // Two crossing fronts carry small glints over the much slower swell.
    float depth=max(.0,q.y-horizon.g);
    float perspective=log(1.+depth*8.);
    vec2 waves=air(vec2(q.x-.007*t,perspective+.027*t)).rg;
    float roll=sin(39.*q.x+21.*perspective-.34*t+waves.r*3.);
    float ripple=sin(117.*perspective-23.*q.x+.83*t+waves.g*6.+roll);
    float reach=smoothstep(.0,.14,depth);
    wave=swell*(.34+.66*reach)*(.57*ripple+.75*roll+waves.r-.5);
    crest=smoothstep(.56,.92,waves.g+.22*ripple)*swell;
    uv+=sea*vec2(.00085*roll*swell,.0025*wave);
    if(w!=WORLD_EMBERS){
      float wash=sin(398.*depth-3.1*t+waves.g*5.);
      foam=(stream.b+.12)*(1.-smoothstep(.012,.065,depth))*smoothstep(-.2,.96,wash);
    }
  }
  if(w==WORLD_EMBERS){
    float heat=max(stream.r,max(glow,stream.b))*(.6+.6*uEffects.y);
    uv.x+=.0015*heat*sin(143.*q.y+weather.g*7.-4.7*t);
  }
  if((w==WORLD_SHOAL||w==WORLD_GARDEN)&&sea==0.){
    float leaves=smoothstep(.035,.18,field.b)*(1.-sky)*(1.-stream.r);
    uv.x+=leaves*weather.g*(.0012*sin(1.6*t+q.y*42.)-.004*uLife.x);
  }
  vec3 base=weatherArt(art,uv,row,horizon.r);
  float brightness=dot(base,vec3(.27,.58,.15));
  // Restore colour in midtones; snow, stars and volcanic highlights keep their hue.
  float vivid=w==WORLD_DAWN?.035:w==WORLD_LEVIATHAN||w==WORLD_SUNS?.065:.105;
  base=max(vec3(0.),base+(base-brightness)*vivid*(1.-brightness));

  // Split skylight from direct light. Keep the wash off white ice and
  // pearl, and let low sun catch the bright faces before the shadows.
  float face=smoothstep(.13,.81,brightness);
  float pale=smoothstep(.54,.97,brightness);
  vec3 fill=mix(vec3(.18,.34,.63),uFill,.68);
  vec3 sunset=uSunset+vec3(.13,.09,.13);
  vec3 lit=base*mix(vec3(1.),sunset,dusk*(.39+.42*face));
  lit+=base*(uRim-.55)*(.15-.1*pale);
  lit*=mix(vec3(1.),.66+.6*fill,(.24+.52*storm)*shade*(1.-.7*face));
  vec3 moon=vec3(.006,.009,.023)+fill*(.047+.93*brightness);
  if(w==WORLD_EMBERS){
    float basalt=(1.-sky)*(1.-smoothstep(.06,.32,base.r-base.b));
    lit*=mix(vec3(1.),vec3(.77,.71,.86),basalt);
    moon*=1.-.32*basalt;
  }
  // The flow map extends beyond the lantern. Keep its luminous centre
  // on the painted lens, leaving the supporting arch visible at night.
  if(w==WORLD_SHOAL && row==0.)glow*=mix(smoothstep(.35,.8,brightness),1.,day);
  // The clock's broad mask spans open sky between the spokes. Light
  // the existing brass, not the space swept out by the wheel.
  if(w==WORLD_CLOCK && row==0.)glow*=.46*smoothstep(.35,.76,brightness);
  if(w==WORLD_DAWN && row==0.)glow*=.19+.23*day;
  if(w==WORLD_CHOIR)glow*=smoothstep(.34,.78,brightness);
  // Wind and glow share a map. Contain the light in the hangar mouth
  // and high islands without turning a whole dust column into a lantern.
  if(w==WORLD_BEACON)glow*=mix(.24*smoothstep(.35,.8,brightness),1.,day);
  if(w==WORLD_MIGRATION)glow*=mix(.48,1.,day);
  // Keep the coral pigment, but narrow the light cast by the colony
  // before the restoration and reveal passes add their own illumination.
  float lantern=glow;
  // Pale cloud banks are illuminated, not emitters. Let coloured glass
  // and dark cutouts keep the full range of the local light masks.
  float chroma=max(base.r,max(base.g,base.b))-min(base.r,min(base.g,base.b));
  float diffuse=pale*(1.-smoothstep(.035,.31,chroma))*(1.-stream.r);
  if(w==WORLD_SUNS || w==WORLD_MIGRATION)diffuse=max(diffuse,pale*(1.-.68*chroma));
  glow*=1.-.78*diffuse;
  if(w==WORLD_NURSERY)glow*=mix(row==2.?.3:.84,1.,day);
  float emissive=glow*.78+sky*.24;
  if(w==WORLD_NURSERY)glow*=mix(.56,1.,day);
  if(w==WORLD_EMBERS)emissive+=smoothstep(.26,.65,base.r-base.b);
  if(w==WORLD_CLOCK || w==WORLD_WINDOWS || w==WORLD_SAILS)emissive+=smoothstep(.43,.88,brightness)*.66;
  // Aurora comes from the green pigment. Pale spray and cloud need a
  // separate, much dimmer response, especially around the eastern gate.
  if(w==WORLD_SHOAL){
    float green=smoothstep(.09,.49,base.g-base.r);
    emissive+=sky*(.42*green-.1*(1.-green));
  }
  vec3 night=moon+base*min(.89,emissive);
  if(w==WORLD_SUNS){
    // Fade Ilyra's solar discs into the cloud deck after sunset. The
    // adjacent prism tower and island lights remain luminous all night.
    float solar=row==0.?smoothstep(.38,.47,q.x):row==1.?smoothstep(.55,.61,q.x):smoothstep(.028,.062,abs(q.x-.51));
    solar*=smoothstep(.0,.14,q.y)*(1.-smoothstep(.49,.54,q.y));
    // Keep cloud detail across the discs by grading luminance continuously.
    night=mix(night,moon*(.66+.22*weather.r),solar);
    glow*=mix(1.,day,solar);
  }
  vec3 c=mix(night,lit,day);
  c*=mix(uEffects.x,1.,sky)*(1.-(.055+.19*storm)*shade);
  vec3 sun=mix(mix(vec3(1.),uSunset,w==WORLD_DAWN?.44:.14),sunset,dusk);
  float beam=air(vec2(q.x*2.7+(q.x-uSun.z)*q.y*.77-wind.x,.17+row*.23)).r;
  float scatter=(.054+.105*dusk+.034*storm)*day*(1.-shade)*smoothstep(.0,.37,q.y);
  c+=sun*scatter*(smoothstep(.46,.79,beam)+.31*smoothstep(.63,.78,beam))*(1.-.84*diffuse);
  if(uEclipse>0.){
    float shadow=smoothstep(.0,.48,uEclipse*1.6-abs(q.x-uSun.z));
    c+=shadow*glow*vec3(.52,.38,.16);
    c*=1.-shadow*.14;
  }
  if(sky>.0){
    float cloud=smoothstep(.49-.14*storm,.83,weather.r+.19*weather.g);
    vec3 airlight=mix(.43*fill,mix(sun,fill,.56*storm)*(.47+.4*weather.g),day);
    c=mix(c,airlight,sky*cloud*(.09+.36*storm));
    // A trace of the next front stays on the far horizon. Its shape
    // follows the cloud mask so the painting keeps its open sky.
    float bank=sky*cloud*smoothstep(.0,.42,q.y)*(.07+.28*storm);
    if(w==WORLD_LEVIATHAN)
      c=mix(c,vec3(.68,.87,.96)*(.31+.69*day),bank*.86);
    if(w==WORLD_SUNS || w==WORLD_MIGRATION)
      c=mix(c,mix(fill,uRim,.38)*(.31+.69*day),bank);
    if(w==WORLD_BEACON || w==WORLD_EMBERS)
      c=mix(c,vec3(.84,.43,.20)*(.32+.68*day),bank);
    if(w==WORLD_CLOCK || w==WORLD_SAILS || w==WORLD_DAWN){
      float seam=1.-smoothstep(.0,.09,abs(weather.g-.52));
      c+=bank*seam*mix(vec3(.58,.78,1.),vec3(1.,.59,.18),step(WORLD_SAILS,w));
    }
    if(w==WORLD_CHOIR && t>0. && storm>.1){
      float age=fract(t*.13+row*.43);
      vec2 meteor=q-vec2(.82-age*.63,.11+.27*age);
      float tail=exp(-abs(meteor.y+meteor.x*.43)*520.)*exp(-abs(meteor.x)*18.);
      c+=sky*vec3(.65,.82,1.)*tail*storm*sq(sin(3.14159*age));
    }
    float stars=air(q+vec2(uClimate.y,w*.18)).b;
    c+=sky*(1.-day)*(1.-cloud)*sq(stars)*(.67+.28*sin(2.4*t+q.x*127.));
    if(w==WORLD_SHOAL || (w==WORLD_CHOIR && row==2.)){
      float ray=air(vec2(q.x*4.-t*.033,.2*q.y+.031*sin(7.*q.x+t*.46))).g;
      float curtain=.055+.44*sq(ray);
      if(w==WORLD_SHOAL)curtain*=mix(.45,1.,day);
      c+=base*sky*max(.0,base.g+base.b-base.r)*curtain*(1.-.44*day);
    }
  }
  if(dot(field.xy,field.xy)>.0001){
    // Moving light follows the local wind, including vortices. Masonry
    // and cliff edges stay fixed even in the middle of a storm.
    // Crossfade two bounded phases to avoid stretching at wind gradients
    // during long visits. The resetting sample always has zero weight.
    float scroll=fract(t*.16);
    vec2 at=q*vec2(1.27,1.04);
    vec2 speed=.3*field.xy;
    vec2 a=air(at-scroll*speed).rg;
    vec2 b=air(at-fract(scroll+.5)*speed).rg;
    vec2 mass=mix(b,a,1.-abs(2.*scroll-1.));
    float pulse=mass.r+.31*mass.g-.66;
    c+=length(field.xy)*pulse*(.51*c+.15*sun*(.19+.81*day));
  }
  if(w==WORLD_EMBERS && row<2.){
    vec2 vent=row==0.?vec2(.502,.376):vec2(.492,.296);
    float rise=vent.y-q.y;
    float dx=q.x-vent.x-.36*rise;
    float smoke=air(vec2(dx*3.-.042*t,q.y+.105*t)).g;
    float plume=smoothstep(0.,.07,rise)*(1.-smoothstep(.01,.06+.33*max(0.,rise),abs(dx+.055*(smoke-.5))));
    c=mix(c,vec3(.108,.065,.09)+vec3(1.,.27,.04)*exp(-11.*max(0.,rise))*(.4+uEffects.y),plume*smoke*.72);
    c+=vec3(1.,.39,.082)*uEffects.y*exp(-19.*abs(rise)-30.*abs(dx));
  }
  if(w==WORLD_SHOAL){
    // Pick up green along the painted aurora. The same rippling fold
    // breaks into spray and lake glints, leaving the cliffs untouched.
    float arc=.21+.08*sin(q.x*10.+weather.g)+.07*sin(5.*q.x);
    float ribbon=exp(-19.*abs(arc-q.y))*(.21+.79*weather.g);
    float path=exp(-14.*abs(q.x-.41-.09*sin(q.y*13.+wave*.47)));
    float green=smoothstep(.04,.31,base.g-base.r);
    float fold=sky*(ribbon+.43*green)+sea*(.18+.82*crest)*(path+.48*green);
    fold+=max(stream.r,stream.b)*(.21+.41*shade);
    c+=${pigment(signals.shoal.hue)}*fold*.12*(1.-.6*c);
    // Keep green structure in the luminous curtains, apart from the
    // lighthouse beam and the stars over the unlit portions of the sky.
    float band=row==2.?smoothstep(.04,.09,abs(q.x-.5)):0.;
    float lit=sky*(1.-day)*max(band*smoothstep(.35,.68,c.g),smoothstep(.04,.21,base.g-base.r));
    c=mix(c,c*vec3(.62,1.,.92)/(1.+.75*max(c.g-.52,0.)),lit);
  }
  if(w==WORLD_GARDEN && row<2.){
    // The broken aqueduct runs from the city across two islands. A
    // narrow blue rim stops at each end of the actual stone span.
    float path=row==0.?.392+.061*(q.x-.7):.415;
    float run=1.-smoothstep(.052,.073,abs(q.x-.736));
    if(row==1. && q.x<.5){
      path=.366;
      run=1.-smoothstep(.053,.081,abs(q.x-.192));
    }
    float seam=run*exp(-245.*abs(q.y-path));
    c+=${pigment(signals.garden.hue)}*(seam*(.48+.38*weather.g)+stream.r*.13);
  }
  if(w==WORLD_SHOAL && row==0.){
    vec2 d=q-vec2(.568,.336);
    // A held reply at the lantern, independent of the passing beam.
    float reply=exp(-19.*abs(d.x)-350.*abs(d.y+.055*d.x));
    c+=vec3(1.,.61,.21)*uEffects.y*reply*(1.-clamp(c,0.,1.));
    float sweep=sin(.72*t);
    float along=d.x*sweep-d.y*.24;
    float lens=exp(-length(d*vec2(2.,1.))*52.);
    c+=vec3(1.,.55,.14)*lens*(.24+.69*(1.-day)+.27*uEffects.y)*(1.-.72*c);
    float reflection=exp(-abs(d.x+.005*wave)*76.)*sea*(.07+.42*crest);
    c+=vec3(1.,.63,.24)*reflection*(1.-day)*(1.-.7*c);
    c+=vec3(1.,.84,.49)*smoothstep(.0,.02,along)*exp(-6.*abs(d.x)-108.*abs(d.y+.24*d.x*sweep))*(.31+.51*uEffects.z);
  }
  float glint=.5+.5*sin(1.7*t-q.x*19.+weather.g*2.);
  float power=.16+.5*glint+.38*uEffects.z+.21*uClimate.w;
  if(w==WORLD_NURSERY||w==WORLD_CHOIR||w==WORLD_WINDOWS)power+=.23*(1.-day);
  if(w==WORLD_DAWN)power*=.72;
  // At dusk restored settlements answer along the painted windows and channels.
  // Leave the sky and the painted sun discs alone.
  float awake=max(uEffects.z,uClimate.w);
  float settled=awake*(1.-sky)*(1.-day*.85);
  vec3 lampColour=mix(base,uRim*brightness,.31);
  if(w==WORLD_SHOAL && row==0.)lampColour=mix(base,uSunset*brightness,.49);
  c+=lampColour*glow*(power+settled*(.28+.32*glint))*(1.-.55*base);
  if(uEffects.z>.0 && (w==WORLD_BEACON || w==WORLD_GRAVITY || w==WORLD_MIGRATION)){
    // The survey repairs reveal shelter lights, crystal seams and warm
    // updrafts even in still mode, where the weather clock stays at zero.
    float seam=exp(-48.*abs(weather.g-.55));
    vec3 signal=w==WORLD_BEACON?vec3(1.,.51,.18):w==WORLD_GRAVITY?vec3(.56,.36,1.):vec3(.22,.93,.67);
    c+=signal*(.21*seam+.24)*max(stream.b,abs(field.x));
  }
  if(sea>.0){
    if(w==WORLD_EMBERS){
      c+=sea*crest*vec3(.29,.066,.01)*(.5+uEffects.y);
    }else{
      vec3 shine=mix(mix(fill,uRim,.48),sun,day);
      float path=horizon.b*(.18+.28*dusk)*(1.-.66*storm);
      // The troughs carry the local water colour. Only exposed crests
      // break into fine highlights, even with reflection sampling off.
      c*=mix(vec3(1.),.74+.34*fill,sea*(1.-min(crest,1.))*(.53+.31*storm));
      float glitter=smoothstep(.63,1.,crest)*(.26+.74*weather.g);
      c+=sea*glitter*(uRim*.14+shine*path)*(1.-.78*shade);
      c+=sea*shine*(crest*(.039+.15*brightness+path)+foam*(.16+.2*storm));
      c+=sea*crest*settled*horizon.b*vec3(.11,.18,.19);
      if(w==WORLD_NURSERY)c+=sea*crest*(1.-day)*vec3(.01,.12,.17);
      if(uWorld.w>.5){
        vec2 mirror=vec2(uv.x,2.*horizon.g-uv.y+.004*wave);
        vec3 reflection=weatherArt(art,mirror,row,horizon.r);
        reflection=mix(vec3(dot(reflection,vec3(.27,.58,.15))),reflection,day);
        c+=sea*reflection*(.045+.085*crest)*shine;
      }
      if(uWater.w>.5 && storm>.01){
        vec2 cell=q*vec2(79.,117.);
        vec2 jitter=fract(air(floor(cell)/71.).rg*53.);
        float age=fract(t*(.82+.37*jitter.y)+jitter.x);
        vec2 delta=fract(cell)-.29-.42*jitter;
        float drop=abs(length(delta*vec2(1.,1.8))-age*.26);
        c+=shine*sea*storm*(1.-age)*(1.-smoothstep(.01,.055,drop))*.43;
      }
    }
  }
  // The travelling response uses the painted emissive masks and shoreline
  // of this region. It cannot light the sky or drift off the artwork.
  if(uMoment<1.){
    float strength=smoothstep(.0,.32,uMoment)*(1.-smoothstep(.72,1.,uMoment));
    float sweep=smoothstep(.0,.21,1.3*uMoment-q.x);
    vec3 lamp=vec3(1.,.61,.21);
    // Lumen's wind field contains a luminous aurora. During a survey
    // let the sea answer without bleaching that sky a second time.
    float source=w==WORLD_SHOAL?0.:glow;
    if(w==WORLD_WINDOWS || w==WORLD_BEACON || w==WORLD_CLOCK || w==WORLD_EMBERS){
      source+=smoothstep(.56,.96,brightness)*(1.-sky)*(1.-sea)*.68;
    }else if(w==WORLD_SHOAL || w==WORLD_LEVIATHAN){
      float beat=.5+.5*cos(q.x*19.-uMoment*28.);
      source+=sea*(.06+.33*crest)*beat;
      lamp=w==WORLD_SHOAL?vec3(.69,.94,1.):vec3(.17,.79,1.);
    }else if(w==WORLD_CHOIR || w==WORLD_GRAVITY){
      sweep=.5+.5*cos(22.*q.x-34.*uMoment);
      lamp=vec3(.8,.52,1.);
    }else if(w==WORLD_NURSERY || w==WORLD_GARDEN || w==WORLD_MIGRATION){
      source+=stream.b*.52;
      lamp=vec3(.35,1.,.72);
    }else if(w==WORLD_SUNS || w==WORLD_SAILS){
      source+=sea*(.12+crest*.2)+abs(field.x)*.15;
      lamp=vec3(1.,.54,.33);
    }
    // The survey answers from the caldera, never from a painted storm cloud.
    if(w==WORLD_EMBERS)source*=(1.-sky)*smoothstep(.09,.48,base.r-base.b);
    if(w==WORLD_CLOCK && row==0.)source*=glow;
    if(w==WORLD_WINDOWS)source*=smoothstep(.26,.64,brightness);
    if(w==WORLD_DAWN)source*=(1.-sky)*smoothstep(.04,.31,base.r-base.b);
    c+=lamp*strength*sweep*source*(1.-clamp(c,0.,1.));
  }
  if(w==WORLD_LEVIATHAN && sea>0.){
    float haze=(1.-smoothstep(.0,.085,abs(q.y-horizon.g)))*weather.g;
    c+=sea*haze*vec3(.06,.13,.17)*(.32+.68*day)*(1.-shade*.6);
  }
  c=current(c,q,stream,t,day,storm,shade);
  // A break in the cloud moves over the foothills. The shore retains
  // a trace of silver after the cloud itself has passed.
  float ground=(1.-sea)*(1.-sky);
  float veil=(weather.g*.65+.35*shade)*ground*(1.-glow);
  c*=1.-veil*(.012+.075*storm)*day;
  c+=vec3(.032,.068,.11)*veil*uLife.y*smoothstep(.35,.8,brightness);
  if(w==WORLD_BEACON && row==0.){
    // Wind takes the sand off the ribs of the wreck. A distant crescent
    // rises behind the dunes on long visits. The skyline masks both tips.
    float sand=smoothstep(.16,.88,weather.r+.32*weather.g+.25*uLife.x);
    float hull=smoothstep(.28,.59,q.x)*(1.-smoothstep(.64,.81,q.y));
    c=mix(c,vec3(.87,.51,.27)*(.2+.8*day),hull*ground*sand*storm*.42);
    if(t>0. && sky>.0){
      float age=fract(t/126.);
      vec2 d=(q-vec2(.16+.48*age,.46-.31*sin(3.14159*age)))*vec2(2.,1.);
      float rim=(1.-smoothstep(.054,.057,length(d)))*smoothstep(.052,.059,length(d+vec2(.014,.007)));
      c+=vec3(.97,.73,.47)*rim*sky*(1.-shade)*sq(sin(3.14159*age))*.54*(1.-c);
    }
  }
  if(w==WORLD_WINDOWS||w==WORLD_DAWN||w==WORLD_EMBERS){
    // Light only existing windows, constrained to architecture in the
    // plate. A marching dusk shadow precedes the lamps on Umbral Rook.
    float nightfall=w==WORLD_WINDOWS?uEclipse:1.-day;
    float inhabited=w==WORLD_DAWN?uClimate.w*(.36+.64*dusk):w==WORLD_WINDOWS?uLife.w:uLife.z*step(1.5,row);
    float lamps=glow*smoothstep(.33,.86,brightness)*ground;
    c+=vec3(.78,.45,.17)*lamps*inhabited*(nightfall+.37*dusk)*(1.-clamp(c,.0,1.));
    if(w==WORLD_EMBERS)c+=vec3(.16,.047,.01)*uEffects.y*stream.b*dusk;
  }
  // Compress only the broadest night sources. Keep the pigment and
  // detail of small points of light and leave the daylight grade intact.
  if(day<1.){
    float shoulder=0.;
    if(w==WORLD_NURSERY){
      float hot=max(c.r,max(c.g,c.b));
      c/=1.+(1.-day)*max(0.,hot-.46)*.87;
      float living=smoothstep(.57,.99,brightness)*(1.-day)*(1.-sky);
      vec3 warmth=row==2.?vec3(1.,.51,.13):vec3(.75,.24,.46);
      c+=warmth*living*(.21+.53*lantern)*(1.-c);
    }
    if(w==WORLD_SAILS)shoulder=row==1.?.43:.19;
    if(w==WORLD_LEVIATHAN && row>0.)shoulder=.29;
    if(w==WORLD_MIGRATION && row==1.)shoulder=.35;
    if(w==WORLD_DAWN && row==0.)shoulder=.36;
    if(w==WORLD_CLOCK && row==1.)shoulder=.19;
    c/=1.+shoulder*(1.-day)*max(0.,dot(c,vec3(.27,.58,.15))-.46);
  }
  if(uEffects.w>0.){
    float bolt=exp(-abs(q.x-uSun.w)*12.);
    c+=mix(uRim,vec3(1.),.71)*uEffects.w*(.04+bolt*(.24+.15*sky+.13*crest))*(1.-clamp(c,0.,1.));
  }
  // Roll off diffuse highlights by scaling RGB together. A lower knee
  // preserves tonal steps across Ilyra's suns and Nacre's cloud shelves.
  float pearl=w==WORLD_MIGRATION||w==WORLD_SUNS?1.:0.;
  float recovery=diffuse*day*(1.-.65*sea)*(1.-.8*glow);
  float knee=.82-recovery*(.07+.13*pearl);
  float hot=max(c.r,max(c.g,c.b));
  float excess=max(0.,hot-knee);
  float mapped=knee+excess/(1.+excess/(1.-knee));
  return c*min(1.,mapped/max(.001,hot));
}

void main(){
  vec2 q=vec2(outTexCoord.x*uView.x+uView.z,1.-outTexCoord.y);
  // A shorter dissolve passes over distant sky first and near ground last.
  // Keep the centre line in sync with the silhouette weights in daylight().
  float blend=smoothstep(.36,.64,uWorld.z+outTexCoord.x*.62+(.5-q.y)*.105);
  vec3 colour;
  if(blend<1.)colour=region(uSky,q,uWorld.y,uWater.x);
  if(blend>0.){
    vec3 next=region(uNext,q,mod(uWorld.y+1.,3.),uWater.y);
    colour=blend==1.?next:mix(colour,next,blend);
  }
  gl_FragColor=vec4(colour,1.);
}
`);
