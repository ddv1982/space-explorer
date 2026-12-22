import { library, lit } from './library';

/** Gearhaven from above: brass decks, buried cogs and pipework around a shaft with the furnaces under it. */
export const clockwork =
  library +
  /* glsl */ `
const vec3 SUN=vec3(-.62,.46,.62), KEY=vec3(4.3,2.7,1.45), SKY=vec3(.30,.44,.72);
const float RISE=.2;
float shaft(float y){ float t=y*3.14159265; return .5+.05*sin(t+.8)+.035*sin(2.*t+2.6); }
float box(vec2 p, vec2 b){ vec2 d=abs(p)-b; return length(max(d,0.))+min(max(d.x,d.y),0.); }

// A cog half sunk into the deck: teeth, rim, spokes and hub, as height above its seat.
float cog(vec2 q, float r, float teeth, float turn){
  float d=length(q), a=atan(q.y,q.x)+turn;
  float t=abs(fract(a*teeth/6.2831853)-.5)*2.;
  float edge=r*(.9+.1*smoothstep(.36,.58,t));
  float body=smoothstep(0.,.0024,edge-d);
  float spokes=abs(fract(a*6./6.2831853)-.5)*2.;
  float hole=smoothstep(.0,.003,min(d-r*.32,r*.68-d))*smoothstep(.22,.3,1.-spokes);
  float rim=smoothstep(r*.66,r*.7,d)*(1.-smoothstep(r*.8,r*.84,d));
  float hub=1.-smoothstep(r*.2,r*.22,d);
  return body*(.6+.4*max(rim,hub)-.95*hole);
}
// Which cog sits in this bay, if any.
float cogs(vec2 p, float f, float share, float size){
  float best=0.;
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){
    vec2 c=floor(p*f)+vec2(x,y), w=vec2(c.x,mod(c.y,LONG*f)); vec2 k=hash2(w+f*3.);
    if(k.x>share) continue;
    float r=size*(.55+.45*k.y)/f; vec2 q=p-(c+.3+.4*hash2(w+9.))/f;
    best=max(best,cog(q,r,floor(14.+18.*k.y),k.x*40.));
  }
  return best;
}
float pipes(vec2 p, float f){
  // Conduits run in straight lanes and step sideways at a coupling.
  float lane=p.x*f, i=floor(lane), step_=floor(p.y*2.+hash(vec2(i,3.)));
  float live=step(.6,hash(vec2(i,mod(step_,4.))+f));
  float d=abs(fract(lane)-.5);
  float band=smoothstep(.06,.02,abs(fract(p.y*12.+hash(vec2(i,1.)))-.5));
  return live*(sqrt(max(0.,1.-pow(d/(.2+.05*band),2.))));
}
float deck(vec2 p){
  vec4 a=panels(p,4.,3), b=panels(p+.13,8.,4), c=panels(p,24.,4);
  float h=.44+.24*a.y;
  h+=.10*(b.y-.5)*smoothstep(0.,.004,b.x);
  h+=.035*(c.y-.5)*smoothstep(0.,.0016,c.x);
  h-=.12*(1.-smoothstep(.002,.007,a.x));
  // Louvred vents on some plates.
  float louvre=step(.82,b.y)*smoothstep(.004,.008,b.x);
  h-=louvre*.05*smoothstep(.25,.4,abs(fract(p.y*90.)-.5));
  return h;
}
float relief(vec2 p){
  float mid=p.x-shaft(p.y), side=abs(mid);
  // Buttresses step the shaft wall in and out in square bays.
  float bay=floor(p.y*10.), jut=hash(vec2(mod(bay,LONG*10.),sign(mid)))*.035;
  float wall=side-.105-jut;
  float h=deck(p);
  // Bays sunk into the deck hold cogs and pipes.
  vec4 pit=panels(p+.31,3.,2);
  float well=step(.52,pit.y)*smoothstep(.012,.018,pit.x)*smoothstep(.03,.05,wall);
  float bed=.24+.12*pipes(p,34.);
  bed=max(bed,.2+.30*cogs(p,6.,.75,1.));
  h=mix(h,bed,well);
  h=max(h,(.2+.42*cogs(p,3.,.42,.95))*well);
  // Terraces fall to the shaft floor.
  float fall=smoothstep(.0,.004,wall)*.34+smoothstep(.03,.034,wall)*.33+smoothstep(.062,.066,wall)*.33;
  float ledge=.10+.05*step(.5,fract(p.y*40.))*smoothstep(-.02,-.004,wall)+.03*pipes(p+vec2(.011,0.),60.);
  h=mix(ledge*smoothstep(-.03,.0,wall),h,fall);
  // Bridges cross the shaft.
  float by=abs(fract(p.y*1.5+.17)-.5)/1.5;
  float span=(1.-smoothstep(.016,.018,by))*(1.-smoothstep(.0,.05,wall));
  float truss=.44+.06*step(.011,by)-.24*step(by,.0105)*step(.28,abs(fract((p.x+p.y)*34.)-.5))*step(.28,abs(fract((p.x-p.y)*34.)-.5));
  h=max(h,span*truss);
  return clamp(h,0.,1.);
}
vec3 glow(vec2 p, float h){
  float side=abs(p.x-shaft(p.y));
  // Furnace doors far below: short bars of fire in the dark, never a bright floor.
  vec2 q=vec2(p.x-shaft(p.y),p.y);
  vec2 cell=floor(q*vec2(34.,26.)), u=fract(q*vec2(34.,26.))-.5;
  float door=step(.80,hash(vec2(cell.x,mod(cell.y,52.))))*smoothstep(.36,.2,abs(u.x))*smoothstep(.22,.1,abs(u.y));
  float low=(1.-smoothstep(.04,.12,h))*(1.-smoothstep(.07,.12,side));
  vec3 c=vec3(1.3,.36,.05)*low*(door*.9+.03);
  vec4 plate=panels(p,24.,4);
  vec2 grid=p*vec2(150.,110.), pane=abs(fract(grid)-.5);
  float window=step(.9,plate.y)*step(.0035,plate.x)*step(pane.x,.3)*step(pane.y,.24)*step(.2,h)*step(.35,hash(floor(grid)));
  return c+vec3(1.5,.75,.2)*window*.6;
}
vec4 paint(vec2 p, float h, vec3 n){
  vec4 a=panels(p,4.,3), b=panels(p+.13,8.,4);
  float side=abs(p.x-shaft(p.y));
  float wear=fbm(p,20.), stain=fbm(p+3.,5.);
  vec3 brass=mix(vec3(.115,.060,.020),vec3(.205,.118,.040),fract(b.y*7.3));
  vec3 iron=vec3(.032,.034,.046);
  float clad=step(.42,fract(a.y*5.1));
  vec3 c=mix(iron,brass,clad);
  // One casting per cog, whatever deck it sits under.
  vec4 pit=panels(p+.31,3.,2);
  float well=step(.52,pit.y)*smoothstep(.012,.018,pit.x)*smoothstep(.14,.17,side);
  c=mix(c,mix(vec3(.10,.062,.026),vec3(.050,.050,.060),step(.7,fract(pit.y*9.))),well);
  // Deep machinery is one dark metal, so the decks read as a layer above it.
  float depth=smoothstep(.24,.42,h);
  c=mix(vec3(.060,.040,.030),c,depth);
  c=mix(c,vec3(.24,.20,.13),step(.9,fract(b.y*13.7))*depth);
  c=mix(c,vec3(.030,.105,.095),smoothstep(.52,.68,stain)*.75*(.4+.6*wear));
  c*=.6+.7*wear; c*=.30+.85*smoothstep(.05,.5,h);
  c*=mix(.16,1.,smoothstep(.10,.2,side));
  return vec4(c,.6*smoothstep(.62,.4,stain)*mix(.5,1.,clad));
}
vec3 sheet(vec2 p, float h){ return vec3(h,fbm(p+2.2,16.),fbm(p+8.,5.)); }
` +
  lit;

