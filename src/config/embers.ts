import { ventPositions } from './vents.ts';

const distance = (x: string) =>
  `min(abs(${x}-${ventPositions[0]}.),min(abs(${x}-${ventPositions[1]}.),abs(${x}-${ventPositions[2]}.)))`;

export const embersGround = `
  // Let the hot braid rise to the causeway at each crossing. Its surface
  // is pulled through the turns while the broken flanks stay fixed.
  float vent=${distance('p.x')};
  float heat=1.-smoothstep(20.,132.,vent);
  surface+=vec3(.85,.21,.03)*heat*(.46+grain)*edge*(1.-cold);
  float valley=smoothstep(2140.,2600.,p.x)*(1.-smoothstep(4150.,4510.,p.x));
  // Outside the canyon the bank still leaks. Lava threads run down the open cliff wherever the crust has torn.
  float lap=p.x*(6.2831853/uStrip.y);
  float rift=smoothstep(-1.05,-.2,sin(lap*9.+1.1)+.7*sin(lap*23.))*smoothstep(150.,420.,abs(p.x-uLanding));
  float leak=max(valley*uWater.x,rift);
  if(leak>0. && depth>12.){
    float x=p.x;
    float fold=sin(.026*x+2.6*sin(.007*x));
    float bed=depth+6.*fold+28.*(grain-.49);
    float branch=cos(.0043*x);
    // Independent distributaries pool under the vents, split around
    // shelves, then disappear under cooled plates in the foreground.
    float head=mix(85.+30.*sin(.009*x+2.*branch),42.+7.*fold,heat);
    float pool=111.+43.*branch+11.*cos(.021*x);
    float foot=136.+36.*sin(.013*x+2.1*cos(.005*x));
    vec3 split=abs(bed-vec3(head,pool,foot));
    float bank=min(split.x,min(split.y*.8,split.z*1.6));
    float cell=floor(x/310.), seed=fract(sin(cell*12.9898)*43758.55);
    float thread=abs(mod(x,310.)-155.-70.*(seed-.5)+13.*sin(depth*.031+seed*40.)+17.*(grain-.5)-.12*depth);
    float drop=thread-4.*seed+60.*(1.-smoothstep(head-6.,head+10.,bed))+90.*step(.72,seed);
    bank=min(bank+9.*(1.-valley),drop*(1.1+.0016*depth));
    float reach=smoothstep(18.,42.,depth)*(1.-smoothstep(mix(300.,121.,valley),mix(460.,229.,valley),depth));
    // The same eruption that lights the dome floods the distributaries.
    // A ribbon of fused sky runs behind each advancing front.
    float flood=smoothstep(.04,.77,uFilm+.24*heat-.17*grain);
    float stream=bank-(6.+2.*fold+4.*heat+3.*branch+19.*flood);
    // Its light climbs the rock on either side.
    glare=leak*reach*exp(-.052*max(0.,stream))*(.1+1.5*grain*grain)*vec3(.74,.17,.035);
    if(reach>0. && stream<45.){
      float glow=1.-smoothstep(0.,45.,stream);
      vec2 flow=vec2(x*.0041-uTime*.017,bank*.013+fold*.02+depth*.003);
      float crust=texture2D(uStone,abs(fract(flow)*2.-1.)).r;
      float gap=smoothstep(.38,.72,grain*.8+crust*.53+.19*heat+.32*flood);
      float molten=(1.-smoothstep(-3.,4.,stream))*gap;
      vec3 fire=mix(vec3(.54,.054,.009),vec3(1.,.49,.065),smoothstep(.26,.65,crust+.24*heat));
      fire+=vec3(.0,.25,.13)*smoothstep(.59,.89,crust)*molten;
      float rim=exp(-abs(stream+6.+6.*crust)*.34);
      fire+=flood*(vec3(.19,.62,.35)*rim+vec3(.41,.19,.04)*grain);
      fire=mix(fire,mirror*vec3(.57,.74,.99)+vec3(.29,.067,.088),flood*smoothstep(4.,22.,-stream)*.78);
      vec3 shore=vec3(.13,.05,.058)*grain+vec3(.47,.087,.015)*grain*glow;
      float cover=reach*glow;
      surface=mix(surface,mix(shore,fire,molten),smoothstep(.0,.63,cover));
      fade=max(fade,leak*cover);
    }
  }`;

