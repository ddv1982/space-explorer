#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 outTexCoord;
uniform sampler2D uSky;
uniform sampler2D uFlow;
uniform sampler2D uStone;
uniform float uTunnel;
uniform float uCovered;
uniform float uSweep;
uniform float uCave;
uniform vec4 uTrail; // side trail intensity, world, memory, longitude
uniform sampler2D uFront;
uniform vec4 uRegion; // blend and first flow row, eruption intensity, volcanic world
uniform vec4 uWeather; // lightning, refraction, restoration, cloud cover during entry
uniform vec4 uMotion; // clock, detail tier, sharpening, local weather strength
uniform vec4 uLight;  // daylight, twilight, sun position, aspect
uniform vec4 uView;

uniform sampler2D uAir;
uniform float uOrbit;  // 0..1, one full circuit
uniform float uShade;

// A single lazy atlas holds a tileable sky, 42 surveyed horizons and 14
// ridge profiles. Phaser uploads images bottom-up. Stay inside texel centres.
vec3 air(vec2 p) {
  return texture2D(uAir,vec2(.5+511.*fract(p.x),311.5-255.*fract(p.y))/vec2(512.,312.)).rgb;
}

vec3 horizon(float x, float row) {
  return texture2D(uAir,vec2(.5+511.*x,55.5-(uTrail.y-1.)*3.-row)/vec2(512.,312.)).rgb;
}

float sq(float x) { return x*x; }

// Far stars, high cirrus and lower storm banks have independent clocks and
// camera speeds. Sample the same moving layers mirrored below the coastline.
vec3 weather(vec3 colour, vec2 q, float row, float ceiling, float beam, float reflected) {
  float t=uMotion.x, world=uTrail.y, storm=uMotion.w;
  float day=uLight.x, dusk=uLight.y;
  float openSky=1.-smoothstep(ceiling-.08,ceiling+.005,q.y);
  float wind=(.011+.002*row)*t;
  vec2 seed=vec2(world*.137,row*.31+world*.073);
  vec2 pos=vec2(q.x,q.y*.76)+seed;
  vec3 high=air(pos+vec2(uOrbit-wind,t*.003));
  float cloud=high.r;
  if(uMotion.y>.5) {
    vec3 low=air(pos*vec2(.72,1.14)+vec2(2.*uOrbit-wind*1.83,-t*.008));
    cloud=.56*high.r+.32*low.r+.12*low.g;
  }
  float shade=smoothstep(.44,.67,cloud);
  float bank=smoothstep(.47-.09*storm,.74,cloud);
  vec3 skyLight=mix(vec3(.23,.36,.62),mix(vec3(.85,.93,1.),vec3(1.,.55,.27),dusk),day);
  float contour=smoothstep(.42,.66,high.g);
  float light=(.3+.7*day)*(.68+.32*contour);
  colour*=mix(uShade*(1.-shade*(.16+.2*storm)),1.,openSky);
  if(openSky>.0) {
    vec3 edge=skyLight*(light+.45*shade*(1.-bank));
    colour=mix(colour,edge,openSky*bank*(.43+.28*storm));
    if(day<1.) {
      float stars=air(q+seed+vec2(uOrbit,0.)).b;
      colour+=openSky*(1.-day)*(1.-bank)*sq(stars)*(.54+.32*sin(2.4*t+q.x*127.));
    }
    // Curtains fold slowly, with narrow rays travelling along the folds.
    if(world==1. || (world==7. && row==2.)) {
      float fold=q.x*9.+.47*sin(13.*q.x+.37*t)+.12*sin(40.*q.x-.43*t);
      float foot=.2+.08*sin(fold+.32*t)+.035*sin(fold*2.-t*.21);
      float rays=air(vec2(q.x*4.+uOrbit-.022*t,foot*.34)).g;
      float curtain=exp(-abs(q.y-foot)*(q.y>foot?78.:9.));
      vec3 hue=world==1.?vec3(.12,.98,.69):vec3(.63,.26,1.);
      colour+=hue*openSky*curtain*(.12+.78*rays*rays)*(.85-.53*day);
    }
    // A distant flight crosses behind the skyline. Local traffic and the
    // species the player can study live in front of this plane.
    if((world==1. || world==5. || world==11. || world==13.) && t>0.) {
      vec2 at=vec2(fract(.09+row*.36+.052*t+q.x*.82+uOrbit)-.49,q.y-.28+.045*sin(t*.71)-.09*storm);
      if(abs(at.x)<.09 && abs(at.y)<.13) {
        float bird=floor(at.x/.019+.5);
        float wing=abs(at.x-.019*bird)/.008;
        float flap=sin(t*5.7+bird*1.9);
        float y=at.y-abs(bird)*.016-.008*sin(t*1.8+bird);
        float feather=abs(y-.009*wing*(flap+wing*.44));
        float body=(1.-smoothstep(.0008,.0032,feather))*(1.-smoothstep(.27,1.,wing));
        colour=mix(colour,mix(vec3(.44,.8,.99),vec3(.035,.06,.12),day),body*openSky*.8);
      }
    }
    // Light and falling ash at the caldera.
    if(world==6.) colour=mix(colour,vec3(.98,.48,.21)*light,openSky*bank*(.22+.5*storm));
    if(world==3. && row<2.) {
      vec2 vent=row==0.?vec2(.502,.376):vec2(.492,.296);
      float rise=vent.y-q.y;
      float x=q.x-vent.x-.3*rise;
      vec2 plume=air(vec2(x*2.7,q.y+t*.085)+seed).rg;
      float ash=smoothstep(.0,.09,rise)*(1.-smoothstep(.0,.045+.48*max(rise,0.),abs(x+.08*(plume.r-.5))));
      colour=mix(colour,vec3(.12,.061,.092)+vec3(1.,.27,.04)*exp(-9.*max(rise,0.))*(.4+uRegion.z),ash*plume.g);
    }
  }
  // Narrow breaks in the cloud deck project changing shafts into the valley.
  float shaft=air(vec2(q.x*2.3+(q.x-uLight.z)*q.y*.77+uOrbit-wind,.5+row*.16)).r;
  float rays=smoothstep(.48,.79,shaft)*smoothstep(.04,.44,q.y);
  colour+=skyLight*rays*(.04+.12*day+.07*dusk)*(1.-.7*bank)*(1.-.56*reflected);
  if(world==10.) {
    // A rotating accretion stream, with its own orbital speed at each radius.
    vec2 at=(q-vec2(row==1.?.56:.5,row==2.?.16:.26))*vec2(1.,3.);
    at.y+=row==1.?.81*at.x:0.;
    float radius=length(at);
    float strand=sin(64.*radius+at.x*9.+5.*high.g-t*3.);
    float dust=high.g*smoothstep(.04,.12,radius)*(1.-smoothstep(.14,.46,radius));
    float core=smoothstep(.04,.18,dot(colour,vec3(.27,.58,.15)));
    colour+=vec3(.38,.12,.58)*core*dust*sq(.5+.5*strand);
  }
  if(world==14. || world==9. || world==12.)
    colour+=vec3(1.,.56,.18)*beam*(.12+.18*contour)*(.23+.77*day);
  return colour;
}

