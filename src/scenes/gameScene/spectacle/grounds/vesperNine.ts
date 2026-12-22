import type { Ground } from './ground';

/** Sand raked by sound around choirs of crystal pipes. Every beat of the score sends a ring of light outwards. */
export const vesperNine: Ground = {
  file: 'vesper-nine',
  detail: '/assets/materials/crust.webp',
  veil: 0x150e26,
  ember: 0xc49aff,
  move(_seconds, parts, beat) {
    parts[0] = beat;
  },
  source: `
const float LEVEL=0., FLOOD=0., DEPTH=.20;
const vec3 AIR=vec3(.046,.026,.090), AIR_LIT=vec3(.030,.034,.100);
const vec3 VEIL_DARK=vec3(.044,.030,.076), VEIL_BODY=vec3(.24,.17,.36), VEIL_NEAR=vec3(.036,.024,.060);
const vec3 VEIL_LIT=vec3(.52,.42,.70), VEIL_FIRE=vec3(.14,.06,.34);
float ring(float d, float beat){
  // Two rings are always on their way. Each thins out as it travels.
  float front=fract(beat*.5)*1.1, w=d-front, fade=max(0.,1.-front);
  return exp(-w*w*900.)*fade*fade+.35*exp(-max(0.,-w)*9.)*step(w,0.)*fade*fade*fade;
}
vec3 surface(vec2 p, vec4 land, float h, float level, float lake, vec2 eye, out float shore){
  float time=uView.w, beat=uPart[0].x;
  vec3 c=texture2D(uRock,strip(p)).rgb; c*=c;
  float lum=dot(c,vec3(.3,.5,.2));
  c=mix(vec3(lum),c,1.18)*(.30+1.25*lum);
  shore=1.-smoothstep(.02,.18,h);
  float pipes=smoothstep(.45,.55,land.b), voice=smoothstep(.20,.24,land.b)*(1.-pipes);
  float hit=exp(-fract(beat)*3.4), rank=clamp(land.b*2.-1.,0.,1.);
  // Pipes swell on the beat, the tall ones most.
  c+=c*pipes*(.25+3.2*hit*rank*rank);
  vec3 hue=mix(vec3(.30,.10,.72),vec3(.08,.34,.72),voice);
  float clear=.35+.65*smoothstep(.06,.34,abs(eye.x));
  float a=ring(land.g,beat), b=ring(land.g,beat+1.);
  c+=hue*(a+b)*(1.-pipes)*(.05+2.4*lum)*clear*1.15;
  // Dust lifts off the crests.
  float dust=smoke(vec2(p.x*7.-time*.10,p.y*9.+time*.22));
  c+=vec3(.05,.036,.075)*smoothstep(.55,.85,dust)*(.3+lum*3.)*clear;
  return c;
}`,
};