export const embersSky = `
  if(PLANET==WORLD_EMBERS && uRig.z>0.){
    // Project the headlight and the ash columns on the same road as the tracks.
    float x=uRig.x+uv.x*uLight.w*uRig.z;
    float y=uRig.y-(1.-uv.y)*uRig.z;
    if(uTrail.x>0. && y<285.){
      float lift=1.-smoothstep(10.,112.,${distance('x')});
      if(lift>0.){
        vec2 heat=air(vec2(x*.0016,y*.002-uClimate.x*.13)).rg-.5;
        float column=lift*uTrail.x*(1.-smoothstep(24.,285.,y))*smoothstep(-90.,16.,y);
        vec2 ripple=vec2(uv.x,p.y)+heat*vec2(.01,.005)*column;
        vec3 mirage=texture2D(uDome,clamp(ripple,.001,.999)).rgb;
        sky=mix(sky,mirage,column)+vec3(.34,.067,.006)*column*(.59+heat.r+uWeather.z);
      }
    }
    if(uCanyon>0.){
      // Two basalt outcrops at different depths pass in front of the caldera.
      // Keep the chipped rim and the fractured faces on the same coordinates.
      float ahead=x-uTrail.w;
      float side=uTrail.w<3200.?1.:-1.;
      float farX=(x-.64*uTrail.w)*.00074;
      float nearX=(x-.21*uTrail.w)*.0011;
      vec2 strata=air(vec2(farX,.19)).rg-.5;
      vec2 fault=air(vec2(nearX*.58+.031*uv.y,.43)).rg-.5;
      vec2 rock=vec2(nearX*.46+uv.y*.053,y*.00051);
      float slab=texture2D(uInterior,abs(fract(rock)*2.-1.)).r;
      float grit=texture2D(uInterior,abs(fract(rock*vec2(-2.31,1.3)+.21)*2.-1.)).r;
      float scale=.68*slab+.32*grit;
      float gap=1.-uCanyon;
      // The leading flank clears first. At the outer entrance it is the
      // receding flank that stays open back toward the landing pad.
      float mouth=abs(uTrail.w-3200.)>1870.?-side:side;
      float lead=mouth*clamp(ahead/(.42*uRig.z*uLight.w),-1.,1.);
      float drop=1.22*smoothstep(.33,.67,gap+.27*lead+.12*fault.x);
      float farRim=.895+.26*strata.x+.095*strata.y+.035*(grit-.5)-drop;
      float rim=.72+.51*fault.x+.17*fault.y+.051*(slab-.5)-drop;
      float wall=smoothstep(-.003,.003,farRim-uv.y);
      float face=smoothstep(-.003,.003,rim-uv.y);
      float kiln=smoothstep(-2600.,-1410.,-abs(uTrail.w-3200.)+ahead*.27*side);
      vec3 fire=vec3(1.,.23,.055);
      float seam=exp(-19.*abs(uv.y-farRim));
      vec3 farRock=vec3(.055,.032,.064)+scale*vec3(.16,.087,.089);
      farRock+=fire*((.25+scale)*(.15+.45*kiln)*(1.-uv.y)+seam*scale*.43);
      vec3 cliff=vec3(.011,.013,.036)+scale*scale*vec3(.22,.15,.23);
      float glow=exp(-.005*max(0.,y-28.))*(.12+.78*kiln);
      cliff+=fire*scale*(.48+fault.x)*glow;
      cliff+=fire*scale*scale*exp(-27.*abs(uv.y-rim))*(.65+.5*kiln);
      float ray=ahead*uRig.w;
      float beam=smoothstep(30.,88.,ray)*(1.-smoothstep(112.,315.,ray));
      float cone=1.-smoothstep(.0,1.,abs(y-42.-.1*ray)/(16.+.31*abs(ray)));
      cliff+=vec3(1.,.71,.39)*beam*cone*scale*.85;
      // Lavafalls: thin and slow on the far wall, broad and close on the near one.
      for(int i=0;i<2;i++){
        bool close=i==1;
        float along=x-(close?.21:.64)*uTrail.w;
        float pitch=close?930.:610.;
        float cell=floor(along/pitch), seed=fract(sin(cell*12.9898+float(i)*4.1)*43758.55);
        float tall=(close?rim:farRim)-.02*seed;
        float drop=tall-uv.y;
        float off=abs(mod(along,pitch)-pitch*(.3+.4*seed)+(close?7.:4.)*sin(drop*15.+seed*30.)+24.*(grit-.5));
        float width=(close?15.:7.)*(.7+.6*seed)*(.8+.9*max(0.,drop));
        float body=smoothstep(0.,.02,drop);
        vec2 pour=vec2(along*.004,uv.y*1.7+uClimate.x*(close?.21:.12)+seed);
        float crust=texture2D(uInterior,abs(fract(pour)*2.-1.)).r;
        float melt=(1.-smoothstep(width*.55,width,off+width*.5*crust))*body;
        vec3 heat=mix(vec3(.95,.17,.02),vec3(1.,.74,.27),smoothstep(.35,.75,1.-crust+.35*exp(-off*.16)));
        vec3 spill=vec3(.85,.19,.04)*exp(-off/(close?90.:46.))*(.15+scale)*smoothstep(-.12,.1,drop);
        if(close) cliff=mix(cliff+spill*.8,heat,melt);
        else farRock=mix(farRock+spill*.7,heat*.72,melt);
      }
      sky=mix(mix(sky,farRock,wall),cliff,face);
    }
  }`;
