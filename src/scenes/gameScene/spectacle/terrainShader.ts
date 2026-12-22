import { shaderSource } from '@/config/shaderSource';
import { PARTS } from './grounds/ground';

export const LAMPS = 4;

/**
 * A world from above, in one quad. The height sheet gives parallax, and the ground supplies its own
 * `surface`, the constants for its air and veil, and the level of whatever fills its low places.
 */
export const terrainShader = (ground: string) =>
  shaderSource(`
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 outTexCoord;
uniform sampler2D uRock;
uniform sampler2D uRelief;
uniform sampler2D uDetail;
uniform sampler2D uNoise;
uniform vec4 uView;  // half width and height in strip widths, travel, seconds
uniform vec4 uVeil;  // ash cover, ground, exposure, detail
uniform vec4 uLake;  // centre from the view centre, radius, rise
uniform vec4 uLamp[${LAMPS}]; // position from the view centre, radius, strength
uniform vec3 uHue[${LAMPS}];
uniform vec4 uPart[${PARTS}]; // whatever this ground moves

const float LONG = 2.;
vec2 strip(vec2 p){ return vec2(clamp(p.x,.002,.998), clamp(fract(p.y/LONG),.0004,.9996)); }
// Height fills the left half of the sheet, soft masks the right.
float rise(vec2 p){ return texture2D(uRelief, strip(p)*vec2(.5,1.)).r; }
vec4 relief(vec2 p){ return vec4(rise(p),texture2D(uRelief, strip(p)*vec2(.5,1.)+vec2(.5,0.)).gb,1.); }
// One fetch each: the sheet repeats every sixteen cells. See noiseSheet.ts.
float noise(vec2 p){ return texture2D(uNoise,p*.0625).r; }
float smoke(vec2 p){ return texture2D(uNoise,p*.0625).g; }

${ground}
void main(){
  vec2 eye=(outTexCoord*2.-1.)*uView.xy;
  float time=uView.w;
  vec3 c=vec3(0.);
  float alpha=0.;
  if(uVeil.y>.5){
    vec2 p=vec2(.5,uView.z)+eye;
    float h;
    vec2 toLake=eye-uLake.xy;
    float lake=FLOOD*uLake.w*(1.-smoothstep(uLake.z*.35,uLake.z,length(toLake)+.03*(noise(p*11.)-.5)));
    float level=LEVEL+lake*.6, sink=lake*1.9;
    if(uVeil.w>.5){
      // March down through the relief. High ground leans outwards and overtakes the river.
      float top=1.;
      vec2 q=p-eye*DEPTH;
      h=max(rise(q)-sink,level);
      for(int i=0;i<9;i++){
        if(h>=top) break;
        top-=.1111; q=p-eye*DEPTH*top; h=max(rise(q)-sink,level);
      }
      // Halve the last step until the edge of a cliff is sharp.
      float above=top+.1111;
      for(int i=0;i<4;i++){
        float half_=(top+above)*.5;
        if(max(rise(p-eye*DEPTH*half_)-sink,level)>=half_) top=half_; else above=half_;
      }
      p-=eye*DEPTH*top;
    }
    vec4 land=relief(p);
    h=land.r-sink;
    float shore=0.;
    c=surface(p,land,h,level,lake,eye,shore);
    for(int i=0;i<${LAMPS};i++){
      vec4 lamp=uLamp[i];
      if(lamp.w<=0.) continue;
      float reach=1.-min(1.,length(eye-lamp.xy)/max(lamp.z,.001));
      c+=uHue[i]*reach*reach*lamp.w*(c*3.4+.012);
    }
    // Smoke gathers in the deep ground and drifts faster than the rock.
    float haze=smoke(vec2(p.x*3.2+time*.03,p.y*2.6-time*.05)+land.b);
    float edgeward=smoothstep(.16,.5,abs(eye.x));
    vec3 air=mix(AIR,AIR_LIT,shore*.6);
    c=mix(c,air,smoothstep(.45,.8,haze)*(.26+.34*edgeward));
    c*=uVeil.z;
    c=sqrt(c/(1.+c*.28));
    alpha=1.;
  }
  if(uVeil.x>0.){
    // The ash bank opens from the centre and rushes past the hull.
    vec2 far=vec2(eye.x*3.1,eye.y*2.3+time*.8), near=vec2(eye.x*2.,eye.y*1.5+time*1.7);
    vec2 curl=vec2(smoke(far*1.7+time*.1),smoke(far*1.7+9.-time*.08))-.5;
    float bank=smoke(far+curl*1.6);
    float lit=bank-smoke(far+curl*1.6+vec2(.10,.16));
    float front=smoke(near+curl*2.4+4.);
    float ash=smoothstep(1.02-uVeil.x*1.12,1.16-uVeil.x*1.02,mix(bank,front,.4)+.42*uVeil.x);
    ash=max(ash,smoothstep(.93,1.,uVeil.x));
    vec3 body=mix(VEIL_DARK,VEIL_BODY,smoothstep(.28,.72,bank));
    body+=VEIL_LIT*clamp(lit*3.2,0.,1.)*(.55+.45*eye.y/uView.y);
    body=mix(body,VEIL_NEAR,smoothstep(.52,.74,front)*.72);
    body+=VEIL_FIRE*(1.-smoothstep(.2,.45,bank))*(.5-.5*eye.y/uView.y);
    c=mix(c,body*uVeil.z,ash);
    alpha=max(alpha,ash);
  }
  gl_FragColor=vec4(c*alpha,alpha);
}`);
