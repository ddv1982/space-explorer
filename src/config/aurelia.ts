import { trails } from './trails.ts';

const centre = (trails.garden.span[0] + trails.garden.span[1]) / 2;
// The two central maxima of LocalForces' sin² updraft. Use the same
// projection as the hull, with fixed world heights on both approaches.
export const aureliaSky = `
  float rise=smoothstep(.32,.68,uResponse);
  float dive=step(1.,awake)*(1.-smoothstep(.05,.29,uResponse));
  float terrace=length((p-vec2(.476,.626))*vec2(5.8,9.7));
  float canopyLight=smoothstep(.64,.94,uResponse);
  float orchard=max(max(0.,awake-1.),canopyLight)*rise*(1.-smoothstep(.42,1.,terrace));
  float bank=smoothstep(.21,.81,uv.y+grain*.32-.21*rise);
  vec3 cloud=mix(vec3(.12,.25,.41),vec3(.8,.92,1.),day);
  c=mix(c,cloud,(.08+.48*rise)*(.26+.74*grain)*bank*(1.-orchard)*(1.-dive));
  // Reveal the old arches in the dive, then pick out the foliage
  // with slanting sunlight at the far fall. Keep midnight moonlit.
  float vault=exp(-9.*abs(p.y-.61));
  c+=vec3(.08,.19,.28)*vault*dive*(1.-c);
  float fruit=smoothstep(.04,.34,sky.r-sky.b);
  float ray=air(vec2(p.x*3.1-p.y*.68,.17-t*.009)).g;
  c+=mix(vec3(.23,.44,.74),vec3(1.,.72,.29),day)*orchard*fruit*(.5+.45*ray*ray)*(1.-c);
  float root=.96-.08*grain-.07*sin(at.x*14.);
  float vine=pow(.5+.5*cos(at.x*90.+grain*9.+sin(uv.y*17.)),16.);
  float canopy=smoothstep(root-.03,root+.04,uv.y+vine*.16);
  c=mix(c,c*vec3(.34,.72,.44)+grain*vec3(.14,.28,.13),canopy*(1.-uResponse)*.28);

  float road=uRig.x+uv.x*uLight.w*uRig.z;
  float mid=${centre.toFixed(1)};
  float east=step(mid,road);
  float fall=mid+(2.*east-1.)*${((245 * Math.PI) / 2).toFixed(2)};
  float x=(road-fall)*(1.-2.*east);
  float y=uRig.y+uRig.w-(1.-uv.y)*uRig.z-234.-85.*east;
  if(abs(x)<236. && y>-116. && y<265.){
    float nearFall=1.-smoothstep(42.,320.,abs(uTrail.w-fall));
    float height=163.+25.*east;
    vec2 weather=air(vec2(road*.002,y*.0027)).rg-.5;
    float sun=.39+.61*day;

    // Broken limestone shelves. Long fractures pick up sun on the left,
    // with shorter roots and trailing moss along the exposed edges.
    float tier=step(42.,y);
    float side=tier*2.-1.;
    float bankX=x*side-89.-17.*east;
    float rim=y-height*tier;
    if(abs(bankX)<126. && rim<38.){
      vec2 stria=air(vec2(.008*road+.0007*y,.0018*y)).rg-.5;
      vec2 grainy=air(vec2(.014*road,.011*y)).rg-.5;
      vec2 mass=air(vec2(.0028*road, .21+.49*tier)).rg-.5;
      float width=80.+12.*east-abs(bankX)+31.*weather.x;
      float lip=5.+19.*mass.x+15.*mass.y-.00068*bankX*bankX;
      float below=lip-rim;
      float ridge=33.*mass.x+58.*mass.y+42.*stria.x+16.*grainy.x;
      float ends=clamp(width*.52+ridge+7.,-4.,93.);
      float slab=min(ends-below,width+19.*grainy.x+9.*stria.y);
      float rock=smoothstep(-1.,1.,min(slab,below+3.*grainy.y));
      float glint=smoothstep(-.17,.23,stria.x+.7*stria.y+.52*grainy.x+.28*weather.x);
      float light=1.-smoothstep(-64.,75.,bankX*side*(1.-2.*east));
      vec3 face=mix(vec3(.16,.23,.27),vec3(.69,.66,.54),glint*(.48+.65*light));
      face+=vec3(.21,.17,.1)*smoothstep(.19,.42,grainy.y+stria.x);
      float moss=1.-smoothstep(3.,16.,below-53.*stria.y-17.*grainy.x);
      face=mix(face,vec3(.28,.37,.15)+.43*grainy.y+.31*stria.x,moss);
      face+=vec3(.31,.24,.13)*(1.-smoothstep(1.,4.,abs(below-4.+7.*stria.x)));
      float aerial=1.-smoothstep(6.,72.,below);
      c=mix(c,face*vec3(sun*.81+.19*day,sun,sun+.15*(1.-day)),rock*(.56+.31*aerial));

      // Autumn thickets break the skyline and catch the spray.
      float crown=3.+18.*mass.y+27.*stria.x+14.*grainy.y;
      float hedge=smoothstep(-1.,1.,min(crown+below,7.-below))*smoothstep(2.,21.,width);
      vec3 leaves=mix(vec3(.21,.31,.095),vec3(.99,.52,.11),smoothstep(-.17,.27,grainy.x+stria.x-.03*below));
      c=mix(c,leaves*sun,hedge*.92);

      // Offset each clump independently. Tiny buds open into full flowers
      // as the hull draws level, then close behind it.
      float cell=road/23.+.29*tier;
      float seed=fract(sin(floor(cell)*3.11)*174.3);
      float offset=fract(seed*8.21);
      float open=1.-smoothstep(55.,266.,abs(road-uTrail.w));
      float size=.36+.64*seed;
      float along=23.*(fract(cell)-.5)+(offset-.5)*(17.-11.*size);
      vec2 bud=vec2(along,rim-6.-open*(4.+8.*seed)+.00068*bankX*bankX);
      float roots=smoothstep(3.,23.,width)*smoothstep(.0,.13,seed);
      float stem=1.-smoothstep(.23,1.7,abs(bud.x+.14*bud.y));
      c=mix(c,vec3(.29,.41,.13)*sun,stem*roots*step(bud.y,0.)*(1.-smoothstep(0.,3.,below)));
      float angle=atan(bud.y,bud.x+.001);
      float petals=size*(1.1+open*(5.2+1.9*cos(5.*angle+seed*9.)));
      float flower=1.-smoothstep(petals-.7,petals+.7,length(bud));
      vec3 amber=mix(vec3(1.,.26,.11),vec3(1.,.82,.41),offset);
      amber+=vec3(.09,.43,.23)*(1.-smoothstep(0.,2.6,length(bud)));
      c=mix(c,amber*(.65+.35*sun),flower*roots);
    }

    // Streaks climb from the pool to the opposite lip. Break the
    // silhouette into filaments and carry small flecks of foam upward.
    float h=clamp(y/height,0.,1.);
    float bend=24.*(h-.5)+9.*sin(h*4.8+3.*east)+13.*weather.x;
    float across=x-bend;
    float dy=y-t*108.;
    vec2 flow=air(vec2(across*.009+east,dy*.0016)).rg;
    float margin=abs(across)-23.-14.*flow.r-17.*abs(h-.5);
    float reach=smoothstep(-14.,3.,y)*(1.-smoothstep(height-2.,height+21.,y));
    float sheet=(1.-smoothstep(-10.,9.,margin))*reach;
    float jets=smoothstep(.32,.86,flow.g+.45*weather.y);
    float spray=exp(-.034*abs(margin))*(.25+.75*jets);
    vec3 stream=mix(vec3(.13,.41,.53),vec3(.79,.98,1.),jets);
    stream*=mix(vec3(.42,.78,.96),vec3(1.),day);
    c=mix(c,stream,sheet*(.46+.33*flow.r)*(1.-.52*dive));
    c+=vec3(.31,.77,.91)*(1.-c)*reach*(spray+.19*sheet)*(.32+.45*nearFall);
    vec2 flake=fract(vec2(across,dy)/vec2(24.,51.)+.4*flow)-.5;
    float pearl=1.-smoothstep(.04,.13,length(flake));
    c+=vec3(.48,.91,1.)*pearl*reach*spray*nearFall*(1.-c);
  }
`;
