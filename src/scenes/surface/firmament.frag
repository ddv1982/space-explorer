#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 outTexCoord;
uniform sampler2D uAir;
uniform sampler2D uLand;
uniform vec4 uEffects; // incident light, eruption, repair, lightning
uniform vec4 uSun; // day, dusk, local sun x, altitude
uniform vec4 uClimate; // clock, longitude, weather intensity, restoration
uniform vec4 uWorld; // level, region, blend position, detail
uniform vec4 uView;
const float tau=6.2831853;
vec3 air(vec2 p){
  return texture2D(uAir,(vec2(.5,255.5)+vec2(511.,-255.)*fract(p))/vec2(512.,256.)).rgb;
}
float sq(float a){return a*a;}
float halo(vec2 v,float scale){return 1./(1.+dot(v,v)*scale);}
vec3 star(vec2 q,vec2 at,float radius,vec3 colour){
  vec2 v=(q-at)*vec2(2.,1.);
  float d=length(v);
  float glare=halo(v,190.)+.28*halo(v*vec2(.27,12.),430.);
  return colour*(glare+1.-smoothstep(radius-.002,radius+.001,d));
}

// A lit sphere under a tilted ring plane. Rotate the cloud bands in object
// space so a moving camera never stretches the terminator or the rings.
vec3 satellite(vec3 sky,vec2 v,float r,vec3 hue,float ring,float eclipse){
  vec2 p=v/r;
  float d=length(p);
  vec2 a=mat2(.966,.259,-.259,.966)*p;
  float orbit=length(a*vec2(1.,5.6));
  if(abs(p.x)>3. || abs(p.y)>1.8)return sky;
  float rim=exp(-19.*abs(d-1.))+.18*exp(-4.*abs(d-1.));
  if(d<1.){
    vec3 n=vec3(p.x,-p.y,sqrt(max(0.,1.-d*d)));
    float light=max(0.,dot(n,normalize(vec3(.47-uSun.z,.54,-.22))));
    float detail=air(vec2(atan(n.x,n.z)/tau+.0018*uClimate.x,a.y*.58)).g;
    float band=sin(49.*a.y+2.7*detail);
    vec3 body=hue*(.22+.86*detail+.12*band)*light;
    body=mix(body,vec3(.012,.006,.04),eclipse);
    sky=mix(sky,body,(1.-smoothstep(.988,1.,d))*(.96-.19*uSun.x));
  }
  sky+=hue*rim*(.34+.63*eclipse);
  if(ring>0. && (d>=1. || a.y>0.)){
    float lanes=smoothstep(1.38,1.42,orbit)*(1.-smoothstep(2.15,2.4,orbit));
    float grains=.36+.14*sin(16.*orbit)+.09*sin(130.*orbit);
    sky=mix(sky,hue*1.35,ring*lanes*grains);
  }
  return sky;
}

vec3 palette(float w){
  if(w==1.)return vec3(.08,.75,.71);
  if(w==2.)return vec3(.25,.68,1.);
  if(w==3.)return vec3(1.,.22,.058);
  if(w==4.)return vec3(1.,.52,.17);
  if(w==5.)return vec3(1.,.34,.59);
  if(w==6.)return vec3(.94,.43,.20);
  if(w==7.)return vec3(.72,.46,1.);
  if(w==8.)return vec3(.52,.28,.96);
  if(w==9.)return vec3(1.,.61,.12);
  if(w==10.)return vec3(.72,.33,1.);
  if(w==11.)return vec3(.21,.85,.86);
  if(w==12.)return vec3(1.,.49,.47);
  if(w==13.)return vec3(.16,.91,.67);
  return vec3(1.,.58,.22);
}

