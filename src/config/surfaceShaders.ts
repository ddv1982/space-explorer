import { stillWater, gardenWater } from './shoals.ts';
import { embersGround } from './embers.ts';
import { leviathanGround } from './leviathan.ts';
import { firmament } from './firmament.ts';
import { landscape } from './landscape.ts';
import { shaderSource } from './shaderSource.ts';
import { trails } from './trails.ts';
import { surfaces } from './surfaces.ts';

// Generate the same identifiers for both passes from the atlas row order.
const worldIds = surfaces.map(({ event }, i) => `#define WORLD_${event.toUpperCase()} ${i + 1}.0\n`).join('');

// The production build ships these sources in the lazy destinations catalogue.
const ground = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
#ifndef GROUND_SKIM
#define GROUND_SKIM uRock.w
#endif
#ifndef GROUND_OVERLAY
#define GROUND_OVERLAY uOverlay
#endif
#ifndef GROUND_MAT
#define GROUND_MAT uWater.z
#endif
varying vec2 outTexCoord;
uniform sampler2D uProfile;
uniform sampler2D uStone;
uniform sampler2D uDome;
uniform vec4 uPatch;
uniform float uOverlay;
uniform float uLanding;
uniform vec4 uWave; // anchor, spatial frequency, amplitude, mean
uniform vec4 uStrip; // half a height sample, circumference, cuts per lap, pitch
uniform vec4 uVein; // exposed mineral colour, grain repeats per lap
uniform vec4 uIce;
uniform vec4 uSite;
uniform vec4 uOtherSite;
uniform vec3 uSchool; // youngster's position in road coordinates and response
uniform float uTime;
uniform float uFilm; // wet road, or Cinder's eruption envelope
uniform float uShade;
uniform vec4 uWater; // wake, swell, material, local response
uniform vec4 uLamp;
uniform vec4 uDay;
uniform vec4 uRock; // bedrock colour and water material flag
uniform vec4 uView;
void main(){
  vec2 p=vec2(outTexCoord.x,1.-outTexCoord.y)*uPatch.xy+uPatch.zw;
  // Repeat the 2048 × 2 strip in hardware. A fract here breaks the
  // derivative at longitude zero and samples the averaged height mip.
  vec3 row=texture2D(uProfile,vec2((p.x+uStrip.x)/uStrip.y,.75-.5*step(.5,uDay.x))).rgb;
  float tide=uWave.y>0.?uWave.w+uWave.z*cos((p.x-uWave.x)*uWave.y):0.;
  tide*=smoothstep(320.,640.,abs(p.x-uLanding));
  float depth=p.y+dot(row.rg,vec2(2040.,7.96875))-1024.+tide;
  float skin=GROUND_MAT==-2.?470.:GROUND_MAT==-3.?116.:54.;
  if(depth<0. || (GROUND_OVERLAY>0. && depth>tide+skin)) discard;
  bool cliff=GROUND_SKIM==0.;
  vec2 uv=vec2(p.x*((cliff?uVein.w:10.)/uStrip.y)+sin(depth*.018)*.035,depth*.00112+p.y*.00053+sin(p.x*(39.*6.2831853/uStrip.y))*.045);
  // Power-of-two materials repeat in hardware. Preserve derivatives for mip selection.
  float heightSample=texture2D(uStone,uv*2.).r;
  float grain=.62*heightSample+.38*texture2D(uStone,uv*vec2(cliff?-4.:-4.6,3.74)+.38).r;
  float edge=1./(1.+depth*.074);
  float d=(p.x-uLamp.x)*uLamp.y;
  float cone=smoothstep(32.,70.,d)*(1.-smoothstep(80.,225.,d))*(1.-smoothstep(4.,38.,depth));
  vec3 sun=mix(vec3(1.,.98,.93),vec3(1.,.57,.22),uDay.w);
  vec3 c=vec3(0.);
  if(GROUND_SKIM>0.){
    // A skimmer samples the same rendered horizon as the distant water.
    float night=(1.-uDay.z)*(1.-.7*uDay.w);
    float swell=sin(p.x*(73.*6.2831853/uStrip.y)+p.y*.064+uTime*.36);
    float ripple=sin(p.y*.45+grain*3.-uTime*.82+swell*1.4);
    float crest=smoothstep(.72,1.,ripple)*(.55+.45*swell)*uWater.y;
    // At the waterline both passes sample the same point. Increase the
    // refraction with depth so there is no hard join under the vehicle.
    float near=smoothstep(0.,54.,depth);
    vec2 sampleUV=outTexCoord*vec2(1.,uLamp.z);
    sampleUV+=near*uWater.y*vec2(.0013*ripple,.004*ripple+.004*swell+.006*(grain-.5));
    float y=sampleUV.y*uView.y+uView.w;
    vec3 dome=texture2D(uDome,clamp(vec2(sampleUV.x,y),0.,1.)).rgb;
    float light=dot(dome,vec3(.27,.58,.15));
    vec3 deep=mix(uRock.rgb*(.18+.34*uDay.z),vec3(.008,.025,.066),night);
    c=mix(dome,deep,near*.31);
    c+=mix(sun,vec3(.53,.73,1.),night)*crest*(.052+.33*light)*near;
    if(uSchool.z>0.){
      vec2 gap=p-uSchool.xy;
      if(GROUND_MAT<0.){
        // The reef brightens from the young ray's trailing edge on
        // either approach, leaving the water at the hull untouched.
        float aft=-gap.x*clamp((uSchool.x-uLamp.x)/82.,-1.,1.);
        float bloom=smoothstep(12.,69.,aft)*(1.-smoothstep(80.,315.,aft));
        float fan=abs(gap.y-7.*swell-.055*aft);
        float branches=abs(fan-.14*aft);
        float plankton=smoothstep(.35,.68,grain+.085*ripple);
        c+=vec3(.09,.89,.64)*near*bloom*uSchool.z*plankton*(.6*exp(-.13*branches)+.28*exp(-.065*fan));
      }else if(GROUND_MAT>0.){
        // Ice scatters the cyclone's colour only around the calf.
        vec2 shelf=gap/vec2(134.,59.);
        float pool=(1.-smoothstep(.1,1.3,dot(shelf,shelf)))*uSchool.z;
        c+=vec3(.19,.89,.94)*pool*(.16+.38*grain+.21*crest)*smoothstep(1.,16.,depth);
      }
    }
    if(uWave.y>0.){
      float lip=exp(-depth*.085)*(.5+grain);
      if(GROUND_MAT==0.){
        // The two colours meet on one broken column of light, never
        // on a second horizontal edge above or below the waterline.
        float face=sin((p.x-uWave.x)*uWave.y)*uWave.z;
        float frost=smoothstep(.48,.65,grain)*smoothstep(20.,62.,tide);
        float aligned=smoothstep(22.,64.,uWave.z);
        float column=abs(p.x-uWave.x+14.*ripple+9.*swell);
        float path=1.-smoothstep(5.,54.+.24*depth,column);
        vec3 reflection=mix(vec3(.25,.55,1.),vec3(1.,.39,.17),smoothstep(-30.,30.,face));
        c+=vec3(.53,.73,.92)*lip*frost*(.68-.53*smoothstep(0.,.9,uWater.w));
        c+=reflection*lip*.006*abs(tide)*(1.-aligned);
        c+=mix(reflection,vec3(1.,.81,.59),.74)*path*aligned*(.075+.54*crest)*exp(-depth*.008);
      }
      c+=mix(vec3(.17,.8,1.),vec3(1.,.72,.39),float(GROUND_MAT==0.))*lip*(.36+.006*abs(tide));
    }
    // A ribbon of lights runs between the calf and its parent.
    if(GROUND_MAT>0. && uWave.y>0.){
      float line=depth-64.-26.*sin(p.x*.012);
      c+=vec3(.09,.31,.52)*edge*max(0.,tide)*.009;
      float dots=pow(.5+.5*cos(.102*p.x+grain*5.),6.);
      c+=vec3(.09,.83,1.)*exp(-abs(line)*.075)*(.08+.69*dots)*smoothstep(20.,60.,uWave.z);
    }
    // Break the specular headlight path into travelling crests.
    c+=vec3(1.,.81,.51)*uLamp.w*near*crest*smoothstep(20.,60.,d)*(1.-smoothstep(80.,225.,d))*edge;
    // Fine seams stay fixed in world space. Only the light travels
    // under the ice. Integral harmonics keep the return crossing seamless.
    if(GROUND_MAT>0. && depth<88.){
      float arc=p.x*(6.2831853/uStrip.y);
      float vein=abs(fract(arc*(37./6.2831853)+.19*sin(83.*arc)+depth*.003+grain*.14)-.5);
      float split=1.-smoothstep(.0,.009,vein);
      float pulse=.5+.5*cos(31.*arc-uTime*.62+grain);
      float reach=smoothstep(.0,8.,depth)*(1.-smoothstep(8.,88.,depth));
      c+=vec3(.23,.66,.85)*split*reach*(.04+.15*pulse+.13*cone);
    }
    if(uWater.x>.005 && d<0.){
      float foam=smoothstep(15.,70.,-d)*(1.-smoothstep(80.,290.,-d));
      float ridge=depth+.14*d+3.*ripple;
      foam*=.77+.23*sin(.16*d+grain*6.+uTime*2.7);
      if(GROUND_MAT==0.)foam*=1.-uWater.w;
      if(GROUND_MAT<0.)c+=vec3(.14,1.,.74)*foam*uWater.x*(.52+grain)*exp(-.025*abs(ridge))*(1.-.6*uDay.z);
      c+=vec3(.47,.81,1.)*foam*uWater.x*(.18+.65*uDay.z)*(.25+grain)/(1.+ridge*ridge*.016);
    }
    float waterDepth=depth;
    if(GROUND_MAT>0.){
      ${leviathanGround}
    }else if(GROUND_MAT<0.){
      ${gardenWater}
    }else{
      ${stillWater}
    }
    // Keep the true water depth even where Ilyra's mirror fades the fog.
    float x=outTexCoord.x*uPatch.x;
    vec4 site=abs(x-uSite.w)<abs(x-uOtherSite.w)?uSite:uOtherSite;
    float dx=x-site.w;
    if(abs(dx)<120. && waterDepth<80.){
      float glow=min(1.,.1+1.2*crest+.22*smoothstep(-.35,.8,ripple))*(.6+.8*grain);
      vec2 q=vec2(dx+12.*swell+6.*ripple,waterDepth-31.+7.*swell)/vec2(83.,39.);
      c+=site.rgb*glow*(1.-smoothstep(0.,1.,dot(q,q)))*smoothstep(0.,16.,waterDepth)*max(vec3(0.),1.-.7*c);
    }
  }else if(GROUND_OVERLAY==0.){
    float horizon=row.b;
    float direct=smoothstep(horizon-.08,horizon+.07,uDay.y)*uDay.z*uShade;
    float spec=pow(grain,4.)*edge;
    c=uRock.rgb*(.25+grain)*(.46+.52*uDay.z+.46*direct);
    float ridge=heightSample-texture2D(uStone,uv*2.+vec2((.5-uDay.x)*.012,.006)).r;
    c*=clamp(1.+ridge*(.66+direct),.55,1.5);
    c+=sun*direct*(grain*.43*edge+spec*1.3);
    if(uFilm>0. && GROUND_MAT!=-2. && depth<16.){
      vec3 mirror=texture2D(uDome,vec2(outTexCoord.x,.42+.024*depth+.064*grain)).rgb;
      float pool=smoothstep(.35,.68,grain+.10*sin(.27*depth+grain*21.+uTime))*(1.-smoothstep(.0,16.,depth));
      c=mix(c,mirror,uFilm*pool*.55);
    }
    // On Low the same shelf descends through a cross-section of the
    // bank. Water seeps through the roots below the orchard.
    if(uWater.w>0. && GROUND_MAT==0.){
      float arch=sin(p.x*(36.*6.2831853/uStrip.y));
      float bank=depth+grain*21.+arch*9.;
      float fall=smoothstep(.68,.96,arch+.16*grain);
      c+=mix(vec3(.48,.32,.073),vec3(.13,.25,.07),smoothstep(8.,32.,bank))*(.21+grain)*(.32+.68*uDay.z)*(1.-smoothstep(28.,67.,bank));
      c+=vec3(.12,.48,.64)*fall*smoothstep(29.,50.,bank)*(.25+.75*grain);
    }
    // Sample the mesh's mineral beds in cross-section on the Low route.
    float arc=p.x*(6.2831853/uStrip.y);
    float fault=cos(arc*uStrip.z+(depth+58.)*uStrip.w+1.6*grain+.44*sin(72.*arc));
    float grade=smoothstep(.61,.99,fault)*(.38+grain)*(.31+.69*uDay.z);
    c+=(uVein.rgb/255.)*grade*(.18+.3*edge)*(1.-smoothstep(96.,213.,depth));
  }
  if(GROUND_SKIM==0. && GROUND_MAT<0. && (GROUND_MAT==-1. || (depth<=skin && (uWater.x>0. || GROUND_MAT==-2.)))){
    float fade=(1.-smoothstep(tide+2.,tide+54.,depth))*uWater.x;
    vec3 surface;
    vec3 glare=vec3(0.);
    if(GROUND_MAT==-3.){
      // A moss bank gives way to a shallow ford. Tyres leave a broken wake.
      float wet=smoothstep(.06,.98,uWater.x)*smoothstep(.05,.7,grain+.24*sin(.014*p.x));
      float wake=exp(-.009*abs(d+60.))*uWater.y;
      float riffle=sin(depth*1.28+grain*13.+uTime*2.+wake*4.);
      float line=exp(-.25*depth);
      float fold=sin(p.x*(23.*6.2831853/uStrip.y));
      float sheen=1.-smoothstep(.0,7.,abs(depth-10.-6.*fold-3.*riffle));
      surface=mix(vec3(.048,.21,.16),vec3(.07,.43,.56),wet)*(.27+.77*grain);
      surface+=vec3(.3,.72,.82)*wet*(line*.39+.38*wake)*(.59+.39*riffle);
      surface+=vec3(.39,1.,.75)*wet*sheen*.29*(.5+.5*riffle);
      // The ferry wick breaks into amber flecks in the wet ford. Lead
      // towards the pier from either curtain and yield to the real lamp.
      float pier=${((trails.shoal.span[0] + trails.shoal.span[1]) / 2).toFixed(1)}-uLamp.x;
      float lead=(p.x-uLamp.x)*sign(pier);
      float path=smoothstep(18.,95.,lead)*(1.-smoothstep(130.,330.,lead));
      float wick=smoothstep(.42,.82,grain+.25*riffle)*exp(-.10*depth);
      surface+=vec3(1.,.51,.14)*1.48*path*wick*smoothstep(160.,600.,abs(pier))*(1.-uWater.y);
      // Light catches the exposed mineral beds at low tide. Break up the
      // reflection with the same height field as the rock, without a hard
      // boundary or a second silhouette under the road.
      float layer=depth+12.*fold+23.*(grain-.5)+6.*sin(p.x*.037+grain*5.);
      float exposed=1.-smoothstep(42.,90.,layer+uWater.w*63.);
      float quartz=smoothstep(.57,.84,grain+.1*sin(.35*layer));
      float veins=quartz*exposed*smoothstep(8.,30.,depth);
      float wash=1.-smoothstep(1.,27.+wet*14.,depth);
      surface=mix(vec3(.065,.34,.44)+vec3(.18,.48,.41)*quartz,surface,wash);
      fade=uWater.x*smoothstep(0.,6.,depth)*(.58*wash+.47*veins)*(1.-smoothstep(85.,113.,depth));
    }else if(GROUND_MAT==-1.){
      // Windward ridges follow the shifting dune. The railway remains
      // on bedrock, even when the crest passes high above the sleepers.
      float bed=depth-tide;
      float arc=p.x*(6.2831853/uStrip.y);
      float ridge=sin(23.*arc+.21*depth+sin(57.*arc)+grain);
      float sand=.12+.74*grain+.08*heightSample+.04*ridge*smoothstep(.35,.68,heightSample);
      float bank=smoothstep(-28.,36.,bed+grain*15.+5.*ridge);
      surface=mix(vec3(.31,.11,.08),vec3(1.,.67,.33),sand)*(.39+.5*uDay.z+.26*edge);
      surface*=mix(vec3(1.),vec3(.62,.42,.55),bank);
      float shelter=p.x-${((trails.beacon.span[0] + trails.beacon.span[1]) / 2).toFixed(1)};
      float reach=1.-smoothstep(350.,830.,abs(shelter));
      float reveal=smoothstep(0.,120.,uWater.y*(180.+590.*uWater.w)-abs(d))*(.24+.76*uWater.w);
      // Sand collects on the lee side. Only the worn lip of one rail
      // catches the sun, with the sleepers appearing as the drift clears.
      float drift=tide+30.*(grain-.5)+12.*ridge+14.*sin(86.*arc+.06*bed);
      float cut=reach*(1.-smoothstep(6.,49.,drift-57.*reveal))*(.2+.8*reveal);
      float trench=1.-smoothstep(5.,18.,abs(bed-14.)+4.*grain);
      surface*=1.-trench*cut*.23;
      float tie=mod(shelter+.21*bed+16.,32.)-16.;
      float beam=(1.-smoothstep(3.,5.,abs(tie)))*(1.-smoothstep(10.,13.,abs(bed-14.)));
      surface=mix(surface,vec3(.09,.041,.046)+vec3(.39,.21,.09)*smoothstep(1.,4.,tie),beam*reveal*cut);
      float steel=abs(bed-13.)-6.;
      surface*=1.-.55*cut*(1.-smoothstep(1.,3.,abs(steel)));
      surface+=vec3(.53,.38,.28)*cut*(1.-smoothstep(.15,2.1,abs(bed-6.5)))*(.19+.62*grain);
      fade=max(fade,smoothstep(0.,3.,tide)*(1.-smoothstep(0.,14.,bed)));
      fade=max(fade,uWater.x*reach*(1.-smoothstep(24.,38.,bed)));
      if(GROUND_OVERLAY==0.)fade=max(fade,.72*(1.-smoothstep(4.,145.,bed)));
      // Blown sand thins out over the painted road.
      else fade*=smoothstep(-2.,14.,depth);
    }else{
      // The glass darkens near a slow crawler. Old wheel impressions
      // catch the light as the incandescent surface cools.
      float cold=(1.-smoothstep(58.,304.,abs(d)+32.*grain))*uWater.y;
      float cut=abs(depth-10.-6.*sin(p.x*.014));
      float tread=(1.-smoothstep(.6,2.,abs(cut-4.)))*smoothstep(.25,.65,sin(p.x*.64));
      float cracks=pow(max(0.,1.-abs(grain-.43)*11.),3.);
      surface=vec3(.07,.08,.14)+vec3(1.,.32,.055)*(cracks+.4*edge)*(1.-cold)+cold*vec3(.49,.74,.91)*(.58*tread+.31*edge);
      // Fused glass picks up the sky, distorted along the bed. The
      // boost jet skims the rear of the crawler and falls away in a jump.
      vec2 sky=vec2(outTexCoord.x,.43+depth*.003+grain*.052);
      vec3 mirror=texture2D(uDome,sky).rgb;
      surface=mix(surface,mirror*vec3(.52,.65,.82),.46*cold);
      // On the painted road the crust only shows through: no edge down the middle, no bright speckle.
      if(GROUND_OVERLAY>0.)fade*=.6*smoothstep(4.,44.,depth);
      ${embersGround}
      float lift=min(56.,uWater.w);
      float jet=depth-10.-.37*lift+3.*grain;
      float trail=1.-smoothstep(2.,59.,abs(d+41.+.62*lift));
      surface+=vec3(.35,.78,1.)*trail*min(1.,uWater.w)*exp(-abs(jet)*.17)*(.28+grain);
    }
    if(GROUND_OVERLAY>0.){gl_FragColor=vec4(surface*fade+glare*(1.-fade),fade);return;}
    c=mix(c,surface,fade)+glare*(1.-fade);
  }
  if(GROUND_OVERLAY>0.)discard;
  // Dwellings cut into Omega's ceiling. Light arrives along the ridge
  // with the rover, then remains in the windows after restoration.
  if(GROUND_SKIM==0. && GROUND_MAT>0. && depth<135.){
    vec2 grid=vec2(p.x*.081,p.y*.097);
    vec2 cell=floor(grid);
    float lit=fract(sin(dot(mod(cell,100.),vec2(12.1,33.7)))*173.5);
    float street=.5+.5*sin(p.x*.009+sin(p.x*.027));
    float district=smoothstep(.35,.8,street)*smoothstep(8.,40.,depth)*(1.-smoothstep(60.,135.,depth));
    vec2 q=abs(fract(grid)-.5);
    float window=1.-smoothstep(.07,.21,max(q.x,q.y*1.35));
    float awake=max(uWater.z-1.,1.-smoothstep(100.,520.,abs(d)));
    c+=district*smoothstep(.47,.67,lit)*(.14+.86*awake)*vec3(1.,.64,.26)*(window+.21*exp(-dot(q,q)*9.));
    float grit=smoothstep(.55,.72,grain)*(1.-smoothstep(1.,18.,depth));
    c+=vec3(.52,.61,.89)*grit*uWater.w;
  }
  c+=vec3(1.,.76,.36)*cone*(.26+grain)*uLamp.w*(GROUND_SKIM>0.?smoothstep(0.,9.,depth):1.);
  if(GROUND_SKIM==0.)c+=uRock.rgb*edge*.6+vec3(.29,.34,.45)*exp(-depth*.58);
  gl_FragColor=vec4(mix(c,vec3(.012,.024,.062),smoothstep(14.,305.,depth)),1.);
}`;

// Shade a single atlas cell in local game units. This pass is shared by the
// 2D and World3D surfaces. All colour operations preserve premultiplied alpha.
const landmark = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 outTexCoord;
uniform sampler2D uArt;
uniform sampler2D uStone;
uniform vec4 uCell;    // Atlas column, row from bottom, baseline and display span
uniform vec4 uLight;   // Daylight, twilight, sun offset and restored flag
uniform vec4 uLamp;    // Offset from headlight, direction and deployment
uniform vec4 uGround; // local slope, opacity, lightning and crystal material
uniform vec3 uTint;
uniform vec3 uNight;     // Night air of this world
uniform float uFoot;    // Half-width of the footing
void main(){
  vec2 uv=outTexCoord;
  // Only the root follows the slope. The crown remains upright.
  float contactWeight=min(1.,2.-uGround.w);
  float grade=(uv.x-.5)*uGround.x*contactWeight;
  vec2 root=uv-vec2(0.,grade*(1.-smoothstep(.0,.32,uv.y-uCell.z)));
  if(uGround.w<0.)root.x+=(root.y-uCell.z)*(.24+uGround.w);
  vec2 grid=uGround.w>0.?vec2(1.):vec2(3.,2.);
  vec4 art=texture2D(uArt,(uCell.xy+clamp(root,.002,.998))/grid);
  if(root.y<0.)art=vec4(0.);
  vec2 p=vec2(uv.x-.5,uv.y-uCell.z)*uCell.w;
  float height=p.y-grade*uCell.w;
  if(art.a==0. && abs(height+1.)>=12.) discard;
  float day=uLight.x;
  float dusk=uLight.y;
  float side=uLight.z*(uv.x-.5);
  // By night the painting keeps little colour of its own, so neither does the landmark.
  float ember=smoothstep(.22,.62,abs(art.g-art.r))*smoothstep(.58,.93,max(art.g,art.r));
  art.rgb=mix(art.rgb,vec3(dot(art.rgb,vec3(.3,.5,.2))),.62*(1.-day)*(1.-ember));
  vec3 sky=mix(uNight,vec3(.99,1.,1.),day);
  sky=mix(sky,vec3(1.,.62,.45),dusk*(.42+side));
  sky*=.84+.23*uv.y+side*.36;
  sky+=uGround.z*vec3(.18,.24,.31);
  vec2 ray=p+uLamp.xy;
  float d=max(0.,ray.x*uLamp.z);
  float beam=smoothstep(0.,18.,d)*(1.-smoothstep(70.,196.,d))*uLamp.w;
  beam*=1.-smoothstep(.1,1.,abs(ray.y+.08*d)/(10.+.47*d));
  vec3 light=sky+vec3(1.,.81,.49)*beam*(1.12-.91*day);
  vec3 c=art.rgb*(light+ember*(1.-day)*.7);
  if(uGround.w>0.){
    float facets=smoothstep(.04,.31,art.b-art.g);
    c*=mix(vec3(.44,.45,.66),vec3(.83,.88,1.),smoothstep(.0,.23,root.y-uCell.z));
    c+=facets*(.08+.68*uLight.w)*art.rgb*vec3(.66,.93,1.);
    // A little reflected light catches the upper edges as the stone lifts.
    // Keep the rim inside the silhouette and off the dark rock underneath.
    float rim=1.-texture2D(uArt,root+vec2(.009,.015)).a;
    float tone=sin(21.*uv.y+.039*uCell.w+abs(uLamp.x)*.049);
    c+=vec3(.11,.29,.43)*smoothstep(.72,1.,tone)*(1.-contactWeight)*facets*art.a;
    c+=vec3(.17,.14,.27)*rim*art.a*(1.-contactWeight)*(1.-day)*smoothstep(.18,.4,root.y);
  }else c+=art.rgb*vec3(.25,.22,.17)*uLight.w;
  float edge=abs(p.x)/uFoot;
  float shade=contactWeight*(1.-smoothstep(.42,1.19,edge))*(1.-smoothstep(0.,12.,abs(height+1.)));
  float contact=contactWeight*exp(-abs(height+1.)*.37)*(1.-smoothstep(.46,1.1,edge));
  c*=1.-.39*contact;
  c+=art.rgb*vec3(.09,.14,.18)*uv.y*(1.-day);
  // The ground itself covers the feet: it shows through along a ragged line that climbs towards the sides.
  float rock=texture2D(uStone,vec2(uv.x*.74+.12,uv.y*1.6)).r;
  float cover=min(1.,uCell.w*.005)*(4.+rock*15.+9.*smoothstep(.45,1.05,edge));
  c*=uTint;
  // A sail stands on its rail, where no soil can cover it.
  float buried=contactWeight*step(0.,uGround.w)*(1.-smoothstep(cover-5.,cover+2.,height));
  vec4 surface=vec4(c,art.a)*(1.-buried);
  surface+=vec4(.008,.015,.025,1.)*shade*.62*(1.-surface.a);
  gl_FragColor=surface*uGround.y;
}`;

