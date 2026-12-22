import type { Ground } from './ground';

/** A city asleep on six hills in black water. Its windows light up behind the ship that wakes it. */
export const umbralRook: Ground = {
  file: 'umbral-rook',
  detail: '/assets/materials/crust.webp',
  veil: 0x0d0b1c,
  ember: 0xffb45c,
  source: `
const float LEVEL=0., FLOOD=0., DEPTH=.23;
const vec3 AIR=vec3(.020,.018,.060), AIR_LIT=vec3(.030,.026,.070);
const vec3 VEIL_DARK=vec3(.022,.020,.052), VEIL_BODY=vec3(.13,.115,.27), VEIL_NEAR=vec3(.018,.016,.040);
const vec3 VEIL_LIT=vec3(.36,.34,.66), VEIL_FIRE=vec3(.22,.10,.05);
vec3 surface(vec2 p, vec4 land, float h, float level, float lake, vec2 eye, out float shore){
  float time=uView.w;
  vec3 c=texture2D(uRock,strip(p)).rgb; c*=c;
  float lum=dot(c,vec3(.3,.5,.2)), water=smoothstep(.45,.75,land.b);
  shore=water;
  // Lamplight is the only warm thing in the picture.
  float lamp=smoothstep(.03,.20,c.r-c.b)*(1.-water);
  // Each quarter wakes in its own time once the ship has gone by overhead.
  float woken=smoothstep(-.10,.05,land.g-.42-eye.y*1.7);
  float flicker=.92+.08*sin(time*5.+land.g*90.);
  c=mix(c*(.50+1.5*lum),c*vec3(1.22,.84,.40)*(.22+1.75*woken*flicker),lamp);
  // The moon slides over open water between the lamps.
  float swell=smoke(vec2(p.x*16.+time*.05,p.y*30.-time*.22));
  float gleam=smoothstep(.56,.74,swell)*water;
  c+=vec3(.040,.046,.120)*gleam*(.35+.65*smoothstep(.05,.22,abs(eye.x)));
  // Lantern light lies on the water in short broken lines.
  float line=smoke(vec2(p.x*22.+swell,p.y*120.-time*.5));
  c*=mix(1.,.10+1.6*smoothstep(.50,.72,line),water*smoothstep(-.01,.03,c.r-c.b));
  // Mist lies in the channels.
  float mist=smoke(p*vec2(5.,4.)+vec2(time*.03,-time*.02));
  c+=vec3(.012,.011,.034)*smoothstep(.45,.85,mist)*(1.-smoothstep(.0,.55,h));
  return c;
}`,
};
