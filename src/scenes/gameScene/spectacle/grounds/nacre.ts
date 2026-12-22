import type { Ground } from './ground';

/** Above a grown leviathan. Its back fills the view, and light runs down its flanks like a slow thought. */
export const nacre: Ground = {
  file: 'nacre',
  detail: '/assets/materials/crust.webp',
  veil: 0x0c2a22,
  ember: 0x7dffd0,
  source: `
const float LEVEL=0., FLOOD=0., DEPTH=.24;
const vec3 AIR=vec3(.020,.110,.090), AIR_LIT=vec3(.030,.130,.105);
const vec3 VEIL_DARK=vec3(.016,.062,.050), VEIL_BODY=vec3(.10,.34,.26), VEIL_NEAR=vec3(.012,.050,.042);
const vec3 VEIL_LIT=vec3(.50,.86,.62), VEIL_FIRE=vec3(.34,.30,.10);
vec3 surface(vec2 p, vec4 land, float h, float level, float lake, vec2 eye, out float shore){
  float time=uView.w, away=smoothstep(.10,.42,abs(p.x-.5));
  // One wingbeat every nine seconds. The tips travel furthest.
  vec2 q=p; q.y+=.020*away*sin(time*.70-abs(p.x-.5)*7.); q.x+=.006*sin(time*.35+p.y*3.);
  vec4 skin=uVeil.w>.5?relief(q):land;
  vec3 c=texture2D(uRock,strip(q)).rgb; c*=c;
  float lum=dot(c,vec3(.3,.5,.2)), open=smoothstep(.4,.6,skin.b);
  shore=open*.5;
  float side=smoothstep(.06,.32,abs(eye.x));
  // Its own lights are greener than anything the sun does.
  float lamp=smoothstep(.10,.40,c.g-c.r*1.15)*(1.-open);
  float run=fract(skin.g*2.4+time*.16), wave=exp(-run*5.)+.25;
  vec3 hide=c*(.42+1.15*lum)*mix(.72,1.05,side);
  hide=mix(hide,c*(.45+2.3*wave),lamp);
  // Pearl shifts colour as it passes under the pilot.
  hide*=mix(vec3(1.),.86+.22*cos(vec3(0.,2.1,4.2)+skin.g*30.+eye.x*9.+time*.4),(1.-lamp)*side*.8);
  // Cloud below, slow and deep.
  vec2 drift=p*vec2(3.4,2.8)+vec2(time*.020,-time*.050);
  float bank=smoke(drift+.6*(smoke(drift*1.9+4.)-.5)), lit=bank-smoke(drift+vec2(.09,-.07));
  vec3 sky=mix(vec3(.010,.060,.058),vec3(.075,.240,.175),smoothstep(.34,.72,bank))+vec3(.42,.44,.22)*max(0.,lit)*1.2;
  sky*=mix(.62,1.,side);
  // Lightning far down in the cloud.
  float storm=smoothstep(.985,1.,sin(time*.83)*sin(time*2.17+1.))*uVeil.w;
  sky+=vec3(.20,.44,.36)*storm*smoothstep(.45,.75,bank);
  c=mix(hide,sky,open);
  // Wisps slide over its back.
  float wisp=smoke(p*vec2(5.,2.6)+vec2(-time*.05,-time*.34));
  return mix(c,vec3(.10,.26,.20),smoothstep(.62,.90,wisp)*.34*(.35+.65*side));
}`,
};
