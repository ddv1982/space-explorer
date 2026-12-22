import { library } from './library';

/** Inside Mira's hurricane: two walls of cloud, shelf upon shelf, and the open ocean between them. */
export const eyewall =
  library +
  /* glsl */ `
const vec3 MOON=normalize(vec3(.50,.42,.72)), KEY=vec3(.86,1.10,1.32), SKY=vec3(.055,.135,.27);
const float RISE=.36;
float eyeX(float y){ float t=y*3.14159265; return .5+.035*sin(t+1.)+.022*sin(2.*t+.4); }
/** Heads of cloud: soft domes with smaller ones budding on them. */
float billow(vec2 p, float f){
  float s=0., a=.56;
  for(int i=0;i<5;i++){
    vec2 q=p*f, c=floor(q); float r=LONG*f, best=0.;
    for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){
      vec2 g=c+vec2(x,y), w=vec2(g.x,mod(g.y,r)); vec2 o=.1+.8*hash2(w+f*1.3); float size=.75+.40*hash(w+f*2.9);
      float d=length(q-g-o)/size, dome=max(0.,1.-d*d); dome*=.75+.25*hash(w+5.);
      // Neighbours melt together instead of meeting in a crease.
      best=best+dome*dome*(1.15-best*.55);
    }
    s+=a*min(1.15,best*.72); f=floor(f*2.2); a*=.46;
  }
  return s;
}
/** The wall leans back in terraces the wind has cut. */
float wall(vec2 p){
  float side=abs(p.x-eyeX(p.y)), ragged=.10*(fbm(p,4.)-.5)+.035*(fbm(p,15.)-.5);
  float up=smoothstep(.145,.50,side+ragged), steps=up*3.6+.5*up*(noise(p,5.)-.5);
  return mix(up,(floor(steps)+smoothstep(.1,.95,fract(steps)))/3.6,.45);
}
vec2 bent(vec2 p){ return p+.035*vec2(fbm(p,5.)-.5,fbm(p+3.,5.)-.5); }
float relief(vec2 p){
  float w=wall(p); if(w<=.002) return 0.;
  vec2 q=bent(p); float puff=billow(q,5.);
  float low=smoothstep(0.,.16,w);
  // Down by the water the heads are smaller and stand apart, so the edge is never a plain slope.
  return w*(.26+.62*puff)+low*(1.-.6*w)*(.17*puff+.15*billow(q+.37,11.))+.035*(fbm(q,60.)-.5)*low;
}
vec3 sea(vec2 p){
  vec2 q=p+.014*vec2(fbm(p,9.)-.5,fbm(p+2.,9.)-.5);
  float deep=fbm(q,5.), swell=1.-abs(2.*fbm(vec2(q.x+q.y*.25,q.y),26.)-1.), fine=1.-abs(2.*fbm(q+5.,58.)-1.);
  vec3 c=mix(vec3(.005,.026,.060),vec3(.010,.062,.104),smoothstep(.30,.70,deep));
  c+=vec3(.010,.045,.062)*(swell*swell*swell+.6*fine*fine*fine);
  // Foam where two swells meet.
  c+=vec3(.20,.32,.38)*pow(swell,14.)*pow(fine,3.)*smoothstep(.40,.65,noise(p,10.));
  return c;
}
void main(){
  vec2 p=vec2(gl_FragCoord.x/uSize.x, LONG*gl_FragCoord.y/uSize.y);
  float px=1./uSize.x, h=relief(p);
  if(uPass==1){
    float soft=h*2.;
    for(int i=0;i<20;i++){ float a=float(i)*2.39996; soft+=relief(p+vec2(cos(a),sin(a))*(1.+float(i)*.35)*px); }
    // Green: how thick the cloud is, for lightning inside it. Blue: open water.
    ink=vec4(soft/22.,billow(bent(p),6.)*smoothstep(0.,.5,wall(p)),1.-smoothstep(.0,.06,h),1.);
    return;
  }
  // Two scales of slope: the heads, and the frayed skin on them.
  vec3 n=vec3(0.,0.,1.);
  for(int i=0;i<2;i++){
    float e=px*(i==0?1.5:7.);
    vec2 g=vec2(relief(p+vec2(e,0.))-relief(p-vec2(e,0.)), relief(p+vec2(0.,e))-relief(p-vec2(0.,e)))/(2.*e);
    n+=normalize(vec3(-g*RISE,1.))*(i==0?.45:1.);
  }
  n=normalize(n);
  // Moonlight sinks into cloud, so a shadow fades in with depth.
  float depth=0.;
  for(int i=1;i<=40;i++){ float s=float(i)*.0065; depth+=max(0.,relief(p+MOON.xy*s)*RISE-(h*RISE+s*MOON.z*.8)); }
  float shade=exp(-depth*7.), open=0.;
  for(int i=0;i<40;i++){ float a=float(i)*2.39996, r=.004+.09*pow(float(i)/40.,1.4); open+=clamp((relief(p+vec2(cos(a),sin(a))*r)-h)*RISE/r,0.,1.4); }
  open=exp(-open/40.*2.6);
  float face=.5+.5*dot(n,MOON); face*=face;
  vec3 cloud=mix(vec3(.62,.74,.90),vec3(.96,.98,1.),smoothstep(.1,.9,h));
  // Out of the moonlight a cloud is still round: the sky lights its crown and the sea its flank.
  float crown=pow(max(0.,n.z),3.), flank=.5+.5*dot(n,normalize(vec3(-.7,-.3,.35)));
  vec3 c=cloud*(SKY*(.10+1.15*open*open)*(.35+1.1*crown)+vec3(.02,.15,.19)*flank*flank*open*(1.-.6*shade)+KEY*face*shade*(.25+.75*open));
  // Thin edges let the moon through.
  c+=KEY*.16*exp(-h*9.)*shade;
  float cover=smoothstep(.0,.075,h);
  c=mix(sea(p)*(.35+.65*shade),c,cover);
  c=c/(1.+c*.3);
  ink=vec4(pow(c,vec3(1./2.2)),1.);
}
`;
