import type { Ground } from './ground';

/** Broken islands above a black hole. The hole hangs still below the flight while the whole sky streams around it. */
export const omegaSpire: Ground = {
  file: 'omega-spire',
  detail: '/assets/planets/nebula-10.webp',
  veil: 0x140d2c,
  ember: 0xb48aff,
  casts: 'nothing',
  source: `
const float LEVEL=0., FLOOD=0., DEPTH=.24;
const vec3 AIR=vec3(.030,.018,.075), AIR_LIT=vec3(.030,.018,.075);
const vec3 VEIL_DARK=vec3(.030,.020,.070), VEIL_BODY=vec3(.20,.13,.40), VEIL_NEAR=vec3(.022,.015,.052);
const vec3 VEIL_LIT=vec3(.55,.42,.92), VEIL_FIRE=vec3(.42,.17,.08);
const float HOLE=.082;
float stars(vec2 q, float size){
  vec2 cell=floor(q), f=fract(q)-.5; float id=fract(sin(dot(cell,vec2(12.9898,78.233)))*43758.5);
  vec2 o=vec2(fract(id*71.3),fract(id*193.7))-.5;
  return step(.80,id)*(1.-smoothstep(0.,size,length(f-o*.7)))*(.4+4.*(id-.8));
}
vec3 below(vec2 eye, float time){
  vec2 q=eye-vec2(0.,.012); q.y*=1.10; float r=max(length(q),.001), a=atan(q.y,abs(q.x)<1e-5?1e-5:q.x);
  // Light passes the hole on a bent path, so the sky slides around it instead of behind it.
  vec2 bent=q*(1.-HOLE*HOLE*2.1/(r*r));
  vec2 sky=bent+vec2(0.,uView.z*.35);
  vec3 cloud=texture2D(uDetail,abs(fract(sky*vec2(.8,.5)+.5)*2.-1.)).rgb; cloud*=cloud;
  vec3 c=cloud*.75+vec3(.006,.004,.016);
  if(uVeil.w>.5) c+=vec3(.75,.80,1.)*(stars(sky*46.,.09)+.6*stars(sky*93.+7.,.13));
  // The disc: ribbons of gas that turn faster the closer they fall.
  float spin=time*.55/(1.+r*9.)+.42*log(r)*6.2831853;
  vec2 ribbon=vec2(cos(a+spin),sin(a+spin));
  float gas=smoke(ribbon*(3.2+r*7.)+vec2(r*26.,0.)), fine=smoke(ribbon*(7.+r*20.)+vec2(r*70.,4.));
  float disc=smoothstep(HOLE*1.16,HOLE*1.55,r)*(1.-smoothstep(.12,.36,r));
  float heat=1.-smoothstep(HOLE*1.1,.27,r);
  vec3 hue=mix(vec3(.34,.05,.62),mix(vec3(1.5,.20,.22),vec3(2.1,.92,.42),heat*heat),smoothstep(.05,.75,heat));
  // The side that turns towards the pilot is brighter.
  float beam=.62+.48*sin(a+2.4);
  c=mix(c,vec3(0.),disc*.8);
  c+=hue*disc*(.10+1.35*smoothstep(.34,.74,gas))*(.45+.9*fine)*beam*(.35+.95*heat);
  c*=smoothstep(HOLE*.97,HOLE*1.03,r);
  float rim=(r-HOLE*1.07)/HOLE;
  c+=vec3(1.25,.92,1.30)*exp(-rim*rim*900.)*(.75+.35*beam)+vec3(.45,.20,.75)*exp(-abs(rim)*9.)*.35*step(HOLE,r);
  return c;
}
vec3 surface(vec2 p, vec4 land, float h, float level, float lake, vec2 eye, out float shore){
  float time=uView.w; shore=0.;
  vec3 c=texture2D(uRock,strip(p)).rgb; c*=c;
  float lum=dot(c,vec3(.3,.5,.2)), open=smoothstep(.45,.75,land.b);
  // Veins in the rock answer each other like distant lightning.
  float vein=smoothstep(.05,.30,c.b-c.g*1.25);
  float flash=pow(max(0.,.5+.5*sin(time*1.7+land.g*31.)),6.);
  c=c*(.42+1.35*lum)*mix(1.,.55+1.9*flash,vein);
  // The disc lights every edge that faces it.
  c+=c*vec3(1.5,.62,.40)*(1.-smoothstep(.10,.42,length(eye)))*1.1;
  if(open>.0) c=mix(c,below(eye,time),open);
  return c;
}`,
};
