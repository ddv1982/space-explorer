import { trails } from './trails.ts';

const [descent, , , ascent] = trails.migration.shelves[0];

// The sky and the road sample the same calm reflection, straight from the
// undistorted upper half of the dome. Keep the two solar images on one axis.
const lake = `
  float fold=.484;
  float water=max(0.,fold-screen.y);
  vec2 reflection=vec2(screen.x,screen.y+2.*water);
  vec3 mirror=texture2D(uDome,reflection).rgb;
  mirror*=mix(vec3(1.),vec3(.69,.80,.95),smoothstep(.0,.54,water));
  float pool=calm*smoothstep(-.012,.025,fold-screen.y);
`;

export const shoalsSky = `
if(uTrail.y==WORLD_SUNS && uRig.w>0. && p.y<.5){
  vec2 screen=vec2(uv.x,p.y);
  float calm=uRig.w;
  ${lake}
  sky=mix(sky,mirror,pool);
}
if(uTrail.y==WORLD_MIGRATION && uRig.w>.04){
  // The deck stays overhead once the ship clears its underside. Through the
  // gaps, cool skylight falls on the luminous sea beneath the high islands.
  float drop=uRig.w*smoothstep(.0,410.,min(uTrail.w-${descent.toFixed(1)},${ascent.toFixed(1)}-uTrail.w));
  float dive=smoothstep(.04,.93,drop);
  float deep=smoothstep(.35,.91,drop);
  float time=uClimate.x;
  vec2 drift=vec2(uv.x*uLight.w+uTrail.w*.00086+time*.009,uv.y-.64*dive);
  vec2 billow=air(drift*vec2(.33,.56)).rg;
  float curls=air(drift*vec2(.85,1.8)+billow*.11-time*.008).g;
  float vapour=.71*billow.x+.29*curls;
  float base=.04+dive*.99+.28*(vapour-.5)+.091*sin(drift.x*5.);
  float height=base-uv.y;
  float canopy=smoothstep(-.21,.04,height)*(1.-smoothstep(.02,.23,height));
  canopy*=(.24+.76*smoothstep(.21,.76,vapour))*smoothstep(.0,.24,dive);
  vec3 shade=mix(vec3(.026,.05,.17),vec3(.085,.20,.34),day);
  vec3 pearl=mix(vec3(.22,.44,.60),vec3(.88,.96,.93),day);
  vec3 cloud=mix(shade,pearl,smoothstep(.1,.79,vapour-.97*height));
  float ray=air(vec2(drift.x*1.35+.37*uv.y,.3+time*.007)).r;
  float shaft=smoothstep(.53,.87,ray)*smoothstep(.08,.74,uv.y);
  vec3 water=sky*vec3(.48,.82,.98)+vec3(.005,.082,.14);
  water=mix(water,shade,.31*smoothstep(.21,.9,uv.y));
  water+=vec3(.18,.37,.31)*shaft*(.48+.52*day)*(1.-water);
  // A second low cloud bank parts later, moving against the far one.
  // The school beyond swims in its own current, well below the escort.
  float plane=uv.x*uLight.w+uTrail.w*.00142-time*.013;
  float mist=air(vec2(plane*.61,uv.y*.8-dive)).r;
  float distanceToBank=uv.y+.29-1.11*deep+.34*(mist-.46);
  float lower=(1.-smoothstep(.0,.21,abs(distanceToBank)))*smoothstep(.13,.74,mist);
  if(deep>0.){
    for(int i=0;i<3;i++){
      float layer=float(i);
      float lane=plane*(2.5+.81*layer)+time*.14+layer*3.1;
      float seed=fract(floor(lane)*.754+layer*.52);
      float x=(fract(lane)-.5)*6.;
      float y=(uv.y-.36-.053*layer-.19*seed-.03*sin(lane+time))*47.;
      float wing=abs(x)*1.6;
      float beat=sin(time*2.7+seed*9.-wing);
      float shape=abs(y-wing*beat*.61)+wing;
      float ray=1.-smoothstep(.51,.68,min(shape,abs(y)*1.45+wing*.51));
      water=mix(water,vec3(.15,.83,.72)*(.25+.51*smoothstep(-.12,.15,y)),ray*seed);
    }
  }
  water=mix(water,pearl,lower*.61);
  sky=mix(sky,water,deep);
  sky=mix(sky,cloud,canopy*.56);
}
`;

