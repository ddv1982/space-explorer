import type { Ground } from './ground';

/** Along the solar array. The star boils below it, and every gap between the panels is a window on the fire. */
export const solenne: Ground = {
  file: 'solenne',
  detail: '/assets/materials/crust.webp',
  veil: 0x2e1608,
  ember: 0xffc46a,
  source: `
const float LEVEL=0., FLOOD=0., DEPTH=.17;
const vec3 AIR=vec3(.090,.034,.018), AIR_LIT=vec3(.150,.055,.020);
const vec3 VEIL_DARK=vec3(.080,.030,.014), VEIL_BODY=vec3(.58,.26,.08), VEIL_NEAR=vec3(.052,.022,.012);
const vec3 VEIL_LIT=vec3(1.2,.74,.28), VEIL_FIRE=vec3(.85,.28,.03);
vec3 star(vec2 eye, float time){
  // Far below, so it barely moves while the array rushes past.
  vec2 q=eye*1.5+vec2(0.,uView.z*.22);
  float roll=smoke(q*3.1+vec2(time*.014,-time*.010)), grain=smoke(q*13.+vec2(roll*1.4-time*.05,time*.06));
  float cell=smoothstep(.34,.70,grain), dark=smoothstep(.62,.80,roll);
  vec3 c=mix(vec3(.55,.105,.008),vec3(1.65,.62,.090),cell)*mix(.55,1.15,smoothstep(.30,.65,roll));
  c=mix(c,vec3(.16,.022,.004),dark*.8);
  // Loops of fire stand up along the dark places.
  float loop=1.-smoothstep(.0,.030,abs(smoke(q*vec2(5.,4.)+vec2(-time*.02,time*.03)+roll)-.56));
  return c+vec3(1.5,.72,.22)*loop*smoothstep(.45,.62,roll)*.75;
}
vec3 surface(vec2 p, vec4 land, float h, float level, float lake, vec2 eye, out float shore){
  float time=uView.w;
  vec3 c=texture2D(uRock,strip(p)).rgb; c*=c;
  float lum=dot(c,vec3(.3,.5,.2)), fire=smoothstep(.45,.75,land.b);
  shore=fire;
  float side=smoothstep(.08,.30,abs(eye.x));
  c*=.44+1.25*lum;
  // Panels turn to follow the light. A band of sun slides over each in its own time.
  float sweep=fract(p.y*1.5+p.x*.4-time*.05+land.g*.6), shine=(1.-smoothstep(.0,.06,abs(sweep-.5)));
  float cells=smoothstep(.0,.05,c.b-c.r*.9);
  c+=vec3(.42,.30,.20)*shine*cells*mix(.10,.42,side);
  // The star lights the machinery from below.
  c*=mix(vec3(.92,.94,1.05),vec3(1.30,.98,.74),side*.7);
  if(fire>.01) c=mix(c,star(eye,time)*mix(.42,.86,side),fire);
  // Heat haze and sparks blow through the gaps.
  float spark=smoke(vec2(p.x*46.,p.y*34.-time*1.5));
  c+=vec3(1.1,.42,.08)*smoothstep(.80,.93,spark)*side*.35*uVeil.w;
  return c;
}`,
};
