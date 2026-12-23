import { shaderSource } from '../shaderSource.ts';

/** Seconds into the descent when the swallow passes overhead. */
export const overhead = 24;

/** Size of the target it is drawn in. It is all soft light, so it can be shown many times larger. */
export const SWALLOW_WIDTH = 1280;
export const SWALLOW_HEIGHT = 800;

/** A swallow of aurora light, seen from the front: curtains that hang from two wings, over open sky. */
export const lightSwallow = shaderSource(`
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 outTexCoord;
uniform sampler2D uAir;
uniform vec4 uPose; // clock, wing stroke from -1 to 1, unfolding, lean from -1 to 1
vec3 air(vec2 p){
  return texture2D(uAir,(vec2(.5,297.5)+vec2(511.,-255.)*fract(p))/vec2(512.,298.)).rgb;
}
float sq(float x){return x*x;}
uniform vec2 uGuise; // how much of it is only a reflection, and only a hint in the ribbons
void main(){
  float t=uPose.x,stroke=uPose.y,open=uPose.z;
  vec2 p=(outTexCoord-vec2(.5,.56))*vec2(2.,1.25);
  // The lake pulls its picture apart in level lines.
  p.x+=uGuise.x*(.011*sin(p.y*58.-2.3*t)+.006*sin(p.y*131.+3.1*t));
  float side=p.x<0.?-1.:1.;
  // The wing on the inside of its turn is the nearer one.
  float span=.95*mix(.16,1.,open)*(1.-.09*abs(uPose.w)+.09*side*uPose.w);
  float s=abs(p.x)/span;
  // Shoulder, wrist, then the long hand of the wing: a scythe that lags behind the stroke.
  float arm=sqrt(s*s+.0016);
  float hand=smoothstep(.22,1.05,s);
  float edge=.03+.125*sin(1.5708*min(1.,arm/.36))*(1.+.55*stroke)+hand*(.27*stroke-.06)-.2*hand*hand+.008*sin(8.*s-1.7*t)*s;
  float below=edge-p.y;
  // The feathers sweep outward, and the wing narrows to a blade.
  float sweep=s-below*(.12+.75*s);
  float quill=abs(fract(sweep*15.)-.5)*2.;
  float taper=clamp(1.-s,0.,1.);
  float chord=(.035+.3*pow(taper,.8))*(1.-.34*quill*smoothstep(.12,.4,s))*smoothstep(0.,.2,taper);
  float inside=1.-smoothstep(.93,1.,s);
  float cloth=smoothstep(-.006,.016,below)*inside;
  // Rays run through it as they do in a real curtain, and stir with the stroke.
  vec2 lane=vec2(sweep*1.05+side*.19+.012*sin(9.*below+t),t*.021+side*.3);
  float ray=air(lane).r*.6+air(vec2(lane.x*3.1,lane.y+.4)).g*.4;
  float fine=air(vec2(sweep*6.1-.05*t*side,.13+below*.1)).g;
  float silk=smoothstep(.2,.8,ray);
  float feather=1.-smoothstep(chord*.55,chord*1.12+.002,below);
  float veil=cloth*((.24+.62*silk+.42*fine*silk)*feather*mix(1.,.5,clamp(below/max(.03,chord),0.,1.))+.2*silk*exp(-below*7.));
  // Long threads of light trail far below the wing.
  float thread=cloth*exp(-below*3.1)*smoothstep(.5,.9,ray)*(1.-smoothstep(0.,.6,abs(s-.4)));
  float rim=inside*exp(-abs(below)*mix(75.,150.,s))*(.18+.82*silk)*smoothstep(.03,.2,s);
  // A slim body, seen from below: a torpedo between the shoulders.
  vec2 b=p-vec2(0.,.03+.02*stroke);
  float along=clamp((.066-b.y)/.29,0.,1.);
  // A beak, a small round head, then full shoulders.
  float girth=1.12*(.0125*smoothstep(0.,.13,along)+.017*smoothstep(.1,.34,along)*(1.-smoothstep(.34,1.,along))-.009*smoothstep(.5,1.,along));
  float body=(1.-smoothstep(-.018,.016,abs(b.x)-girth))*smoothstep(0.,.06,along)*(1.-smoothstep(.35,1.,along));
  // The tail opens as a fan and splits into two long streamers.
  float down=clamp((-.07-b.y)/.46,0.,1.);
  float outer=.011+.075*down+.15*down*down+.016*sin(6.*down-1.9*t+side)*down;
  float inner=outer*smoothstep(.02,.42,down)-.012*(1.-down);
  float x=abs(p.x);
  float plume=smoothstep(-.012,.006,x-inner)*(1.-smoothstep(-.006,.012,x-outer));
  float tail=plume*smoothstep(0.,.1,down)*pow(1.-down,1.5)*(.55+.45*air(vec2(x*2.2/max(.02,outer)*.12,.3+.03*t)).g);
  // It carries the night with it: stars shine through the wings.
  body*=1.-.6*uGuise.x-uGuise.y;
  tail*=1.-uGuise.y;
  float star=air(vec2(s*side*.83+.017*t,p.y*.9+.2)).b;
  float stars=sq(star)*star*veil*(.6+.4*sin(4.*t+s*70.));

  float depth=clamp(below/max(.05,chord*1.6),0.,1.);
  vec3 jade=vec3(.16,.98,.62),ice=vec3(.8,1.,.93),teal=vec3(.08,.62,.78),violet=vec3(.52,.26,.95),rose=vec3(1.,.42,.72);
  vec3 hue=mix(jade,teal,smoothstep(.08,.42,depth));
  hue=mix(hue,violet,smoothstep(.3,.78,depth));
  hue=mix(hue,rose,.75*smoothstep(.5,.95,s)*smoothstep(-.1,.5,depth));
  vec3 c=hue*veil*1.12+mix(teal,violet,.55)*thread*.42+mix(hue,ice,.7)*rim*.75;
  c=mix(c,mix(jade,ice,.55)*(.82+.3*ray),body*.74);
  c+=mix(mix(jade,ice,.3),mix(teal,violet,.6),smoothstep(0.,.6,down))*tail*.85;
  c+=vec3(1.,.97,.86)*stars*1.6;
  // A breath of light around the whole figure.
  c+=jade*.1*exp(-dot(p*vec2(1.5,3.4),p*vec2(1.5,3.4)))*open;
  float wave=air(vec2(p.x*.55+.013*t,p.y*3.7-.05*t)).r;
  c*=mix(1.,.42+.8*smoothstep(.36,.62,wave),uGuise.x);
  // On bright water it is the dark under the wings that draws it.
  float shade=uGuise.x*.62*inside*smoothstep(-.05,.01,below)*(1.-smoothstep(chord*.7,chord*1.5+.03,below));
  c+=vec3(0.,.1,.16)*shade;
  // Nothing may touch the edge of the target.
  vec2 frame=smoothstep(vec2(0.),vec2(.05,.07),outTexCoord)*smoothstep(vec2(0.),vec2(.05,.07),1.-outTexCoord);
  c*=frame.x*frame.y;
  // Nearly solid at its core, so that a lamp in the bay does not shine through its heart.
  gl_FragColor=vec4(c,min(.8,max(shade*frame.x*frame.y,.7*max(c.r,max(c.g,c.b)))));
}`);