export const stillWater = `
if(uWater.w>0.){
  float calm=uWater.w;
  vec2 screen=vec2(outTexCoord.x,outTexCoord.y*uLamp.z*uView.y+uView.w);
  ${lake}
  c=mix(c,mirror,pool);
  // A pair of silver backs glide below the undisturbed reflection. A wake
  // sends them down into the dark without disturbing the surface again.
  float lane=p.x+.37*(uLamp.x-p.x)-35.*uTime;
  float x=mod(lane,720.)-360.;
  float y=depth-63.-9.*sin(lane*.014)-12.*sin(uTime*.71)-50.*(1.-calm);
  for(int i=0;i<2;i++){
    float q=x/23.;
    float fin=abs(y+3.*sin(4.*q+uTime*4.)*smoothstep(.0,.9,-q))-.8-3.1*max(0.,1.-q*q);
    float shimmer=1.-smoothstep(-.5,1.3,fin);
    float fade=pool*smoothstep(.0,.92,calm)*(1.-smoothstep(.64,1.28,abs(q)));
    c=mix(c,mix(vec3(.055,.078,.22),vec3(.87,.75,.98),1.-smoothstep(-2.,-.3,y)),.52*fade*shimmer);
    x+=45.; y-=16.;
  }
  // Suppress the final deep-water fog in proportion to the reflected sky.
  depth*=1.-pool;
}
`;

export const gardenWater = `
float glade=1.-smoothstep(1480.,2290.,abs(p.x-3400.));
if(glade>0. && depth<260.){
  float facing=.5+.5*uIce.w;
  float side=p.x-uLamp.x;
  float reach=mix(smoothstep(-44.,54.,-side),smoothstep(-44.,54.,side),facing)*(1.-smoothstep(168.,475.,abs(side)));
  float lightPath=exp(-abs(depth-35.-.18*abs(side))*.017)*(.46+grain);
  c=mix(c,vec3(.014,.21,.23)*(.54+.46*uDay.z),.43*glade*smoothstep(12.,112.,depth));
  c+=vec3(.085,.43,.24)*reach*glade*lightPath*(1.-c);

  // Young buds grow beside one mature lantern. Leave stretches of open
  // water between the clumps, with a second thicket deeper in the reef.
  for(int i=0;i<4;i++){
    float farLayer=i==0 ? 1. : 0.;
    float width=i==0 ? 83. : 199.;
    float lane=p.x-.46*farLayer*(uPatch.z+.5*uPatch.x);
    float cell=floor(lane/width);
    float root=fract(.813*cell*fract(.491*cell));
    float offset=i==0 ? 0. : float(i)-2.;
    float seed=fract(37.1*root+offset*.361+cell*.17);
    if(offset!=0. && seed<.27) continue;
    float size=(i==0 ? .4 : i==2 ? .69 : .32)+seed*(i==0 ? .26 : .56);
    float dx=(fract(lane/width)-.5+.24*(root-.5))*width-offset*(34.+18.*seed);
    if(abs(dx)>32.*size) continue;
    float gap=side-dx;
    float lift=25.+13.*size+10.*root+24.*farLayer+42.*(seed-.48)*abs(offset);
    // Sample the same cone as the headlight once at the closed bud. This
    // keeps all its petals connected while the hull crosses the root.
    float beam=mix(smoothstep(32.,70.,-gap),smoothstep(32.,70.,gap),facing);
    beam*=(1.-smoothstep(80.,225.,abs(gap)))*(1.-smoothstep(4.,38.,lift-18.*size));
    float night=1.-smoothstep(.0,.51,seed*.45+uDay.z-.35);
    float open=max(night,smoothstep(.008,.24,beam)*smoothstep(.0,.18,uLamp.w));
    float dy=depth-lift;
    float stem=dx/size+4.*sin(cell+.048*dy+.7*uTime);
    float y=dy/size;
    float branch=mod(y+seed*37.,39.)-19.5;
    float leaf=abs(branch+.7*abs(stem))-4.*smoothstep(0.,7.,abs(stem));
    float blade=max(leaf,abs(stem)-17.+.66*abs(branch));
    float plant=(1.-smoothstep(.1,2.4,min(blade,abs(stem)-.7)))*smoothstep(.0,12.,y);
    float alpha=glade*(1.-.49*farLayer);
    c=mix(c,mix(vec3(.006,.103,.15),vec3(.15,.83,.5),.11+.55*open+.12*grain),plant*alpha);

    // Silken lantern blossoms cup upwards. The outer petals unfurl first.
    if(abs(y)<34.){
      float x=dx/size+4.*sin(cell+.7*uTime);
      float wing=abs(x);
      float bend=.22+1.04*open;
      vec2 petal=vec2(wing*cos(bend)+y*sin(bend),wing*sin(bend)-y*cos(bend));
      vec2 side=(petal-vec2(0.,12.))/vec2(4.5,14.);
      vec2 heart=vec2(x/(5.+4.*open),(y+11.)/14.);
      float silk=min(dot(side,side),dot(heart,heart));
      float bloom=1.-smoothstep(.8,1.16,silk);
      float thread=.5+.5*cos(petal.x*1.25+.14*petal.y);
      vec3 pink=mix(vec3(.55,.078,.28),vec3(1.,.51,.59),seed);
      vec3 petalLight=mix(pink,vec3(1.,.81,.44),.17*thread+.63*smoothstep(-22.,.0,y));
      float lumen=.29+.21*uDay.z+.68*open+.24*night;
      c=mix(c,petalLight*lumen,alpha*bloom);
      c+=vec3(.99,.52,.19)*alpha*open/(1.+.013*(x*x+y*y))*(1.-c);
    }
  }
}
`;
