import { cyclones } from './cyclones.ts';

export const polarStorm = `
vec3 weatherArt(sampler2D art,vec2 q,float row,float ridge){
  vec3 original=paint(art,q);
  if(uWorld.x!=WORLD_LEVIATHAN||row>1.||q.y>=ridge)return original;
  float bank=row==0.?smoothstep(.20,.35,q.y):smoothstep(.37,.53,q.y);
  float mask=smoothstep(.004,.064,ridge-q.y)*(1.-bank);
  if(row==0.)mask*=1.-smoothstep(.60,.71,q.x)*smoothstep(.03,.18,q.y);
  else mask*=smoothstep(.07,.23,q.x);
  if(mask<=0.)return original;

  vec2 radius=row==0.?vec2(${cyclones[0].width},${cyclones[0].height}):vec2(${cyclones[1].width},${cyclones[1].height});
  vec2 d=(q-uEye)/radius;
  // Foreshorten the ceiling, not the source. Its near edge bows across
  // the view while the far side recedes towards the ice.
  vec2 p=vec2(.89*d.x,1.56*d.y+.135*d.x-.21*d.x*d.x);
  if(dot(p,p)>1.21)return original;
  float storm=uClimate.z;
  vec2 gust=air(vec2(.34*p.x-.009*uClimate.x,.62*p.y+.08*p.x)).rg-.5;
  p.y+=.09*gust.x+.042*gust.y;
  p.x+=p.y*(.085*uLife.x-.11*p.x);
  float r=length(p);
  // Fade on the warped radius before turning: the atlas is black
  // outside each unit disc and the two rows share a texture edge.
  if(r>=.97)return original;
  mask*=1.-smoothstep(.46+.12*gust.x,.97,r);
  float shear=(.42+.11*uLife.x)*(1.-r)-.21*p.x+.11*gust.x;
  vec3 clouds=cloudAt(turn(p,uTurn.y+shear),row);
  clouds=mix(clouds,original,.41*smoothstep(.22,.62,r));
  float depth=smoothstep(-.46,.24,p.y+.13*gust.x);
  clouds*=1.-(.13+.09*storm)*depth*(1.-clouds.g);

  // Sample the completed banks, not the coast. The far side of the
  // eyewall would otherwise carry the observatory into the sky.
  float h=p.y+.15*p.x+.28*p.x*p.x+.083*gust.x+.041*gust.y;
  float cover=smoothstep(-.19,-.025,h)*(1.-smoothstep(.085,.35,h));
  cover*=1.-smoothstep(.17,.58,abs(p.x));
  if(cover>0.){
    float reach=row==0.?.31+.78*h:.38+.91*h;
    vec2 wall=turn(vec2(0.,reach),uTurn.x-3.45*p.x+.14*gust.x);
    vec3 shelf=cloudAt(wall,row);
    float light=smoothstep(.24,.87,shelf.g);
    float lip=1.-smoothstep(-.11,.14,h);
    shelf*=.62+.26*light+.19*lip-.085*storm;
    shelf+=vec3(.045,.071,.089)*(1.-light);
    clouds=mix(clouds,shelf,cover*(.83+.12*light+.10*gust.x));
  }
  float silver=smoothstep(.37,.86,clouds.g);
  clouds*=1.+.22*uWorld.w*gust.y*silver;
  float flash=uEffects.w*(1.-smoothstep(.0,.24,abs(q.x-uSun.w)));
  clouds+=vec3(.12,.17,.22)*flash*silver*(1.-clouds);
  return mix(original,clouds,mask);
}
`;