// Drifting mist and two banks. The scrolling periods close on a full orbit.
vec3 foothills(vec3 c,vec2 q,float row,float sea) {
  float t=uMotion.x, day=uLight.x, dusk=uLight.y, world=uTrail.y;
  float fog=air(vec2(q.x+.34*row+3.*uOrbit-.016*t,q.y*2.+t*.012)).r;
  float mist=(.5+.5*sin(q.x*22.+t*.35))*fog;
  vec3 tone=mix(vec3(.12,.21,.42),mix(vec3(.56,.71,.89),vec3(1.,.59,.41),dusk),day);
  if(world==3. || world==6.) tone=mix(tone,vec3(.93,.39,.2),.56);
  if(world==7. || world==8. || world==10.) tone*=vec3(1.,.68,1.15);
  float height=q.y-.6;
  c+=tone*mist*exp(-155.*height*height)*(.1+.08*uMotion.w);
  if(q.y<.49 || sea>0.) return c;
  for(int i=0;i<2;i++) {
    float layer=float(i);
    float x=fract(q.x*(.72-.23*layer)+(.37+layer)*row+(.51*layer)+(2.+layer)*uOrbit);
    vec3 ridge=texture2D(uAir,vec2(.5+511.*x,14.5-world)/vec2(512.,312.)).rgb;
    float peak=.71+.038*layer-.19*ridge.r+.04*ridge.g;

    if(world==5. || world==11. || world==13.)
      peak-=ridge.b*.015*(.85+.15*sin(t*2.6+x*92.));
    float face=smoothstep(peak-.002,peak+.002,q.y);
    if(face<=0.) continue;
    vec2 stone=air(vec2(x*3.,q.y*2.+row)).rg;
    float rim=exp(-60.*abs(q.y-peak));
    vec3 rock=tone*(.05+.28*ridge.g+.15*fog+.28*stone.g*stone.r+.12*ridge.b*rim)*(.53+.47*day);
    rock+=tone*rim*(.1+.26*day)*uShade;
    c=mix(c,rock*(1.-.44*layer),face*(.38+.21*layer));
  }
  return c;
}

