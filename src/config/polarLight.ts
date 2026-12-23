export const polarLight = `
vec3 polarLight(vec3 c,vec3 base,vec2 q,float sky,float sea,float crest,float wave,
                vec2 weather,float day,float storm,float t,float row){
  if(day>=1. || (sky<=0. && sea<=0.))return c;
  float night=1.-smoothstep(.38,1.,day);
  float sunrise=smoothstep(.36,1.,uTwilight);
  float clear=1.-.56*storm;
  if(sea>0.){
    // The broken columns are already painted into each lake. Only pick
    // out their green facets, below the spray and the lantern reflection.
    float teal=smoothstep(.06,.43,base.g-base.r);
    float facet=smoothstep(.06,.76,crest+.19*wave);
    float glint=sea*teal*(.16+.84*facet)*clear*night*(1.-.57*sunrise);
    return c+vec3(.014,.14,.105)*glint*(1.-clamp(c,0.,1.));
  }

  // The fjord opens higher in the plate. The spire of the eastern gate
  // extends above its skyline mask and must keep its own light.
  float altitude=q.y+(row==1.?.063:0.);
  if(row==2.)sky*=smoothstep(.015,.055,abs(q.x-.5));
  float value=dot(base,vec3(.27,.58,.15));
  float edge=smoothstep(.42,.93,value);
  float low=smoothstep(.16,.43,altitude+.07*smoothstep(.0,.32,base.r-base.b));
  float rose=smoothstep(.04,.59,uTwilight)*low*clear;
  float light=dot(c,vec3(.27,.58,.15));
  vec3 cloud=light*mix(vec3(.66,.65,1.32),vec3(1.,1.02,1.19),edge);
  cloud.b*=1.-.29*rose;
  cloud+=vec3(.008,.006,.027)+rose*vec3(.34,.085,.044)*(.34+.66*value);
  vec3 peach=light*vec3(1.39,.96,.69)+vec3(.24,.102,.056)*value;
  cloud=mix(cloud,peach,sunrise*clear*(.32+.68*low));
  vec3 airglow=mix(cloud,c,.29);

  // Red rises almost to green in the brightest folds. The blue deficit
  // still distinguishes them from pale clouds and the moon.
  float pigment=min(base.g-dot(base.rb,vec2(.52,.48)),base.g-base.b+.07);
  float ribbon=smoothstep(.016,.22,pigment+.055*edge*(1.-low));
  if(ribbon>0.){
    float bend=sin(24.*q.x+row+.11*t);
    float phase=86.*q.x+(.6+5.*q.y)*bend+.21*t;
    float fold=.5+.5*sin(phase);
    float silk=sq(.5+.5*sin(3.71*phase+2.*weather.g+q.y*8.));
    float energy=(.68*base.g+.32*c.g)*(.84+.19*fold+.16*silk);
    float fringe=(1.-smoothstep(.05,.28,q.y))*(1.-smoothstep(.29,.72,base.g));
    vec3 jade=mix(vec3(.08,.76,.61),vec3(.44,.88,.67),edge);
    vec3 veil=energy*mix(jade,vec3(.48,.33,.79),fringe);
    airglow=mix(airglow,veil,ribbon*clear*(1.-.16*sunrise));
  }
  airglow+=sunrise*clear*(airglow-dot(airglow,vec3(.27,.58,.15)))*.32;
  return mix(c,airglow,sky*night);
}
`;

