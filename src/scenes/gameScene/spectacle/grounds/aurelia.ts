import type { Ground } from './ground';

/** Through the cracked shell into the garden: autumn terraces along deep green water, with birds below the wings. */
export const aurelia: Ground = {
  file: 'aurelia',
  detail: '/assets/materials/crust.webp',
  veil: 0x2a1c0c,
  ember: 0xffc060,
  source: `
const float LEVEL=0., FLOOD=0., DEPTH=.17;
const vec3 AIR=vec3(.045,.095,.105), AIR_LIT=vec3(.060,.130,.135);
const vec3 VEIL_DARK=vec3(.060,.038,.016), VEIL_BODY=vec3(.38,.24,.09), VEIL_NEAR=vec3(.045,.030,.014);
const vec3 VEIL_LIT=vec3(.92,.66,.28), VEIL_FIRE=vec3(.10,.30,.30);
vec3 surface(vec2 p, vec4 land, float h, float level, float lake, vec2 eye, out float shore){
  float time=uView.w;
  vec3 c=texture2D(uRock,strip(p)).rgb; c*=c;
  float lum=dot(c,vec3(.3,.5,.2)), water=smoothstep(.45,.75,land.b);
  shore=water*.5;
  // The pilot flies over the water. The colour is on the banks.
  float side=smoothstep(.10,.34,abs(eye.x));
  c*=mix(.62,1.08,side)*(.55+.9*min(lum*2.4,1.));
  if(water>.01){
    vec2 flow=vec2(p.x*20.,p.y*26.-time*.55);
    float swell=smoke(flow+vec2(time*.10,0.)), cross_=smoke(flow*1.7+vec2(-time*.16,3.));
    // Net of light on the shallow floor.
    float net=1.-smoothstep(.0,.055,abs(swell-cross_));
    c+=vec3(.030,.120,.105)*net*water*(.25+1.6*land.g);
    c+=vec3(.50,.42,.26)*smoothstep(.70,.86,swell*.6+cross_*.5)*water*.30*side;
    // Foam where terraces spill into the canal.
    float foam=smoke(vec2(p.x*70.,p.y*60.-time*1.8));
    c+=vec3(.20,.27,.26)*smoothstep(.62,.95,land.g)*smoothstep(.48,.70,foam)*water;
  }
  // Clouds pass over the garden.
  float shade=smoke(p*vec2(2.2,1.7)+vec2(time*.030,time*.012));
  c*=.72+.45*smoothstep(.38,.62,shade);
  if(uVeil.w<.5) return c;
  // A flock of white birds crosses below. Each cell holds one.
  vec2 sky=(vec2(.5,uView.z)+eye*.72)*vec2(11.,11.)+vec2(time*.24,-time*.62);
  vec2 cell=floor(sky), f=fract(sky)-.5; float id=fract(sin(dot(cell,vec2(12.9898,78.233)))*43758.5);
  float flock=step(.62,id)*step(.52,smoke(cell*.21+3.));
  f-=vec2(fract(id*71.),fract(id*37.))*.5-.25;
  float beat=.55+.45*sin(time*9.+id*40.), span=abs(f.x);
  float bird=step(span,.085)*(1.-smoothstep(.006,.016,abs(f.y+span*(.25+.5*beat)-.02)))*flock;
  c=mix(c,vec3(.62,.60,.54),bird*.85);
  return c;
}`,
};