// Hills at different depths travel at different speeds. Both frequency
// and offset repeat after one full circuit, including reverse travel.
vec3 mountains(vec3 sky,vec2 q,vec3 horizon,vec3 accent,float variation){
  float day=uSun.x,t=uClimate.x;
  vec3 dark=mix(vec3(.009,.025,.071),vec3(.061,.098,.184)+accent*.079,day);
  if(q.y<.15)return sky;
  for(int i=0;i<3;i++){
    float band=float(i);
    float x=q.x+sin(tau*uClimate.y)*(2.-band)*.043+variation*.41+.14*band;
    vec2 n=air(vec2(x*.83,.23*band+.08)).rg;
    vec2 peaks=air(vec2(x*3.1,.07*band+.62)).rg;
    float valley=.072*exp(-16.*sq(q.x-.52));
    float height=.388+.062*band-.215*n.r+.085*n.g-.065*peaks.g+valley;
    if(uWorld.x==12.)height+=.16*exp(-18.*sq(q.x-.54));
    height=max(.17,height);
    height+=.015*(air(vec2(x*13.,.6)).g-.5);
    float z=q.y-height;
    if(z<-.002)continue;
    vec2 rock=air(vec2(x*3.7+.66*q.y,1.3*q.y+band*.13)).rg;
    vec2 frost=air(vec2(x*13.+.22*rock.r,q.y*3.6)).rg;
    float face=smoothstep(.22,.74,rock.r+.47*rock.g+.2*frost.g-.22);
    float snow=(1.-smoothstep(.0,.089,z+.074*(frost.r-.4)))*face;
    vec3 stone=dark*(.5+.68*rock.g)+horizon*face*.22;
    stone+=mix(vec3(.14,.26,.46),vec3(1.,.84,.77),day)*snow*.75;
    float fog=clamp(.59-.205*band+z*2.6+.24*(frost.r-.5),0.,.97);
    sky=mix(sky,mix(stone,horizon,fog),smoothstep(-.002,.001,z));
  }
  float mist=air(vec2(q.x*.74-.014*t,1.93*q.y+.15*variation)).r;
  return mix(sky,horizon,.59*mist*exp(-136.*sq(q.y-.49)));
}

vec4 relief(float row,vec2 q){
  vec2 texel=vec2(.5+1535.*q.x,1439.5-row*480.-clamp(q.y*768.,0.,479.));
  return texture2D(uLand,texel/vec2(1536.,1440.));
}

vec3 scenery(vec3 sky,vec2 q,vec3 accent,float row,float blend){
  float t=uClimate.x,day=uSun.x,storm=uClimate.z,world=uWorld.x;
  float repaired=uEffects.z;
  vec4 a=relief(row,q);
  if(blend>0.)a=mix(a,relief(mod(row+1.,3.),q),blend);
  if(a.a<.004)return sky;
  vec3 c=a.rgb/a.a;
  vec2 n=air(q*vec2(4.,2.)).rg;
  float grain=air(q*vec2(16.,8.)+.16*n).g;
  float lit=(.74+.59*day)*(.59+.44*n.r+.39*grain);
  vec3 cool=vec3(.28,.44,.77);
  vec3 sun=mix(vec3(1.,.98,.93),vec3(1.,.6,.38),uSun.y);
  vec3 light=mix(cool,sun,day)*lit*uEffects.x;
  float signal=smoothstep(.72,.97,max(c.r,min(c.b,c.g)));
  vec3 glow=c*(.55+.33*sin(q.x*37.-t*1.6)+.66*repaired)*(.33+.84*(1.-day));
  vec3 rgb=c*light+glow*signal;
  rgb=mix(rgb,accent*(.085+.13*day),.13);
  if(world==5. || world==13. || world==11.)rgb+=accent*signal*.31*repaired;
  // Water and magma are encoded separately from stone and lit windows.
  float water=smoothstep(.53,.87,c.b-max(c.r,c.g));
  float lava=smoothstep(.52,.9,c.r-max(c.g,c.b));
  if(water+lava>.0){
    float direction=world==10.?-1.:1.;
    float path=direction*sqrt(max(.0,q.y))*4.-t*mix(.56,.105,lava);
    vec2 current=air(vec2(q.x*5.,path*.59)).rg;
    float strand=air(vec2(q.x*7.,.02)).g;
    float spray=sin(path*52.+strand*19.);
    float flux=current.r*.56+current.g*.53+.16*spray;
    vec3 foam=mix(vec3(.23,.41,.69),vec3(.91,.98,1.),day);
    vec3 river=foam*(.21+.77*flux+.48*strand+.28*storm);
    vec3 fire=mix(vec3(.49,.042,.01),vec3(1.6,.93,.12),smoothstep(.13,.96,flux));
    fire*=1.+.47*uEffects.y-.69*repaired;
    rgb=mix(rgb,mix(river,fire,lava),max(lava,water));
  }
  // The field repair leaves luminous seams on the floating islands,
  // warm shelters in the dunes and phosphorescent branches in the nursery.
  if(repaired>0. && (world==6. || world==10. || world==13.)){
    float band=air(vec2(q.x*3.,q.y*2.+n.g*.09)).r;
    float seam=exp(-abs(band-.53)*56.);
    vec3 vein=world==10.?vec3(.44,.25,1.):world==6.?vec3(.93,.43,.09):vec3(.12,.95,.66);
    rgb+=vein*(.13+.66*seam)*(.61+.39*grain);
  }
  rgb+=uEffects.w*.31;
  return mix(sky,rgb,a.a);
}