// The painting itself is a bright night. By day the bay needs its own sun: blue air, white
// clouds, and an aurora that is only silk against the sky. At both ends of the day the low
// sun reaches the cliffs, the falls and the water too: pale gold at dawn, rose at dusk.
export const fjordSun = `
// Clear daylight, from the horizon (0) to the top of the sky (1).
vec3 fjordAir(float up){
  return mix(vec3(.70,.87,.94),vec3(.15,.43,.75),smoothstep(0.,.95,up));
}
vec3 fjordSun(vec3 c,vec3 base,vec2 q,float sky,float sea,float crest,
              float falls,float storm,float shade,vec3 horizon,float side,float t){
  float day=uSun.x;
  float noon=smoothstep(.62,1.,day)*(1.-uSun.y);
  float low=uTwilight*(1.-noon);
  if(noon+low<=0.)return c;
  float value=dot(base,vec3(.27,.58,.15));
  float light=dot(c,vec3(.27,.58,.15));
  float clear=1.-.6*storm;
  float evening=smoothstep(.3,.7,uSun.z);
  float green=min(base.g-dot(base.rb,vec2(.52,.48)),base.g-base.b+.07);
  float up=clamp(1.-q.y/max(.2,horizon.g),0.,1.);
  // The hot heart of a ribbon is as pale as a cloud.
  float heart=side<2.
    ? smoothstep(.2,.24,q.x)*(1.-smoothstep(.68,.74,q.x))*smoothstep(.36,.46,up)
    : smoothstep(.56,.6,q.x)*max((1.-smoothstep(.19,.22,q.y))*(1.-smoothstep(.9,.94,q.x)),
                                 (1.-smoothstep(.31,.34,q.y))*(1.-smoothstep(.75,.78,q.x)));
  heart*=smoothstep(.3,.5,value);
  if(noon>0.){
    // Blue air shows every gap along the ridge, so it also takes the ribbons between the spires.
    float open=sky;
    if(side==2.)open*=smoothstep(.012,.04,abs(q.x-.5));
    if(side!=1.)open=max(open,smoothstep(.12,.3,base.g-base.r)*smoothstep(.1,.22,up)*smoothstep(.03,.14,green)*(1.-falls));
    if(side==0.){
      // Low sky glows orange here. The snow on the far peaks stands out against it.
      float peaks=smoothstep(.37,.39,q.x)*(1.-smoothstep(.46,.48,q.x))*(1.-smoothstep(.003,.01,horizon.r-q.y));
      open*=1.-peaks*(1.-smoothstep(.12,.24,base.r-base.b));
      // The open air under the arch of the lighthouse.
      vec2 arch=abs(q-vec2(.553,.468))-vec2(.029,.034);
      open=max(open,(1.-smoothstep(-.004,.004,max(arch.x,arch.y)))*smoothstep(.12,.26,base.r-base.b)*smoothstep(.3,.45,value));
    }
    if(open>0.){
      float ribbon=smoothstep(.0,.2,green)*smoothstep(.02,.14,base.g-base.r);
      ribbon=max(ribbon,heart);
      float cloud=smoothstep(.2,.6,value+.35*max(0.,base.r-base.g))*(1.-ribbon);
      // Most of the stars go out, and the moon turns pale.
      cloud*=1.-.6*smoothstep(-.12,.16,base.b-base.r)*smoothstep(.3,.6,up);
      vec3 blue=fjordAir(up)*(.86+.4*value);
      vec3 bank=mix(vec3(.60,.77,.93),vec3(1.06,1.,.93),smoothstep(.28,.82,value));
      blue=mix(blue,bank,cloud*.88);
      blue=mix(blue,vec3(.68,.97,.84),ribbon*(.12+.5*smoothstep(.2,.8,value)));
      c=mix(c,blue*(1.-.3*storm),open*noon*.93);
    }
    if(sea>0.){
      vec3 lagoon=mix(vec3(.11,.62,.66),vec3(.42,.8,.88),smoothstep(.1,.75,value+.25*crest));
      c=mix(c,lagoon*(.42+.95*light),sea*noon*.72*clear);
    }
    float land=(1.-open)*(1.-sea);
    // Lift the shade, and leave the white water its strands.
    vec3 sunlit=sqrt(max(c,0.))*mix(vec3(.40,.44,.47),vec3(.06),smoothstep(.0,.62,value))+c*vec3(.94,.91,.86);
    sunlit=mix(sunlit,light*vec3(.90,1.,1.05),.55*falls*value);
    // The mist under the far peaks was lit by the painted sunset.
    if(side==0.)sunlit=mix(sunlit,light*vec3(1.13,1.12,1.13),.75*smoothstep(.1,.28,base.r-base.b)*smoothstep(.4,.56,value));
    float moss=smoothstep(.03,.2,base.g-base.b);
    sunlit+=vec3(.15,.12,-.01)*moss*value*(1.-shade);
    c=mix(c,sunlit,land*noon*clear);
  }
  if(low>0.){
    vec3 warm=mix(vec3(1.,.69,.4),vec3(1.,.42,.33),evening);
    vec3 cool=mix(vec3(.46,.56,.82),vec3(.40,.31,.68),evening);
    float land=(1.-sky)*(1.-sea);
    // Bright faces and white water catch it. The shadows between them turn violet.
    float face=smoothstep(.16,.72,value);
    c+=land*low*clear*(warm*base*face*(.34+.36*falls)+cool*(.05+.17*value)*(1.-face));
    if(sea>0.){
      // Teal turns to violet, and broken streaks carry the colour of the sky over it.
      float surface=smoothstep(0.,.3,sea)*low*clear;
      float away=max(0.,q.y-horizon.g);
      vec2 grain=air(vec2(q.x*1.6+.003*t,log(1.+max(0.,q.y-.5)*8.)*5.3-.012*t)).rg;
      float streak=smoothstep(.40,.74,.72*grain.r+.2*grain.g+.24*crest);
      vec3 sheen=mix(vec3(1.,.80,.58),vec3(1.,.58,.52),evening);
      c=mix(c,c*mix(vec3(1.),cool*2.1,.8)+cool*.035,surface*.8);
      c+=surface*sheen*streak*((side==0.?.19:.10)+.62*light)*(.3+.7*exp(-6.*away))*(1.-clamp(c,0.,1.));
    }
    if(sky>0.){
      float ribbon=smoothstep(.0,.16,green);
      c=mix(c,light*vec3(.62,1.24,.94),sky*heart*(1.-ribbon)*low);
      ribbon=max(ribbon,heart);
      float band=1.-smoothstep(0.,.62,up);
      c+=sky*(1.-ribbon)*low*clear*band*warm*(.05+.3*value)*(1.-clamp(c,0.,1.));
      // Before noon the whole sky pales. The ribbons are the last of the night to go.
      float pale=sky*low*clear*(1.-evening);
      vec3 dawn=mix(vec3(1.,.80,.56),vec3(.50,.58,.94),smoothstep(.06,.8,up))*(.52+.8*light);
      dawn+=vec3(.16,.02,.05)*smoothstep(0.,.4,up)*(1.-smoothstep(.4,.8,up));
      c=mix(c,dawn,pale*(.68-.46*ribbon));
      // Where the last faint green meets the warm sky they would mix to mud. There the sky wins.
      float murk=smoothstep(-.03,.02,green)*(1.-smoothstep(.06,.18,green))*smoothstep(.05,.3,band);
      c=mix(c,light*mix(warm,vec3(1.),.35)*1.35,sky*(1.-heart)*murk*low*clear*.6);
      // Low ribbons hang in the same warm air as the clouds around them.
      // The loose scraps beside the eastern gate melt into them.
      float scrap=side==2.?smoothstep(.62,.68,q.x)*smoothstep(.25,.31,q.y):0.;
      c=mix(c,light*warm*1.5,sky*ribbon*low*clear*band*.75*(1.-scrap));
      vec3 dusk=mix(vec3(.80,.56,.52),vec3(.62,.39,.31),evening);
      c=mix(c,dusk*(.72+.5*light),sky*smoothstep(-.03,.07,green)*low*clear*scrap*.9);
    }
  }
  return c;
}
`;

