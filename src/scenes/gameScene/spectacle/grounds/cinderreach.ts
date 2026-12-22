import type { Ground } from './ground';

/** A lava canyon. The height sheet floods itself, so raising the level turns the river into a crater lake. */
export const cinderreach: Ground = {
  file: 'cinderreach',
  detail: '/assets/materials/crust.webp',
  veil: 0x1c0e16,
  ember: 0xff7a2a,
  source: `
const float LEVEL=.127, FLOOD=1., DEPTH=.24;
const vec3 AIR=vec3(.095,.030,.052), AIR_LIT=vec3(.30,.075,.05);
const vec3 VEIL_DARK=vec3(.050,.026,.048), VEIL_BODY=vec3(.27,.115,.115), VEIL_NEAR=vec3(.045,.022,.040);
const vec3 VEIL_LIT=vec3(.62,.20,.075), VEIL_FIRE=vec3(.55,.10,.015);
vec3 surface(vec2 p, vec4 land, float h, float level, float lake, vec2 eye, out float shore){
  float time=uView.w;
  vec3 c=texture2D(uRock,strip(p)).rgb; c*=c;
  float lum=dot(c,vec3(.3,.5,.2)); c*=.36+3.2*lum;
  c=mix(c,c*vec3(.55,.78,1.7),(1.-smoothstep(.012,.09,lum))); c*=.75+.5*h;
  float molten=1.-smoothstep(level-.012,level+.004,h);
  shore=exp(-max(0.,h-level)*26.);
  if(molten>0.){
  // Two phases of the same crust travel downstream, so the plates never stretch.
  vec2 flow=vec2(.02*sin(p.y*7.),-.055);
  float a=fract(time*.21), b=fract(time*.21+.5);
  vec2 lava=vec2(p.x*1.05,p.y*1.7)+.05*vec2(noise(p*9.),noise(p*9.+5.));
  float first=texture2D(uDetail,fract(lava+flow*a*1.4)).g, second=texture2D(uDetail,fract(lava+.37+flow*b*1.4)).g;
  float plate=mix(first,second,abs(2.*a-1.));
  float depth=clamp((level-h)*16.,0.,1.);
  // The current runs hottest along its bends and wherever the crust has torn open.
  float heat=smoothstep(.30,.72,noise(vec2(p.x*7.+sin(p.y*5.),p.y*4.+time*.10))*.7+.3*noise(p*17.+vec2(0.,time*.2)))*.8+.2*depth;
  float joint=1.-smoothstep(.10,.34+.10*heat,plate);
  float beat=.88+.12*sin(time*1.7+p.y*11.);
  float seam=pow(joint,2.2);
  vec3 fire=mix(vec3(.018,.007,.016),vec3(.085,.013,.013),heat)*(.35+1.1*plate);
  fire+=vec3(1.25,.15,.012)*joint*(.10+.62*heat);
  fire+=vec3(2.6,1.15,.22)*seam*heat*heat;
  fire*=beat;
  float edge=1.-smoothstep(0.,.05,abs(level-.004-h));
  fire+=vec3(1.9,.52,.06)*edge*(.35+.65*heat);
  c=mix(c,fire,molten);
  }
  c+=vec3(.62,.105,.016)*shore*(1.-molten)*(.55+.45*land.b);
  c+=vec3(.5,.10,.02)*lake*shore;
  return c;
}`,
};
