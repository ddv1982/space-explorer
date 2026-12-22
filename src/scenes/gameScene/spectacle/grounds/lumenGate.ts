import type { Ground } from './ground';

/** The first descent: rivers of ice over the night side, with the aurora standing in curtains around the ship. */
export const lumenGate: Ground = {
  file: 'lumen-gate',
  veil: 0x0d2a30,
  ember: 0x7dffd0,
  casts: 'nothing',
  portrait: 0.84,
  source: `
const float LEVEL=0., FLOOD=0., DEPTH=.13;
const vec3 AIR=vec3(.006,.030,.042), AIR_LIT=vec3(.006,.030,.042);
const vec3 VEIL_DARK=vec3(.010,.046,.066), VEIL_BODY=vec3(.050,.270,.260), VEIL_NEAR=vec3(.010,.052,.080);
const vec3 VEIL_LIT=vec3(.36,1.10,.78), VEIL_FIRE=vec3(.20,.10,.42);
/** One hanging sheet of light seen from inside. It folds, and rays climb away from its lower edge. */
vec3 curtain(vec2 eye, float at, float pace, float seed, float time){
  float y=eye.y+uView.z*pace;
  float fold=(smoke(vec2(y*1.15+seed,seed+time*.020))-.5)*.34+(smoke(vec2(y*3.6-seed,time*.045+seed))-.5)*.085;
  float d=eye.x-at-fold, away=at<0.?-d:d;
  // Sharp on the side of the lane, long and soft on the far side.
  float hem=exp(-max(0.,-away)*46.), reach=exp(-max(0.,away)*(5.2+3.*sin(y*2.+seed)));
  float ray=smoke(vec2(y*17.+d*3.,seed+away*.7+time*.06)), fine=smoke(vec2(y*46.+d*5.,seed*2.-time*.10));
  float light=hem*reach*(.26+1.5*smoothstep(.36,.78,ray)*(.55+.75*fine));
  light*=.55+.65*smoothstep(.30,.70,smoke(vec2(y*1.7-time*.05,seed+3.)));
  vec3 hue=mix(vec3(.10,1.05,.62),vec3(.10,.55,.95),smoothstep(.0,.16,away));
  hue=mix(hue,vec3(.62,.20,.95),smoothstep(.12,.36,away));
  return hue*light+vec3(.55,1.2,.85)*exp(-d*d*5200.)*(.12+.5*ray)*light;
}
vec3 surface(vec2 p, vec4 land, float h, float level, float lake, vec2 eye, out float shore){
  float time=uView.w, side=smoothstep(.05,.34,abs(eye.x)); shore=0.;
  vec3 c=texture2D(uRock,strip(p)).rgb; c*=c;
  float open=smoothstep(.4,.9,land.b);
  // Far below the ice: weather over a dark sea.
  vec2 far=eye*1.5+vec2(.0,uView.z*.22);
  float cloud=smoke(far*2.3)*.62+smoke(far*6.1+3.)*.38;
  vec3 night=vec3(.003,.016,.040)+vec3(.020,.066,.104)*smoothstep(.42,.72,cloud);
  c=mix(c*(.30+.28*side),night,open);
  // Now and then a facet turns into the light.
  c+=(1.-open)*c*pow(max(0.,sin(time*.8+land.g*47.)),24.)*3.4*uVeil.w;
  if(uVeil.w>.5){
    vec3 sky=curtain(eye,-.235,.42,1.7,time)+curtain(eye,.265,.50,5.3,time)+.75*curtain(eye,.43,.62,9.1,time)+.7*curtain(eye,-.41,.58,12.4,time);
    // The ice below takes its colour from whatever hangs above it.
    c+=c*sky*2.1*(1.-open)+sky*(.20+.38*side);
  } else c+=vec3(.02,.16,.12)*side*(.4+.6*smoke(eye*3.+vec2(0.,uView.z)));
  return c;
}`,
};