// The swallow is made of the painted ribbons. Its attention travels along them as a
// swell of light. When it takes wing the ribbons fade, and the bay darkens around it.
export const livingLight = `
vec3 livingLight(vec3 c,vec3 base,vec2 q,float sky,float side,float t){
  if(uAlive.y+uAlive.z+uAlive.w<=0.)return c;
  float green=min(base.g-dot(base.rb,vec2(.52,.48)),base.g-base.b+.07);
  float light=dot(c,vec3(.27,.58,.15));
  // The colour of the paint is coarser than its light. Let the light draw the edges.
  float ribbon=smoothstep(.0,.2,green)*smoothstep(.1,.42,light)*sky;
  float near=exp(-sq((q.x-uAlive.x)*7.2));
  float silk=.6+.4*sin(150.*q.x+9.*sin(11.*q.y+.4*t)-2.6*t);
  // Afterglow: once it has met you, slow light keeps wandering through the ribbons.
  float wander=uAlive.w*sq(.5+.5*sin(9.*q.x-.19*t))*(.7+.3*silk);
  vec3 glow=mix(vec3(.32,1.,.74),vec3(.82,.72,1.),1.-smoothstep(.02,.34,q.y));
  if(uAlive.z>0.){
    // An empty sky, not a dirty one: all of it gives way to clear air. Of what was there, only
    // the warm clouds stay behind as shapes, and the moon and the spire of the gate as they are.
    float high=1.-2.*q.y;
    float rose=smoothstep(.04,.59,uTwilight);
    float noon=smoothstep(.62,1.,uSun.x)*(1.-uSun.y);
    vec3 air=mix(vec3(.05,.085,.16)+rose*vec3(.46,.19,.10),vec3(.03,.045,.105)+rose*vec3(.05,.02,.045),smoothstep(-.05,.5,high));
    air=mix(air,fjordAir(high),noon);
    float plain=1.-smoothstep(-.03,.08,green);
    float keep=.26*plain*smoothstep(.06,.5,base.r-base.b);
    float moon=side==0.?smoothstep(.74,.78,q.x)*(1.-smoothstep(.3,.34,q.y)):side==2.?1.-smoothstep(.03,.06,abs(q.x-.5)):0.;
    keep=max(keep,moon*plain*smoothstep(.12,.3,dot(base,vec3(.27,.58,.15))));
    c=mix(c,mix(air,c,keep),uAlive.z*.97*sky);
    c*=1.-uAlive.z*.3;
    // The great gate turns its lamp down for it.
    if(side==2.)c*=1.-.6*uAlive.z*exp(-sq((q.x-.5)*17.)-sq((q.y-.17)*8.));
  }
  float gather=near*uAlive.y*(1.-uAlive.z);
  // Even by day, when the paint is bright already, the swell turns it to silver. Its folds stay.
  float fold=mix(.8,.5,smoothstep(.62,1.,uSun.x));
  vec3 silver=(.1+1.12*light)*mix(glow,vec3(.93,1.,.97),.5);
  c=mix(c,silver*(.84+.3*silk),clamp(ribbon*gather*(.3+.5*silk),0.,fold));
  c+=ribbon*glow*(gather*(.08+.2*silk)+wander*.2)*(1.-.75*clamp(c,0.,1.));
  // Between the ribbons the air itself lights up a little.
  c+=sky*vec3(.06,.24,.2)*gather*near*(1.-smoothstep(.2,.55,q.y));
  return c;
}
`;
