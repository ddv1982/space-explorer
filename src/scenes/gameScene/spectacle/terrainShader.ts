import { shaderSource } from '@/config/shaderSource';

export const LAMPS = 4;

/**
 * Cinderreach from above, in one quad. The height sheet gives parallax and floods itself with lava,
 * so raising the level turns the river into a crater lake without a second painting.
 */
export const terrainShader = shaderSource(`
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 outTexCoord;
uniform sampler2D uRock;
uniform sampler2D uRelief;
uniform sampler2D uCrust;
uniform vec4 uView;  // half width and height in strip widths, travel, seconds
uniform vec4 uVeil;  // ash cover, ground, exposure, detail
uniform vec4 uLake;  // centre from the view centre, radius, rise
uniform vec4 uLamp[${LAMPS}]; // position from the view centre, radius, strength
uniform vec3 uHue[${LAMPS}];

const float LONG = 2.;
vec2 strip(vec2 p){ return vec2(clamp(p.x,.002,.998), clamp(fract(p.y/LONG),.0004,.9996)); }
vec4 relief(vec2 p){ return texture2D(uRelief, strip(p)); }
float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float noise(vec2 p){ vec2 i=floor(p),u=fract(p); u=u*u*(3.-2.*u);
  return mix(mix(hash(i),hash(i+vec2(1.,0.)),u.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),u.x),u.y); }
float smoke(vec2 p){ return .54*noise(p)+.27*noise(p*2.1+7.)+.13*noise(p*4.3+3.)+.06*noise(p*8.9); }

void main(){
  vec2 eye=(outTexCoord*2.-1.)*uView.xy;
  float time=uView.w;
  vec3 c=vec3(0.);
  float alpha=0.;
  if(uVeil.y>.5){
    vec2 p=vec2(.5,uView.z)+eye;
    float h;
    vec2 toLake=eye-uLake.xy;
    float lake=uLake.w*(1.-smoothstep(uLake.z*.35,uLake.z,length(toLake)+.03*(noise(p*11.)-.5)));
    float level=.127+lake*.6, sink=lake*1.9;
    if(uVeil.w>.5){
      // March down through the relief. High ground leans outwards and overtakes the river.
      const float DEPTH=.24;
      float top=1.;
      vec2 q=p-eye*DEPTH;
      h=max(relief(q).r-sink,level);
      for(int i=0;i<9;i++){
        if(h>=top) break;
        top-=.1111; q=p-eye*DEPTH*top; h=max(relief(q).r-sink,level);
      }
      vec2 back=p-eye*DEPTH*(top+.1111);
      float over=h-top, under=(top+.1111)-max(relief(back).r-sink,level);
      p=mix(q,back,clamp(over/max(over+under,.001),0.,1.));
    }
    vec4 land=relief(p);
    h=land.r-sink;
    c=texture2D(uRock,strip(p)).rgb; c*=c; float lum=dot(c,vec3(.3,.5,.2)); c*=.36+3.2*lum; c=mix(c,c*vec3(.55,.78,1.7),smoothstep(.09,.012,lum)); c*=.75+.5*h;
    float molten=1.-smoothstep(level-.012,level+.004,h);
    float shore=exp(-max(0.,h-level)*26.);
    // Two phases of the same crust travel downstream, so the plates never stretch.
    vec2 flow=vec2(.02*sin(p.y*7.),-.055);
    float a=fract(time*.21), b=fract(time*.21+.5);
    vec2 lava=vec2(p.x*1.05,p.y*1.7)+.05*vec2(noise(p*9.),noise(p*9.+5.));
    float first=texture2D(uCrust,fract(lava+flow*a*1.4)).g, second=texture2D(uCrust,fract(lava+.37+flow*b*1.4)).g;
    float plate=mix(first,second,abs(2.*a-1.));
    float depth=clamp((level-h)*16.,0.,1.);
    // The current runs hottest along its bends and wherever the crust has torn open.
    float heat=smoothstep(.36,.78,noise(vec2(p.x*7.+sin(p.y*5.),p.y*4.+time*.10))*.7+.3*noise(p*17.+vec2(0.,time*.2)))*.8+.2*depth;
    float joint=1.-smoothstep(.10,.34+.10*heat,plate);
    float beat=.88+.12*sin(time*1.7+p.y*11.);
    float seam=pow(joint,2.2);
    vec3 fire=mix(vec3(.018,.007,.016),vec3(.085,.013,.013),heat)*(.35+1.1*plate);
    fire+=vec3(1.25,.15,.012)*joint*(.10+.62*heat);
    fire+=vec3(2.6,1.15,.22)*seam*heat*heat;
    fire*=beat;
    float edge=1.-smoothstep(0.,.05,abs(level-.004-h));
    fire+=vec3(1.9,.52,.06)*edge*(.35+.65*heat);
    c+=vec3(.62,.105,.016)*shore*(1.-molten)*(.55+.45*land.b);
    c=mix(c,fire,molten);
    c+=vec3(.5,.10,.02)*lake*shore;
    for(int i=0;i<${LAMPS};i++){
      vec4 lamp=uLamp[i];
      float reach=1.-min(1.,length(eye-lamp.xy)/max(lamp.z,.001));
      c+=uHue[i]*reach*reach*lamp.w*(c*3.4+.012);
    }
    // Smoke gathers in the deep ground and drifts faster than the rock.
    float haze=smoke(vec2(p.x*3.2+time*.03,p.y*2.6-time*.05)+land.b);
    float edgeward=smoothstep(.16,.5,abs(eye.x));
    vec3 air=mix(vec3(.095,.030,.052),vec3(.30,.075,.05),shore*.6);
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
    vec3 body=mix(vec3(.050,.026,.048),vec3(.27,.115,.115),smoothstep(.28,.72,bank));
    body+=vec3(.62,.20,.075)*clamp(lit*3.2,0.,1.)*(.55+.45*eye.y/uView.y);
    body=mix(body,vec3(.045,.022,.040),smoothstep(.52,.74,front)*.72);
    body+=vec3(.55,.10,.015)*smoothstep(.45,.2,bank)*(.5-.5*eye.y/uView.y);
    c=mix(c,body*uVeil.z,ash);
    alpha=max(alpha,ash);
  }
  gl_FragColor=vec4(c*alpha,alpha);
}`);