// Sample in painting space, including during descent and camera crops. Clamp
// half a texel inside each panel to keep linear filtering out of its neighbours.
vec3 landscape(sampler2D art, float row, vec2 p) {
  vec2 q = vec2(p.x, 1. - p.y);
  vec2 tile = clamp(p, vec2(.5/512.,.5/256.), 1. - vec2(.5/512.,.5/256.));
  tile = vec2(tile.x*.5, (tile.y + 2. - row)/3.);
  vec3 flow = (texture2D(uFlow,tile).rgb*255.-128.)/126.;
  vec3 stream = texture2D(uFlow,tile+vec2(.5,0.)).rgb;
  float t = uMotion.x, storm = uMotion.w;
  float day = uLight.x, dusk = uLight.y;
  float lava = uRegion.w;
  float water = max(-flow.z,0.);
  float glow = max(flow.z,0.);
  float surge = uRegion.z;
  float wave = 0.;
  vec2 uv = p;
  if (water > .0) {
    // Broad swells carry finer ripples. Keep long, thin reflections intact.
    float swell=sin(q.x*41.+q.y*72.-t*.8)+.54*sin(q.x*91.-q.y*35.+t*.67);
    wave=sin(q.y*356.+swell*2.+t*1.63)+.5*sin(q.y*671.-q.x*74.-t*2.35+swell);
    wave*=(.73+.22*swell)*(1.+.46*storm);
    uv+=water*vec2(.00085*swell,.00235*wave);
  }
  if (lava>.5 && uMotion.y>.5) {
    // Refraction falls off quickly above the hot channels.
    float heat = (glow + stream.b) * (1.-.8*stream.r);
    uv.x += .0012*heat*sin(q.y*123.+4.7*t+sin(q.x*79.-t));
  }
  vec3 c = texture2D(art,uv).rgb;
  float flowSq = dot(flow.xy,flow.xy);
  if (uMotion.y>.5 && flowSq>.0002) {
    // Two half-cycle offsets avoid a jump when a cloud rolls over.
    vec2 velocity=flow.xy*vec2(.019,-.041);
    float phase=fract(t*.61+q.x*2.);
    vec3 first=texture2D(art,uv-velocity*(phase-.5)).rgb;
    vec3 second=texture2D(art,uv-velocity*(fract(phase+.5)-.5)).rgb;
    c=mix(c,mix(first,second,abs(phase*2.-1.)),.58);
  } else if (uMotion.z>0. && water<.1) {
    vec2 d=vec2(1./1774.,1./887.);
    vec3 mean=(texture2D(art,uv+d).rgb+texture2D(art,uv-d).rgb)*.5;
    c+=clamp(c-mean,-.07,.07)*uMotion.z;
  }

  // The cheap tier keeps moving highlights even without the extra texture taps.
  if (flowSq>.0002) c *= 1. + flowSq*(.066+.065*storm)*sin(q.x*45.+q.y*26.-t*1.24);
  float value=dot(c,vec3(.27,.58,.15));
  float lit=smoothstep(.66,1.,value);
  vec3 night=vec3(.19,.32,.61)*c+lit*c*vec3(.32,.43,.58);
  // Keep the remaining light in red and amber skies warm after sunset.
  if(uTrail.y==4. || uTrail.y==6. || uTrail.y==9. || uTrail.y==14.)
    night=mix(night,c*vec3(.62,.44,.33),smoothstep(.06,.5,c.r-c.b));
  float heat=lava*smoothstep(.22,.62,c.r-c.b)*smoothstep(.62,1.,c.r);
  night=mix(night,c*vec3(1.,.72,.5),heat*.85);
  vec3 warm=c*vec3(1.16,.71,.67)+vec3(.14,.035,.02)*value;
  vec3 sky=mix(night,mix(c,warm,dusk),day);
  sky+=lit*sky*.11;
  // Night lights retain their painted colour. Travelling bands pick out
  // separate windows, crystal facets and auroral curtains at different times.
  sky+=uWeather.x*c*vec3(.17,.22,.29);
  if (glow>0.) {
    float pulse = sin(q.x*61.+q.y*13.-t*1.72);
    float beacon = .5+.5*sin(q.x*28.-t*1.34+.87*sin(q.y*29.+t));
    sky+=glow*c*(.09+.13*pulse+.24*beacon+.35*(1.-day)+surge*.52)*(.42+lit);
  }
  vec3 profile=horizon(q.x,row);
  // Blend two lit samples at the shore. Only partial coverage needs both.
  vec3 shore=sky;
  if(water<1.) shore=weather(sky,q,row,profile.r,profile.b,0.);
  if(water>0.) {
    // Reflected sky follows both clocks. Near waves spread into a broader
    // broken path of light rather than sliding the landscape as one sheet.
    float depth=max(.0,q.y-profile.g);
    vec2 mirror=vec2(q.x+.004*wave,profile.g-depth+.018*wave);
    float path=profile.b/(1.+8.*depth);
    if(uMotion.y>.5) {
      vec3 bounce=texture2D(art,clamp(vec2(mirror.x,1.-mirror.y),0.,1.)).rgb;
      bounce*=mix(vec3(.19,.32,.61),mix(vec3(1.),vec3(1.,.72,.52),dusk),day);
      sky=mix(sky,bounce,water*(.14+.09*abs(wave)));
    }
    sky=mix(shore,weather(sky,mirror,row,profile.r,path,1.),water);
    sky+=vec3(1.,.74,.44)*water*path*smoothstep(-.35,1.3,wave)*(.31+.64*day);

    float moonlight=(1.-day)*(1.-.7*dusk)*(1.-lava);
    float reflected=dot(sky,vec3(.27,.58,.15));
    vec3 blue=vec3(.008,.018,.05)+reflected*vec3(.52,.83,1.38);
    sky=mix(sky,blue,water*moonlight*.86);
    sky*=1.+water*wave*.075;
    vec3 sun=mix(vec3(1.,.86,.68),vec3(1.,.46,.17),dusk);
    vec3 glint=mix(sun,vec3(.62,.79,1.),moonlight);
    sky+=glint*water*smoothstep(.72,1.36,wave)*(.024+.28*lit+.064*value)*(.52+.48*day);
    sky+=vec3(.09,.13,.18)*water*lit*(1.-day);
  } else sky=shore;
  if (stream.r+stream.b>0.) {
    // G follows arc length, including bends in the rivers. Thin strands
    // overtake each other. A slower independent plume rises at the impact.
    float fibre = floor(q.x * 1150.);
    float seed = fract(sin(mod(fibre, 137.) * 7.18) * 91.21);
    float path = stream.g * 255. / max(.05,stream.r);
    float speed = mix(12.,3.7,lava) * (1. + .24 * seed);
    float phase = path*.49 - t*speed + seed*6.28;
    float current = sin(phase) + .43*sin(phase*1.69 + seed*9.);
    float streak = smoothstep(.0,1.31,current);
    float spray = .55+.23*sin(88.*q.x+109.*q.y+2.6*t)+.18*sin(137.*q.x-1.6*t);
    // Spray rises off each authored impact. Elliptical iso-lines of the
    // spray mask give each pool its own expanding wavefront.
    float swell=air(vec2(q.x*4.,q.y*2.+t*.21)).g;
    float rings=smoothstep(.72,1.,sin(30.*(1.-stream.b)-t*5.4));
    float pool=stream.b*(spray*(.24+.81*swell)+rings*.29);
    float power = (stream.r*(.15+.62*streak)+pool)*(1.+.45*storm);
    if(lava>.5) {
      float crust=smoothstep(.31,.67,swell+.14*current);
      sky+=mix(vec3(.85,.16,.01),vec3(1.,.64,.12),crust)*power*(.58+.57*surge)*(.4+.6*heat);
    } else {
      vec3 foam=mix(vec3(.38,.57,.91),mix(vec3(.81,.95,1.),vec3(1.,.79,.65),dusk),day)*(.37+.63*day);
      sky=mix(sky,foam,min(.88,power*.77));
      if (uWeather.y>.5 && stream.b>0.) {
        float arc=length((q-vec2(.5,.83))*vec2(2.,1.))-.26;
        vec3 prism=1.-smoothstep(vec3(.002),vec3(.022),abs(arc-vec3(.012,0.,-.012)));
        sky+=prism*stream.b*day*(1.-storm)*.28;
      }
      sky*=1.-stream.r*.14*(1.-streak);
    }
  }
  // The valley answers the repair from west to east. Lava cools first along
  // the traced channels, while the port and habitat windows retain their light.
  float restored=smoothstep(q.x*.62,q.x*.62+.37,uWeather.z);
  sky=mix(sky,vec3(.135,.105,.15)+.25*sky,restored*lava*stream.r*.88);
  sky+=restored*(1.-lava)*glow*vec3(.34,.24,.1)*(.3+lit);
  if(q.y>.42) sky=foothills(sky,q,row,profile.g);
  return sky;
}

