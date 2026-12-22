import { library, lit } from './library';

/** Ilyra from above: rafts of pale ice and leaning crystal on a sea so still that it holds the whole sky. */
export const floes =
  library +
  /* glsl */ `
const vec3 SUN=vec3(.62,.34,.46), KEY=vec3(2.05,1.70,1.62), SKY=vec3(.16,.27,.56);
const float RISE=.26, TAU=6.2831853;
/** Crystal groups: where, lean and size. */
const vec4 CROWNS[6]=vec4[6](vec4(.115,.18,.6,1.1),vec4(.900,.50,2.6,1.),vec4(.075,.80,1.2,.9),vec4(.915,1.12,2.2,1.15),vec4(.130,1.45,.2,1.),vec4(.870,1.78,3.,.85));
float canalX(float y){ float t=y*3.14159265; return .5+.045*sin(t+2.)+.03*sin(2.*t); }
vec3 raft(vec2 p){
  vec2 bent=p+.018*vec2(noise(p,7.)-.5,noise(p+3.,7.)-.5);
  vec2 c=plates(bent,8.), small=plates(bent+.2,23.); float side=abs(p.x-canalX(p.y));
  float keep=smoothstep(.17,.44,side)*1.30-.18;
  float big=step(c.y,keep)*smoothstep(.085,.115,c.x), bit=step(small.y,keep*.62)*smoothstep(.16,.22,small.x)*.45;
  return vec3(max(big,bit),big>bit?c.x-.085:(small.x-.16)*.4,big>bit?c.y:small.y);
}
float crown(vec2 p, out float id, out float facet){
  float h=0.; id=0.; facet=0.;
  for(int i=0;i<6;i++){
    vec2 q=p-CROWNS[i].xy; q.y-=LONG*floor(q.y/LONG+.5); q/=CROWNS[i].w; if(length(q)>.15) continue;
    for(int k=0;k<9;k++){
      float r=hash(vec2(float(i)+1.,float(k)+2.)), a=float(k)*2.39996+float(i), lean=CROWNS[i].z+(r-.5)*1.3;
      vec2 o=vec2(cos(a),sin(a))*.018*sqrt(float(k))*1.5; vec2 d=q-o;
      // A prism lying back: long axis, then its cross-section of flat faces.
      float along=d.x*cos(lean)+d.y*sin(lean), across=-d.x*sin(lean)+d.y*cos(lean);
      float size=(k==0?1.:.34+.45*r), long_=.092*size, wide=.0155*size+.002;
      float u=along/long_; if(u<-.12||u>1.) continue;
      float taper=wide*(1.-smoothstep(.72,1.,u)*.98); float v=across/max(taper,.0002); if(abs(v)>1.) continue;
      float face=abs(v)<.38?1.:1.-(abs(v)-.38)/.62*.55;
      float top=(.16+.66*size*max(0.,u))*face; if(top>h){ h=top; id=r; facet=v<-.38?0.:v>.38?2.:1.; }
    }
  }
  return h;
}
float relief(vec2 p){
  vec3 r=raft(p); float id,f; float c=crown(p,id,f);
  float h=0.;
  if(r.x>0.){
    float drift=fbm(p,16.);
    h=.085*r.x+.05*smoothstep(0.,.03,r.y)+.045*drift*r.x;
    // Pressure ridges and old cracks.
    h+=.05*pow(1.-abs(2.*noise(p,13.)-1.),7.)*r.x-.022*smoothstep(.02,.0,plates(p,31.).x)*r.x;
  }
  return max(h,c);
}
vec3 glow(vec2 p, float h){
  float id,f; float c=crown(p,id,f); vec3 light=vec3(0.);
  if(c>=h-.001&&c>0.) light+=mix(vec3(.10,.42,1.05),vec3(.85,.28,.95),id)*(.18+.55*pow(1.-min(1.,c*1.3),3.));
  vec3 r=raft(p);
  // Light caught under the thin edge of the ice.
  if(r.x>0.&&c<=0.) light+=vec3(.05,.34,.52)*smoothstep(.030,.0,r.y)*.55;
  return light;
}
vec4 paint(vec2 p, float h, vec3 n){
  float id,f; float c=crown(p,id,f), wear=fbm(p,30.); vec3 r=raft(p);
  if(c>=h-.001&&c>0.){
    vec3 tint=mix(vec3(.40,.66,.95),vec3(.86,.60,.98),id); tint*=f<.5?.55:f>1.5?1.05:.82;
    return vec4(tint*(.7+.4*wear),.85);
  }
  if(r.x>0.){
    vec3 ice=mix(vec3(.46,.56,.78),vec3(.84,.92,.98),smoothstep(.3,.7,wear+.2*(r.z-.5)));
    ice=mix(ice,vec3(.16,.40,.62),smoothstep(.035,.0,plates(p,31.).x)*.55);
    return vec4(ice*.86,.35);
  }
  return vec4(vec3(.030,.040,.095),.5);
}
vec3 sheet(vec2 p, float h){
  float soft=h*2.;
  for(int i=0;i<16;i++){ float a=float(i)*2.39996; soft+=relief(p+vec2(cos(a),sin(a))*(1.+float(i)*.2)/uSize.x); }
  float near_=0.;
  for(int i=0;i<24;i++){ float a=float(i)*2.39996; near_+=step(.03,relief(p+vec2(cos(a),sin(a))*(.004+.0012*float(i)))); }
  // Green: ice close by, for the ring of ripples around it. Blue: open water.
  return vec3(soft/18.,near_/24.,1.-smoothstep(.004,.02,h));
}
` +
  lit;