/** Two turning gears, unlit: normal in red and green, height in blue. Zero blue is empty space. */
export const gears =
  library +
  /* glsl */ `
float tooth(float a, float n){ return abs(fract(a*n/6.2831853)-.5)*2.; }
float gear(vec2 q, float n, float arms){
  float d=length(q), a=atan(q.y,q.x);
  float edge=mix(.885,.985,smoothstep(.34,.60,tooth(a,n)));
  float body=smoothstep(0.,.012,edge-d);
  float h=.55+.10*smoothstep(.0,.03,edge-d);
  h+=.16*(smoothstep(.64,.66,d)-smoothstep(.83,.85,d));
  h-=.05*step(.725,d)*step(d,.765);
  // Bolts around the rim, spokes with a raised spine, a stepped hub.
  float bolt=length(vec2((fract(a*n/6.2831853)-.5)*6.2831853/n*.8,d-.80)); h+=.07*(1.-smoothstep(.010,.016,bolt));
  float across=abs(fract(a*arms/6.2831853)-.5)*6.2831853/arms*d;
  float web=smoothstep(.105,.085,across-.05*smoothstep(.45,.64,d)-.04*smoothstep(.42,.28,d));
  float gap=smoothstep(.29,.31,d)*(1.-smoothstep(.62,.64,d));
  h+=.10*gap*smoothstep(.05,.03,across);
  h+=.24*(1.-smoothstep(.24,.27,d))-.12*(1.-smoothstep(.15,.17,d))+.2*(1.-smoothstep(.07,.10,d));
  h+=.012*(noise(q*.5+.5,60.)-.5);
  return h*body*(1.-gap*(1.-web));
}
void main(){
  vec2 u=gl_FragCoord.xy/uSize.y; float right=step(1.,u.x);
  vec2 q=(vec2(u.x-right,u.y)*2.-1.)*1.02; float n=mix(24.,16.,right), arms=mix(6.,5.,right);
  float e=2.2/uSize.y;
  float h=gear(q,n,arms);
  vec2 g=vec2(gear(q+vec2(e,0.),n,arms)-gear(q-vec2(e,0.),n,arms),gear(q+vec2(0.,e),n,arms)-gear(q-vec2(0.,e),n,arms))/(2.*e);
  vec3 m=normalize(vec3(-g*.16,1.));
  ink=vec4(m.xy*.5+.5,h,1.);
}`;
