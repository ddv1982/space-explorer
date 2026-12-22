/** Cinderreach from above. One strip repeats along the flight axis; the sides never repeat. */
export const canyon = /* glsl */ `#version 300 es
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
float ridge(vec2 p, float f){ float s=0., a=.5, w=1.; for(int i=0;i<6;i++){ float n=1.-abs(2.*noise(p,f)-1.); n*=n*w; w=clamp(n*1.8,0.,1.); s+=a*n; f*=2.; a*=.52; } return s; }
// Distance to the nearest joint between basalt plates, and a value for each plate.
vec2 plates(vec2 p, float f){
  p*=f; vec2 i=floor(p), u=fract(p); float r=LONG*f, a=9., b=9., id=0.;
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){
    vec2 g=vec2(x,y), c=i+g; c.y=mod(c.y,r);
    vec2 o=hash2(c+f); float d=length(g+.1+.8*o-u);
    if(d<a){ b=a; a=d; id=hash(c+3.1); } else if(d<b) b=d;
  }
  return vec2(b-a, id);
}
float river(float y){ float t=y*3.14159265; return .5+.155*sin(t+.4)+.062*sin(2.*t+2.1)+.026*sin(5.*t); }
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
float relief(vec2 p){
  vec2 warp=vec2(fbm(p,3.),fbm(p+4.7,3.))-.5;
  vec2 q=p+warp*vec2(.2,.24);
  float d=abs(q.x-river(q.y))/(1.+.9*(noise(p,3.)-.5));
  float bed=.04+.05*noise(p,4.);
  float t=max(0.,d-bed), dry=smoothstep(0.,.03,t);
  float crag=eroded(q,4.), fine=eroded(p+warp*.05,14.);
  // A broken bank, one deep terrace, then mountains that leave the frame.
  float climb=1.-exp(-t*3.4);
  float shelf=climb*5.+crag*1.3; climb=mix(climb,(floor(shelf)+smoothstep(.2,.8,fract(shelf))-crag*1.3)/5.,.5*dry);
  float h=climb*(.34+.62*crag)+.1*crag*dry+.075*(fine-.4)*dry;
  vec2 cell=plates(p+warp*.12+(vec2(noise(p,30.),noise(p+3.,30.))-.5)*.02,22.);
  float slab=(1.-smoothstep(.06,.2,t))*dry;
  h+=slab*(.4+.6*noise(p,9.))*((cell.y-.5)*.05-.022*(1.-smoothstep(0.,.1,cell.x)));
  // Lava follows a few joints away from the river, and islands break the current.
  vec2 vein=plates(p+warp*.24,4.);
  float reach=1.-smoothstep(.02,.2,t+.16*noise(p,7.));
  h-=.3*(1.-smoothstep(.0,.05+.05*noise(p,9.),vein.x))*reach*dry;
  h+=.13*smoothstep(.6,.78,noise(p+9.,12.))*(1.-dry)*smoothstep(.008,.04,d);
  return clamp(.1+h*.92,0.,1.);
}
const float LEVEL=.125;
void main(){
  vec2 p=vec2(gl_FragCoord.x/uSize.x, LONG*gl_FragCoord.y/uSize.y);
  float px=1./uSize.x, h=relief(p);
  if(uPass==1){
    // Height, slow-moving crust density, soot. The runtime floods the height to draw lava.
    // A deep bed keeps the shoreline sharp in eight bits.
    ink=vec4(max(0.,h-max(0.,LEVEL-h)*4.), fbm(p+2.2,16.), fbm(p+8.,5.), 1.); return;
  }
  const float RISE=.3;
  float e=px*1.2;
  vec2 g=vec2(relief(p+vec2(e,0.))-relief(p-vec2(e,0.)), relief(p+vec2(0.,e))-relief(p-vec2(0.,e)))/(2.*e);
  vec3 n=normalize(vec3(-g*RISE,1.));
  // Low red sun over the port rim. Long shadows describe the walls.
  vec3 sun=normalize(vec3(-.7,.5,.5));
  float shade=1.;
  for(int i=1;i<=44;i++){ float s=float(i)*.0045; float over=relief(p+sun.xy*s)*RISE-(h*RISE+s*sun.z); shade=min(shade,1.-smoothstep(-.003,.01,over)); if(shade<.01) break; }
  float open=0., ember=0.;
  for(int i=0;i<48;i++){
    float a=float(i)*2.39996, r=.003+.12*pow(float(i)/48.,1.5); vec2 o=vec2(cos(a),sin(a))*r;
    float q=relief(p+o); open+=clamp((q-h)*RISE/r,0.,1.6);
    // Molten rock lights only the faces turned towards it.
    float hot=1.-smoothstep(LEVEL-.01,LEVEL+.02,q);
    ember+=hot*max(0.,dot(n,normalize(vec3(o,.03+.4*max(0.,q-h)))))*exp(-r*20.);
  }
  open=exp(-open/48.*4.2); ember=ember/48.*3.;
  float strata=.5+.5*sin(h*150.+9.*fbm(p,7.));
  float dust=smoothstep(.72,.97,n.z)*smoothstep(.35,.7,fbm(p+3.,8.));
  vec3 rock=mix(vec3(.034,.024,.046),vec3(.098,.050,.074),smoothstep(.12,.62,h));
  rock=mix(rock,vec3(.150,.082,.098),dust*.55);
  rock*=(.8+.4*strata*(1.-n.z))*(.78+.44*fbm(p,48.));
  float key=max(0.,dot(n,sun));
  vec3 sky=vec3(.46,.34,.78)*(.35+.65*n.z);
  vec3 c=rock*(sky*open*.95+vec3(4.9,1.62,1.12)*pow(key,1.6)*shade);
  c+=rock*vec3(44.,8.2,1.2)*ember*(.35+.65*open);
  c+=vec3(.30,.065,.06)*pow(1.-n.z,2.5)*shade*key;
  if(uPass==2){ // Draft only: flood the river the way the game does.
    float hot=1.-smoothstep(LEVEL-.006,LEVEL+.006,h); float crust=smoothstep(.4,.62,fbm(p+2.2,16.)+.18*smoothstep(.02,.05,LEVEL-h+.02));
    c=mix(c,mix(vec3(2.6,.62,.06),vec3(.20,.035,.03),crust*.86),hot);
  }
  c=c/(1.+c*.3);
  ink=vec4(pow(c,vec3(1./2.2)),1.);
}`;
