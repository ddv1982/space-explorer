import type { Ground } from './ground';

/** A cracked geode. Light wanders through the blades and each facet flashes once as the ship passes over. */
export const korraVale: Ground = {
  file: 'korra-vale',
  detail: '/assets/materials/crust.webp',
  veil: 0x140d24,
  ember: 0x66ffe0,
  source: `
const float LEVEL=0., FLOOD=0., DEPTH=.17;
const vec3 AIR=vec3(.040,.022,.078), AIR_LIT=vec3(.020,.070,.090);
const vec3 VEIL_DARK=vec3(.040,.024,.062), VEIL_BODY=vec3(.17,.11,.27), VEIL_NEAR=vec3(.030,.020,.050);
const vec3 VEIL_LIT=vec3(.26,.46,.52), VEIL_FIRE=vec3(.30,.05,.20);
vec3 surface(vec2 p, vec4 land, float h, float level, float lake, vec2 eye, out float shore){
  float time=uView.w;
  vec3 c=texture2D(uRock,strip(p)).rgb; c*=c;
  float lum=dot(c,vec3(.3,.5,.2)), gem=smoothstep(.2,.3,land.g), id=(floor(land.b*8.)+.5)/8.;
  vec3 tint=c/max(max(c.r,max(c.g,c.b)),.02);
  c=max(vec3(0.),mix(vec3(lum),c,1.+.55*gem))*(.26+1.5*lum);
  shore=1.-smoothstep(.02,.15,h);
  // A slow wave of light runs up the canyon, a little late in every blade.
  float wave=.5+.5*sin(p.y*7.-time*.9+id*5.);
  float spine=smoothstep(.55,1.,land.g);
  c+=tint*tint*gem*(.05+.42*spine*spine)*pow(wave,3.)*(.3+smoothstep(.08,.42,abs(eye.x)));
  // One facet catches the sun at one place in the view.
  float turn=(eye.y-(fract(id*5.)-.5)*.6)*16.;
  c+=(tint*.5+.5)*gem*exp(-turn*turn)*smoothstep(.10,.34,lum)*.42;
  // Mineral water glows in the joints far below.
  vec2 drift=vec2(noise(p*7.+time*.12),noise(p*7.+4.-time*.1))*.06;
  float joint=1.-smoothstep(.10,.36,texture2D(uDetail,fract(p*vec2(1.3,1.3)+drift)).g);
  c+=vec3(.010,.13,.12)*joint*shore*(.35+.65*wave)*(1.-gem);
  return c;
}`,
};
