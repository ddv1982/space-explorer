/** Noise shared by every painted ground. One strip repeats along the flight axis; the sides never repeat. */
export const library = /* glsl */ `#version 300 es
precision highp float;
uniform vec2 uSize;
uniform int uPass;
out vec4 ink;
const float LONG = 2.0; // strip length in widths

float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec2 hash2(vec2 p){ return vec2(hash(p), hash(p+71.7)); }
// Lattices wrap after LONG widths, so every octave needs an integer frequency.
float noise(vec2 p, float f){
  p*=f; vec2 i=floor(p), u=fract(p); u=u*u*u*(u*(u*6.-15.)+10.);
  float r=LONG*f;
  #define H(a,b) hash(vec2(i.x+a, mod(i.y+b, r))+f*7.13)
  return mix(mix(H(0.,0.),H(1.,0.),u.x), mix(H(0.,1.),H(1.,1.),u.x), u.y);
}
float fbm(vec2 p, float f){ float s=0., a=.5; for(int i=0;i<6;i++){ s+=a*noise(p,f); f*=2.; a*=.5; } return s; }
// Distance to the nearest joint between cells, and a value for each cell.
vec2 plates(vec2 p, float f){
  p*=f; vec2 i=floor(p), u=fract(p); float r=LONG*f, a=9., b=9., id=0.;
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){
    vec2 g=vec2(x,y), c=i+g; c.y=mod(c.y,r);
    vec2 o=hash2(c+f); float d=length(g+.1+.8*o-u);
    if(d<a){ b=a; a=d; id=hash(c+3.1); } else if(d<b) b=d;
  }
  return vec2(b-a, id);
}
// Water-cut gullies: each octave bends away from the slope of the last.
float eroded(vec2 p, float f){
  float s=0., a=.55; vec2 bend=vec2(0.);
  for(int i=0;i<6;i++){
    vec2 q=p+bend; float n=1.-abs(2.*noise(q,f)-1.);
    float e=.35/f; vec2 g=vec2(noise(q+vec2(e,0.),f)-noise(q-vec2(e,0.),f), noise(q+vec2(0.,e),f)-noise(q-vec2(0.,e),f));
    s+=a*n*n; bend+=g*.16/f; f*=2.; a*=.47;
  }
  return s;
}
// Rectangular panels cut from a square bay. Returns distance to the edge, id, and the position inside.
vec4 panels(vec2 p, float f, int cuts){
  vec2 c=floor(p*f), lo=c/f, size=vec2(1./f); c.y=mod(c.y,LONG*f); float id=hash(c+f*1.7);
  for(int i=0;i<cuts;i++){
    float cut=.25+.5*hash(vec2(id*91.7,float(i)+.5));
    bool wide=size.x>size.y*(.7+.6*hash(vec2(id,float(i)))); float at=wide?(p.x-lo.x)/size.x:(p.y-lo.y)/size.y; bool far=at>cut;
    if(wide){ lo.x+=far?cut*size.x:0.; size.x*=far?1.-cut:cut; } else { lo.y+=far?cut*size.y:0.; size.y*=far?1.-cut:cut; }
    id=hash(vec2(id*57.3+(far?1.7:.3),float(i)+9.));
  }
  vec2 u=(p-lo)/size, d=min(u,1.-u)*size;
  return vec4(min(d.x,d.y),id,u);
}
`;

/**
 * Lights a ground that supplies \`relief(p)\`, \`paint(p,h,n)\`, \`glow(p,h)\` and \`sheet(p,h)\`,
 * with \`SUN\`, \`KEY\`, \`SKY\` and \`RISE\` for its own hour of the day.
 */
export const lit = /* glsl */ `
void main(){
  vec2 p=vec2(gl_FragCoord.x/uSize.x, LONG*gl_FragCoord.y/uSize.y);
  float px=1./uSize.x, h=relief(p);
  if(uPass==1){ ink=vec4(sheet(p,h),1.); return; }
  float e=px*1.2;
  vec2 g=vec2(relief(p+vec2(e,0.))-relief(p-vec2(e,0.)), relief(p+vec2(0.,e))-relief(p-vec2(0.,e)))/(2.*e);
  vec3 n=normalize(vec3(-g*RISE,1.)), sun=normalize(SUN);
  float shade=1.;
  for(int i=1;i<=44;i++){ float s=float(i)*.0045; float over=relief(p+sun.xy*s)*RISE-(h*RISE+s*sun.z); shade=min(shade,1.-smoothstep(-.003,.006,over)); if(shade<.01) break; }
  float open=0.; vec3 bounce=vec3(0.);
  for(int i=0;i<48;i++){
    float a=float(i)*2.39996, r=.003+.1*pow(float(i)/48.,1.5); vec2 o=vec2(cos(a),sin(a))*r;
    float q=relief(p+o); open+=clamp((q-h)*RISE/r,0.,1.6);
    // Light from below reaches only the faces turned towards it.
    bounce+=glow(p+o,q)*max(0.,dot(n,normalize(vec3(o,.03+.4*max(0.,q-h)))))*exp(-r*22.);
  }
  open=exp(-open/48.*4.2);
  vec4 paintwork=paint(p,h,n); // rgb and polish
  float key=max(0.,dot(n,sun));
  vec3 half_=normalize(sun+vec3(0.,0.,1.));
  vec3 c=paintwork.rgb*(SKY*open*(.35+.65*n.z)+KEY*key*shade);
  c+=paintwork.rgb*KEY*pow(max(0.,dot(n,half_)),mix(6.,60.,paintwork.a))*paintwork.a*shade*1.6;
  c+=paintwork.rgb*bounce/48.*26.*(.3+.7*open)+glow(p,h);
  c=c/(1.+c*.3);
  ink=vec4(pow(c,vec3(1./2.2)),1.);
}`;
