import type { Ground } from './ground';

/** Seconds between the strikes on either side, and how long a cloud stays lit. */
const STRIKES = [
  { every: 7.3, first: 2.2, side: -1 },
  { every: 9.1, first: 5.6, side: 1 },
] as const;

/** The eye of a hurricane: open water between two walls of cloud. Lightning lives inside them. */
export const miraShoal: Ground = {
  file: 'mira-shoal',
  veil: 0x18304a,
  ember: 0x9fd8ff,
  casts: 'silhouette',
  portrait: 0.84,
  strike: (parts) => Math.max(parts[2], parts[6]),
  move(seconds, parts) {
    STRIKES.forEach(({ every, first, side }, i) => {
      const n = Math.floor((seconds - first) / every);
      const age = seconds - first - n * every;
      // It flickers twice and dies away. Nothing in it is quicker than a slow blink.
      const light = n < 0 ? 0 : Math.exp(-age * 2.1) * (0.72 + 0.28 * Math.cos(age * 9)) * Math.min(1, age * 9);
      parts[i * 4] = side * (0.3 + 0.11 * Math.sin(n * 2.4));
      parts[i * 4 + 1] = 0.2 * Math.sin(n * 4.1 + i);
      parts[i * 4 + 2] = light;
      parts[i * 4 + 3] = n;
    });
  },
  source: `
const float LEVEL=0., FLOOD=0., DEPTH=.24;
const vec3 AIR=vec3(.020,.052,.090), AIR_LIT=vec3(.012,.050,.080);
const vec3 VEIL_DARK=vec3(.030,.064,.110), VEIL_BODY=vec3(.200,.330,.460), VEIL_NEAR=vec3(.028,.060,.104);
const vec3 VEIL_LIT=vec3(.62,.86,1.05), VEIL_FIRE=vec3(.050,.170,.260);
vec3 surface(vec2 p, vec4 land, float h, float level, float lake, vec2 eye, out float shore){
  float time=uView.w, side=smoothstep(.06,.40,abs(eye.x));
  vec3 c=texture2D(uRock,strip(p)).rgb; c*=c;
  float sea=smoothstep(.35,.85,land.b); shore=sea;
  float lum=dot(c,vec3(.3,.5,.2));
  // Dusk: the hollows are already deep blue, and the last sun is still on the highest heads.
  float lit=smoothstep(.10,.62,lum), crest=smoothstep(.40,.74,lum)*smoothstep(.30,.75,h+.25*side);
  vec3 cloud=mix(vec3(.006,.030,.070),vec3(.085,.185,.300),lit)*(.55+.9*lum);
  cloud+=vec3(.31,.130,.100)*crest*(.25+.75*side)*(.4+lum);
  c=mix(cloud,mix(vec3(lum),c,1.7)*vec3(.30,.62,.66)*(.55+1.6*lum),sea);
  if(sea>0.&&uVeil.w>.5){
    // The swell runs across the flight. The moon breaks on it.
    float a=smoke(vec2(p.x*9.+time*.07,p.y*13.-time*.13)), b=smoke(vec2(p.x*27.-time*.10,p.y*41.-time*.22));
    c*=mix(1.,.55+.95*a,sea);
    float path=exp(-pow(abs(eye.x+.05+.05*(a-.5))*11.,2.));
    c+=sea*vec3(.34,.62,.80)*path*smoothstep(.62,.84,b*.7+a*.3)*.42;
  }
  // Rags of cloud tear off the wall and cross the water.
  float rag=smoothstep(.56,.80,smoke(vec2(p.x*3.4-time*.035,p.y*2.1+time*.02)))*smoothstep(.10,.30,abs(eye.x));
  c=mix(c,vec3(.050,.092,.150),rag*.42*(1.-.55*smoothstep(.2,.6,h)));
  for(int i=0;i<2;i++){
    vec4 bolt=uPart[i]; if(bolt.z<=.004) continue;
    vec2 d=eye-bolt.xy; d.x*=.82; float r=length(d);
    // Thick cloud glows, thin cloud lets it out, and the sea gives a little back.
    float cloud=(1.-sea)*(.30+1.25*land.g*land.g), glow=exp(-r*7.5);
    c+=vec3(.42,.66,1.25)*bolt.z*glow*(cloud*1.75+sea*.10);
    if(uVeil.w>.5&&bolt.z>.02){
      // One channel wanders through the wall and forks. Thick cloud swallows parts of it.
      float y=eye.y-bolt.y, seed=bolt.w*3.7+float(i)*9.;
      float path=bolt.x+(smoke(vec2(y*3.2+seed,seed))-.5)*.20+(noise(vec2(y*31.,seed))-.5)*.030+(noise(vec2(y*83.,seed))-.5)*.010;
      float fork=path+sign(bolt.x)*max(0.,y+.06)*.62+(noise(vec2(y*44.,seed+5.))-.5)*.026;
      float near=abs(eye.x-path), split=abs(eye.x-fork)+step(y,-.06);
      float run=(1.-smoothstep(.16,.30,abs(y)))*(.30+.95*smoothstep(.36,.62,smoke(vec2(eye.x*7.+seed,p.y*7.))));
      float line=exp(-near*near*160000.)+.26*exp(-near*85.)+.55*exp(-split*split*260000.)+.12*exp(-split*110.);
      c+=(1.-sea)*vec3(.86,.98,1.45)*line*run*bolt.z*1.9;
    }
  }
  return c;
}`,
};
