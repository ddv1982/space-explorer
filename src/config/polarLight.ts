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

// The swallow is made of the painted ribbons. Its attention travels along them as a
// swell of light. When it takes wing the ribbons fade, and the bay darkens around it.
export const livingLight = `
vec3 livingLight(vec3 c,vec3 base,vec2 q,float sky,float t){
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
    // An empty sky, not a dirty one: the ribbons sink into the colour of the air around them.
    float low=smoothstep(.16,.43,q.y);
    float rose=smoothstep(.04,.59,uTwilight)*low;
    float faint=.085+.13*light;
    vec3 air=faint*vec3(.68,.72,1.3)+vec3(.006,.012,.03)+rose*vec3(.15,.05,.035);
    c=mix(c,air,uAlive.z*.94*smoothstep(-.03,.09,green)*sky);
    c*=1.-uAlive.z*.3;
  }
  float gather=near*uAlive.y;
  // Even by day, when the paint is bright already, the swell turns it to silver. Its folds stay.
  vec3 silver=(.1+1.12*light)*mix(glow,vec3(.93,1.,.97),.5);
  c=mix(c,silver*(.84+.3*silk),clamp(ribbon*gather*(.3+.5*silk),0.,.8));
  c+=ribbon*glow*(gather*(.08+.2*silk)+wander*.2)*(1.-.75*clamp(c,0.,1.));
  // Between the ribbons the air itself lights up a little.
  c+=sky*vec3(.06,.24,.2)*gather*near*(1.-smoothstep(.2,.55,q.y));
  return c;
}
`;