void main(){
  // Reconstruct the sky once. The landscape and both reflection paths
  // sample this same frame. Horizontal travel closes exactly on a lap.
  vec2 uv=vec2(outTexCoord.x,1.-outTexCoord.y);
  // Spend the width of the texture on the visible crop, even in portrait.
  vec2 q=vec2(uv.x*uView.x+uView.z,uv.y*.75);
  float t=uClimate.x,lon=uClimate.y,storm=uClimate.z,world=uWorld.x;
  float daylight=uSun.x,dusk=uSun.y;
  float phase=tau*lon;
  float pan=.032*sin(phase)+.013*sin(phase*3.);
  vec2 far=vec2(.07+.86*q.x+pan,q.y);
  float blend=smoothstep(.28,.72,uWorld.z+uv.x*.62);
  float variation=world*.27+sin(phase)*.086;
  vec3 accent=palette(world);
  vec3 zenith=vec3(.018,.035,.109)+accent*.16;
  vec3 horizon=mix(vec3(.94,.74,.72),accent,.41);
  if(world==1. || world==11.)horizon=vec3(.99,.74,.58);
  if(world==8. || world==10.)horizon=vec3(.76,.43,.98);
  if(world==3.)horizon=vec3(1.,.303,.14);
  vec3 base=mix(zenith,horizon,smoothstep(.0,.48,q.y))*(.86+.11*variation);
  float brightness=dot(base,vec3(.25,.62,.13));
  vec3 hue=mix(base,vec3(.94,.39,.2)*(brightness+.16),dusk*.68);
  vec3 night=mix(vec3(.004,.012,.048),vec3(.097,.205,.425),smoothstep(.0,.56,q.y));
  vec3 sky=mix(night+base*.09,hue*(.88+.38*q.y),daylight);
  vec2 wind=vec2(t*.012-lon,.003*t);
  vec2 s=far+vec2(.153*world,.127*world);
  vec3 galaxy=air(s*vec2(1.3,1.7));
  sky+=vec3(.32,.43,.91)*(1.-daylight)*sq(galaxy.r)*(.1+.17*galaxy.g);
  sky+=vec3(.82,.93,1.)*sq(galaxy.b)*(1.-daylight)*(.88+.12*sin(2.*t+q.x*343.));
  vec3 gold=vec3(1.,.65,.27);
  vec3 ice=vec3(.48,.83,1.);
  vec3 violet=vec3(.76,.44,1.);
  float altitude=.49-.23*max(0.,uSun.w);
  if(world==12.){
    float island=mix(float(uWorld.y==1.),float(uWorld.y==0.),blend);
    vec2 one=vec2(.435+(uSun.z-.5)*.13+.20*island,.236+.11*dusk);
    vec2 two=vec2(.62-(uSun.z-.5)*.13+.13*island,.17+.112*dusk+.035*sin(t*.065));
    sky+=daylight*(star(q,one,.058,gold)+star(q,two,.037,vec3(1.,.51,.46)));
  }else if(world==8. || world==3.){
    vec2 centre=world==8.?vec2(.5,.138):vec2(.382,.183);
    vec2 v=(far-centre)*vec2(2./.86,1.);
    sky=satellite(sky+halo(v,43.)*(world==8.?violet:gold)*.58,v,.093,world==8.?violet:vec3(1.,.32,.08),0.,1.);
  }else if(world!=10. && world!=2.){
    float side=world==7.||world==4.?1.:0.;
    vec2 centre=vec2(.635+.084*sin(world*1.7)+.035*sin(.026*t+world),.105+.056*cos(world+.043*t));
    if(world==7.)centre=vec2(.24,.09);
    vec3 tint=world==7.?violet:world==4.?gold:ice;
    if(world!=9. && world!=14. && world!=13.)sky=satellite(sky,(far-centre)*vec2(2./.86,1.),.098+.095*side,tint,side,0.);
    if(world==14. || world==9.) {
      vec2 at=vec2(.5,world==14.?.37:.25);
      float flare=.71+.26*sin(t*.8+galaxy.g*7.)+.32*uClimate.w;
      sky+=star(q,at,.073,gold)*(.4+.6*daylight)*flare;
    }else sky+=halo((q-vec2(uSun.z,altitude))*vec2(2.,1.),85.)*gold*daylight*.47;
  }
  // Opposing billow speeds and a lit lower edge give the banks volume.
  vec2 p=q*vec2(.92,1.18)+vec2(.11*world,world*.31);
  if(world==2. || world==10.){
    vec2 d=(q-vec2(.5+.028*sin(phase),.189))*vec2(2.,1.);
    float radius=length(d),a=2.2/(.25+radius)+t*.29;
    p=mat2(cos(a),-sin(a),sin(a),cos(a))*d*.51;
    if(world==10.) {
      float disc=length(d*vec2(1.,4.7));
      float ribbon=air(p+wind*.31).g;
      sky+=mix(violet,gold,ribbon)*(.44+.6*ribbon)*exp(-6.*abs(disc-.23));
      sky=mix(vec3(.008,.003,.026),sky,smoothstep(.143,.15,radius));
      sky+=violet*exp(-102.*abs(radius-.153));
      float lens=abs(d.y+.014*sin(d.x*8.)-.022*exp(-20.*d.x*d.x));
      sky+=mix(violet,gold,ribbon)*exp(-lens*87.)*(1.-smoothstep(.0,.68,radius))*(.48+ribbon);
    }else sky+=ice*.56*exp(-16.*radius);
  }
  vec2 upper=air(p-wind).rg;
  vec2 lower=air(p*vec2(.92,1.6)-wind*1.84+upper*.097).rg;
  float thickness=upper.r*.53+lower.r*.35+upper.g*.12;
  if(uWorld.w>.5)thickness+=.098*(air(p*3.1-wind*2.7).g-.5);
  float density=smoothstep(.423-.14*storm,.696,thickness);
  float silver=smoothstep(.39,.55,thickness)*(1.-smoothstep(.51,.68,thickness));
  vec3 sun=mix(vec3(1.,.87,.74),gold,dusk);
  vec3 shade=mix(vec3(.07,.105,.23),base*.54+vec3(.09,.13,.21),daylight);
  vec3 cloud=shade+sun*(.16+.77*daylight)*(.36*lower.g+.36*silver);
  if(world==3. || world==6.) cloud*=vec3(1.3,.73,.52);
  sky=mix(sky,cloud*(1.-storm*.42),density*(world==10.?.23:.65));
  // Crossfade the two real regions. The wrap from refuge to coast never
  // passes through the middle region or its taller volcano.
  float coast=mix(float(uWorld.y==0.),float(uWorld.y==2.),blend);
  float rim=mix(float(uWorld.y==1.),float(uWorld.y==0.),blend);
  float caldera=coast+rim;
  vec2 vent=mix(vec2(771.,289.),vec2(756.,227.),rim/max(caldera,.0001))/vec2(1536.,768.);
  if(world==3.) {
    float rise=vent.y-q.y;
    float foot=q.x-vent.x-.49*rise;
    vec2 column=air(vec2(foot*2.,q.y+.074*t)).rg;
    float smoke=smoothstep(.03,.13,rise)*(1.-smoothstep(.0,.09+.35*max(.0,rise),abs(foot+.083*(column.g-.5))));
    sky=mix(sky,vec3(.061,.026,.067)+vec3(.57,.14,.04)*column.g,smoke*smoothstep(.21,.6,column.r)*caldera);
  }
  sky+=silver*sun*(.036+.17*daylight)*lower.g;
  if(world==1. || world==7. || world==13.){
    float fold=q.x*9.+.47*sin(13.*q.x+.37*t)+.12*sin(40.*q.x-.43*t);
    float foot=.21+.08*sin(fold+.32*t)+.035*sin(fold*2.-t*.21);
    float rays=air(vec2(q.x*4.+lon-.022*t,foot*.34)).g;
    float curtain=exp(-abs(q.y-foot)*(q.y>foot?78.:9.));
    float echo=exp(-abs(q.y-foot-.075-.06*sin(fold*1.52-t*.17))*31.);
    sky+=mix(accent,vec3(.17,1.,.51),world==7.?0.:rays)*(curtain+.42*echo)*(.16+.96*rays*rays)*(1.-.33*daylight);
  }
  vec3 fog=mix(vec3(.072,.14,.29)+accent*.13,horizon,daylight);
  sky=mountains(sky,q,fog,accent,variation);
  float shaft=air(vec2(q.x*2.7+(q.x-uSun.z)*q.y*.77-wind.x,variation*.17)).r;
  sky+=sun*smoothstep(.43,.75,shaft)*smoothstep(.0,.44,q.y)*(.07+.22*daylight)*(1.-density);
  if(uEffects.z>.5 && (world==6. || world==10. || world==13.)){
    vec3 haloColour=world==10.?vec3(.39,.18,.85):world==6.?vec3(1.,.51,.14):vec3(.1,.69,.52);
    sky+=haloColour*exp(-140.*sq(q.y-.45))*(.15+.28*shaft);
  }
  sky=scenery(sky,q,accent,uWorld.y,blend);
  if(world==3.) {
    vec2 d=q-vent;
    float ash=air(vec2(d.x*3.,q.y+t*.17)).g;
    float jet=exp(-abs(d.x+.016*(ash-.5))*67.)*smoothstep(-.19,.01,d.y)*(1.-smoothstep(.0,.04,d.y));
    sky+=vec3(1.,.34,.056)*uEffects.y*(jet*(.42+ash)+.51*exp(-dot(d,d)*70.))*caldera;
  }
  if(world==1. || world==14.) {
    vec2 lamp=(world==1.?vec2(847.,233.):vec2(768.,169.))/vec2(1536.,768.);
    float dx=q.x-lamp.x-(lamp.y-q.y)*sin(t*.72)*1.23;
    float cone=smoothstep(.0,lamp.y,q.y)*(1.-smoothstep(lamp.y,lamp.y+.022,q.y));
    sky+=vec3(.97,.72,.28)*exp(-abs(dx)*50.)*cone*(.2+.65*uEffects.z)*coast;
  }
  float spray=air(vec2(q.x*2.-t*.015,q.y+t*.087)).g;
  sky=mix(sky,fog,.47*spray*exp(-abs(.56-q.y)*41.));
  sky+=uEffects.w*vec3(.32,.43,.59);
  gl_FragColor=vec4(sky,1.);
}
