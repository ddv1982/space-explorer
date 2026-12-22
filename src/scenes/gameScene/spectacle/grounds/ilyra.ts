import type { Ground } from './ground';

/** A sea that holds the sky. Ships leave their picture in it, and the picture arrives first. */
export const ilyra: Ground = {
  file: 'ilyra',
  detail: '/assets/planets/nebula-12.webp',
  veil: 0x2b1c3a,
  ember: 0xff9ad0,
  casts: 'reflection',
  source: `
const float LEVEL=0., FLOOD=0., DEPTH=.17;
const vec3 AIR=vec3(.070,.080,.190), AIR_LIT=vec3(.045,.070,.190);
const vec3 VEIL_DARK=vec3(.060,.040,.100), VEIL_BODY=vec3(.42,.25,.44), VEIL_NEAR=vec3(.050,.034,.085);
const vec3 VEIL_LIT=vec3(.92,.58,.72), VEIL_FIRE=vec3(.14,.22,.50);
vec3 surface(vec2 p, vec4 land, float h, float level, float lake, vec2 eye, out float shore){
  float time=uView.w;
  vec3 c=texture2D(uRock,strip(p)).rgb; c*=c;
  float lum=dot(c,vec3(.3,.5,.2)), sea=smoothstep(.45,.75,land.b);
  shore=sea*.4;
  c*=.46+1.0*lum;
  if(sea<.01) return c;
  // Long, slow ripples bend the sky. Around the ice they are quicker.
  float a=smoke(vec2(p.x*9.+time*.05,p.y*15.-time*.16)), b=smoke(vec2(p.x*23.-time*.09,p.y*38.-time*.34));
  vec2 bend=vec2(a-.5,b-.5)*(.055+.07*land.g);
  vec2 sky=vec2(eye.x*.95+.42,eye.y*.62+.44+uView.z*.10)+bend;
  vec3 cloud=texture2D(uDetail,1.-abs(1.-mod(sky,2.))).rgb; cloud*=cloud;
  float side=smoothstep(.04,.36,abs(eye.x));
  vec3 water=vec3(.008,.016,.058)+cloud*vec3(1.3,1.15,1.7)*mix(1.5,2.3,side);
  // Evening colour gathers at the edges of the picture.
  water+=mix(vec3(.010,.030,.090),vec3(.150,.060,.135),smoothstep(-.35,.30,eye.y+.25*a))*side*(.35+.5*a);
  if(uVeil.w>.5){
    // Two suns lie on the water, one road of light each.
    float glint=smoothstep(.60,.80,b*.62+.42*smoke(vec2(p.x*70.,p.y*52.-time*.8)));
    float at=(eye.x+.29+.03*a)/.060, by=(eye.x-.35+.03*b)/.034, one=exp(-at*at), two=exp(-by*by);
    water+=(vec3(1.35,.72,.42)*one+vec3(1.1,.50,.62)*two*.8)*(glint*.85+.07);
    // Every star has its double down here, drawn out by the ripples.
    vec2 deep=(sky-bend*.82)*vec2(44.,30.), cell=floor(deep), f=fract(deep)-.5;
    float id=fract(sin(dot(cell,vec2(12.9898,78.233)))*43758.5);
    f-=vec2(fract(id*71.),fract(id*37.))*.6-.3;
    water+=mix(vec3(.55,.80,1.4),vec3(1.4,.95,.75),fract(id*13.))*step(.70,id)*(1.-smoothstep(.0,.11,length(f*vec2(1.2,1.))))*(.35+1.1*a);
    // The ice glows through the shallows around it.
    water+=vec3(.030,.120,.170)*land.g*land.g*(.6+.8*b);
  }
  return mix(c,water,sea);
}`,
};