void main(){
  vec2 uv=outTexCoord;
  // The opaque 2D floor covers everything below its deepest possible sample.
  if(1.-uv.y>uCovered){gl_FragColor=vec4(0.,0.,0.,1.);return;}
  vec2 p=uv*uView.xy+uView.zw;
  float a=smoothstep(.28,.72,uRegion.x+uv.x*.62);
  float row=uRegion.y, next=mod(row+1.,3.);
  vec3 sky;
  if (a<=0.) sky=landscape(uSky,row,p);
  else if (a>=1.) sky=landscape(uFront,next,p);
  else sky=mix(landscape(uSky,row,p),landscape(uFront,next,p),a);
  if (uTunnel>0.) {
    // Layered basalt follows the vehicle, independent of the ambient clock.
    vec2 wall=vec2(uv.x*uLight.w,uv.y);
    vec3 gleam=mix(vec3(.21,.83,1.),vec3(1.,.43,.12),uRegion.w);
    sky*=.47;
    for(int i=0;i<3;i++){
      float layer=float(i);
      vec2 at=wall*(.73+.19*layer)+vec2(uTunnel*(.00045+.00042*layer),layer*.27);
      float rock=texture2D(uStone,at).r;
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
  float streak=1./(1.+d.y*d.y*26000.+d.x*d.x*16.);
  sky+=mix(vec3(1.,.86,.68),vec3(1.,.46,.17),dusk)*
       (haze*(.45+dot(sky,vec3(.27,.58,.15)))+day*streak*.32);
  if(uTrail.x>0.){
    float world=uTrail.y, awake=uTrail.z, t=uMotion.x;
    vec2 at=vec2(uv.x*uLight.w+uTrail.w*.00054,uv.y);
    float grain=texture2D(uStone,at*.73).r;
    vec3 c=sky;
    if(world==1. || world==11.){
      // A curtain of falling spray parts around the newly opened harbour.
      float x=(uv.x-.5)*uLight.w;
      float veil=smoothstep(.03,.16,abs(x)-awake*.33+grain*.07);
      float spray=texture2D(uStone,vec2(at.x*2.7,uv.y*.19+t*.12)).r;
      c=mix(c,mix(vec3(.31,.52,.9),vec3(.5,.91,1.),day)*(.46+spray),veil*(.25+.53*spray)*(.35+.65*day));
    }
    if(uCave>.5){
      float lip=.81+.055*sin(at.x*11.)+.087*sin(at.x*3.1)+grain*.21;
      vec3 mineral=world==3.?vec3(1.,.28,.04):vec3(.25,.87,1.);
      c*=.43+.32*awake;
      c=mix(c,vec3(.025,.046,.09)+mineral*grain*.18,smoothstep(lip-.025,lip,uv.y));
      c+=mineral*(grain+.24)*exp(-25.*abs(uv.y-lip));
      if(world==3.)c+=mineral*(1.-awake*.83)*uRegion.z*pow(1.-uv.y,2.)*1.6;
    }
    // The suns are painted into the sky. Modulate the existing sources
    // in painting coordinates so portrait crops cannot introduce extra discs.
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
  if(uWeather.w>0.){
    vec2 vapour=vec2(uv.x*uLight.w,uv.y+uWeather.w);
    float grain=texture2D(uStone,.33*vapour).r;
    float cloud=.37+.29*grain+.21*sin(uv.x*11.+uv.y*8.+uWeather.w*9.)+.12*sin(uv.y*19.-uv.x*9.+sin(uv.x*42.));
    float haze=smoothstep(.04,1.,uWeather.w)*(.92-.44*uv.y+.2*grain);
    sky=mix(sky,mix(vec3(.13,.21,.33),vec3(.93,.79,.65),day*cloud),haze);
  }
  if(uSweep>0.){
    float sweep=mix(.42,.12,abs(uv.x-.5))*uSweep;
    float wave=1.-smoothstep(.0,.13,abs(uv.x-(1.-uSweep)*1.3+.15));
    float edges=abs(sky.r-sky.b)+abs(sky.g-sky.b);
    // A return pulse starts at the brightest part of this region.
    float echo=horizon(p.x,a<.5?row:next).b;
    float answer=smoothstep(.05,.4,uSweep)*(1.-smoothstep(.4,.8,uSweep));
    sky+=vec3(1.,.75,.38)*answer*sqrt(echo)*(.12+.46*edges);
    sky+=vec3(.11,.62,.7)*(edges*.34+wave)*sweep;
  }
  gl_FragColor=vec4(sky,1.);
}
