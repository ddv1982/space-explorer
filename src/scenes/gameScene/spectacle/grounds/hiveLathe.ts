import type { Ground } from './ground';

/** A honeycomb foundry. Two threaded shafts as long as the world turn above it, and cutters glow where they bite. */
export const hiveLathe: Ground = {
  file: 'hive-lathe',
  detail: '/assets/materials/crust.webp',
  veil: 0x1d140a,
  ember: 0xffa030,
  source: `
const float LEVEL=0., FLOOD=0., DEPTH=.22;
const vec3 AIR=vec3(.060,.046,.034), AIR_LIT=vec3(.085,.058,.030);
const vec3 VEIL_DARK=vec3(.044,.030,.024), VEIL_BODY=vec3(.30,.20,.10), VEIL_NEAR=vec3(.034,.024,.020);
const vec3 VEIL_LIT=vec3(.78,.52,.22), VEIL_FIRE=vec3(.42,.17,.02);
const float SHAFT=.074, TURNS=9., CUTTERS=2.;
vec3 surface(vec2 p, vec4 land, float h, float level, float lake, vec2 eye, out float shore){
  float time=uView.w;
  vec3 c=texture2D(uRock,strip(p)).rgb; c*=c;
  c*=.40+1.5*dot(c,vec3(.3,.5,.2));
  shore=1.-smoothstep(.02,.16,h);
  // Metal boils in its cells. Honey cells breathe, each at its own moment.
  float melt=smoothstep(.4,.7,land.b), hot=smoothstep(.10,.45,c.r-c.b);
  float boil=smoke(p*vec2(16.,16.)+vec2(time*.07,-time*.05));
  c*=mix(vec3(1.),vec3(.62,.40,.24)*(.35+1.1*boil),melt);
  c*=mix(1.,.58+.30*sin(time*1.1+land.g*40.),hot*(1.-melt));
  if(uVeil.w<.5) return c;
  const vec3 SUN=vec3(-.56,.42,.71);
  vec2 high=vec2(.5,uView.z)+eye*.80;
  for(int i=0;i<2;i++){
    float side=float(i)*2.-1., x=(high.x-.5-side*.33);
    float fallen=(x-.040)/SHAFT; c*=1.-.62*(1.-smoothstep(.75,1.25,abs(fallen)));
    float u=x/SHAFT; if(abs(u)>1.06) continue;
    // Seen from above, a thread runs across at a slant and slides along as the shaft turns.
    float around=asin(clamp(u,-1.,1.)), turn=time*.42;
    float coil=high.y*TURNS+side*(around/6.2831853+turn);
    float f=fract(coil), crest=smoothstep(.10,.24,f)*(1.-smoothstep(.76,.90,f));
    float r=mix(.90,1.05,crest); if(abs(u)>r) continue;
    float slope=(smoothstep(.10,.17,f)*(1.-smoothstep(.17,.24,f))-smoothstep(.76,.83,f)*(1.-smoothstep(.83,.90,f)));
    vec3 n=normalize(vec3(u/r*1.15+.18*side*slope,-slope*1.1,sqrt(max(.02,1.-u*u/(r*r)))));
    float grain=.5+.5*sin(high.y*900.)*smoke(vec2(around*.7+side*turn*6.2831853,high.y*46.));
    vec3 metal=mix(vec3(.040,.034,.036),mix(vec3(.050,.056,.070),vec3(.235,.125,.030),smoothstep(.30,.42,f)*(1.-smoothstep(.58,.70,f))),crest)*(.6+.7*grain);
    float key=max(0.,dot(n,SUN)), shine=pow(max(0.,dot(n,normalize(SUN+vec3(0.,0.,1.)))),40.);
    vec3 lit=metal*(vec3(.16,.23,.36)+vec3(2.3,1.55,.85)*key)+metal*vec3(4.6,3.2,1.7)*shine*(.3+.7*crest);
    // Light from the melt below catches the flanks.
    lit+=metal*vec3(2.6,.85,.10)*pow(max(0.,1.-n.z),1.5);
    lit*=.35+.65*sqrt(max(0.,1.-u*u/(r*r)));
    // The cutter's track stays hot behind it, then cools.
    float cut=fract(high.y*CUTTERS*.5+.25*side+.25), after=cut/CUTTERS*2.;
    float heat=exp(-after*26.)*crest;
    lit+=mix(vec3(.80,.11,.01),vec3(1.7,.80,.16),heat*heat)*heat*(.75+.25*grain);
    c=lit;
    // The cutter itself: a dark carriage across the shaft with one lit eye.
    float at=(cut>.5?cut-1.:cut)*2./CUTTERS, block=step(-.034,at)*step(at,.003);
    vec3 iron=vec3(.030,.032,.040)*(1.+1.6*step(at,-.029)+1.2*step(abs(fract(u*4.)-.5),.06));
    iron+=vec3(.05,.55,.62)*(1.-smoothstep(.004,.010,length(vec2((u-.35*side)*SHAFT,at+.017))));
    iron+=vec3(2.4,1.1,.25)*smoothstep(-.006,.003,at)*(.6+.4*sin(time*31.+u*20.));
    c=mix(c,iron,block);
  }
  return c;
}`,
};