// Local coordinates are in road units. Invert the projected light ray at
// each fragment, then rotate back into the hull's current sprite frame.
const shadow = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 outTexCoord;
uniform sampler2D uHull;
uniform vec4 uCell;
uniform vec4 uPose;
uniform vec4 uSun;
uniform vec4 uWest;
uniform vec4 uEast;
uniform float uWheels;
uniform vec2 uReach; // in front of the wheels, and behind them where there is a road to see
uniform vec3 uInk;
float maskAt(vec2 uv){
  return texture2D(uHull,uCell.xy+clamp(uv,.004,.996)*uCell.zw).a;
}
void main(){
  vec2 p=vec2(outTexCoord.x-.5,.5-outTexCoord.y)*vec2(256.,176.);
  vec4 road=p.x<0.?uWest:uEast;
  float floorY=dot(road-vec4(0.,road.xyz),clamp(abs(p.x)/32.-vec4(0.,1.,2.,3.),0.,1.));
  float d=p.y+24.-floorY;
  // Only the surface catches the shadow. Leave the cliff below clear.
  if(d<-uReach.y || d>uReach.x) discard;
  float height=(d-uSun.y*.13)/.36;
  float x=p.x-uSun.x*height;
  float cosine=cos(uPose.w),sine=sin(uPose.w);
  vec2 q=mat2(cosine,-sine,sine,cosine)*vec2(x,uSun.w-height);
  vec2 uv=vec2(.5,1.-uPose.z)+q/vec2(uPose.x,-uPose.y);
  float softness=1.1+min(5.,uSun.y*.045)+.09*clamp(height,0.,60.);
  vec2 delta=softness/abs(uPose.xy);
  float ink=maskAt(uv)*.36+.16*(maskAt(uv+delta)+maskAt(uv-delta)+maskAt(uv+vec2(delta.x,-delta.y))+maskAt(uv+vec2(-delta.x,delta.y)));
  if(uWheels>.5){
    float axle=x-32.*clamp(floor(x/32.+.5),-1.,1.);
    float wheel=length(vec2(axle,height-11.));
    ink=max(ink,1.-smoothstep(11.-softness,13.+softness,wheel));
    ink=max(ink,(1.-smoothstep(34.,46.,abs(x)))*(1.-smoothstep(12.,20.,height)));
  }
  // The higher the part, the more sky fills its shadow.
  ink*=smoothstep(-softness,softness,height)*(1.-.0075*clamp(height,0.,60.));
  // Contact ends where the wheels or the hull leave the ground.
  // Under the hull it is dark from one axle to the other.
  float under=step(d,0.);
  float contact=(1.-smoothstep(1.,15.,d))*(1.-smoothstep(mix(23.,38.,under),mix(57.,52.,under),abs(p.x)))*.96;
  float tyre=p.x-32.*clamp(floor(p.x/32.+.5),-1.,1.);
  contact*=1.-smoothstep(4.,16.,uSun.y);
  contact+=uWheels*.34*exp(-abs(d)*.42-tyre*tyre*.012)*(1.-smoothstep(3.,9.,uSun.y));
  if(d<0.) contact*=smoothstep(-uReach.y,-.75*uReach.y,d);
  float a=max(ink,contact)*uSun.z/(1.+uSun.y*.012);
  a*=1.-smoothstep(.42*uReach.x,uReach.x,d);
  a*=(1.-smoothstep(.88,1.,max(abs(p.x)/128.,abs(p.y)/88.)));
  gl_FragColor=vec4(uInk*a,a);
}`;

// A narrow world-space strip across the road. Fine threads fall at two
// speeds and dissolve into mist at the contact line.
const waterfall = `precision highp float;
varying vec2 outTexCoord;
uniform sampler2D uAir;
uniform vec4 uFall; // clock, height, opacity, opening
vec3 noiseAt(vec2 p){
  return texture2D(uAir,(vec2(.5,297.5)+vec2(511.,-255.)*fract(p))/vec2(512.,298.)).rgb;
}
void main(){
  float x=outTexCoord.x;
  float y=outTexCoord.y*uFall.y-38.;
  float t=uFall.x;
  vec3 mist=noiseAt(vec2(x*.49+t*.034,y*.003-t*.12));
  float foam=1.-smoothstep(0.,126.,abs(y)+mist.g*35.);
  float drift=x+(.03+.1*foam)*(mist.r-.5);
  float veil=noiseAt(vec2(drift*.94,y*.00041+t*.38)).r;
  float strand=noiseAt(vec2(drift*3.1,y*.00072+t*.67)).g;
  float band=1.-smoothstep(.10,.48,abs(drift-.5)+.1*(veil-.46));
  float froth=foam*smoothstep(.23,.71,mist.b)*(1.-smoothstep(.25,.5,abs(x-.5)));
  float a=band*(.05+.38*veil+.44*strand*strand)+.47*froth;
  float part=(1.-smoothstep(.0,.32,abs(drift-.5)))*(1.-smoothstep(70.,310.,y));
  a*=1.-.86*part*uFall.w;
  a=min(a,.67)*uFall.z*smoothstep(-36.,9.,y+mist.r*26.);
  vec3 water=mix(vec3(.18,.58,.78),vec3(.88,.99,1.),min(1.,.6*veil+.45*strand+froth));
  gl_FragColor=vec4(water*a,a);
}`;

export const surfaceShaders = {
  waterfall: shaderSource(waterfall),
  shadow: shaderSource(shadow),
  ground: shaderSource(ground),
  landmark: shaderSource(landmark),
  worldIds,
  firmament,
  landscape,
};
