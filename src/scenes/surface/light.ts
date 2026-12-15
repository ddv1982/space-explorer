import { coastline, front } from './plates';
import Phaser from 'phaser';
import { surfaces, type Surface } from '@/config/surfaces';
import { getVisualQualityProfile } from '@/config/visualQuality';
import { shouldRenderRuntimeSecondaryEffects } from '@/systems/RuntimePerformanceBudget';

// A single opaque sky pass. The painting supplies the albedo and local highlights.
// Fade direct light first at dusk, keeping lamps, hot rock and glints visible.
const fragmentSource = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 outTexCoord;
uniform sampler2D uSky;
uniform sampler2D uFlow;
uniform sampler2D uFront;
uniform sampler2D uRefuge;
uniform vec4 uRegion;
vec3 plate(vec2 p,float a,float b){
 if(a<=0.)return texture2D(uSky,p).rgb;
 if(b>=1.)return texture2D(uRefuge,p).rgb;
 vec3 middle=texture2D(uFront,p).rgb;
 if(a<1.)return mix(texture2D(uSky,p).rgb,middle,a);
 if(b>0.)return mix(middle,texture2D(uRefuge,p).rgb,b);
 return middle;
}
uniform vec3 uMotion;
uniform vec4 uLight;
uniform vec4 uView;
void main(){
  vec2 uv=outTexCoord;
  vec2 p=uv*uView.xy+uView.zw;
  float a=smoothstep(.28,.72,uRegion.x+uv.x*.62);
  float b=smoothstep(.28,.72,uRegion.y+uv.x*.62);
  vec3 flow=(texture2D(uFlow,p).rgb*255.-128.)/126.;
  vec2 at=vec2(p.x,1.-p.y);
  float air=1.-smoothstep(.06,.23,at.y);
  float tide=smoothstep(.58,.68,at.y)*uRegion.z;
  flow=mix(flow,vec3(0.,0.,.21*air-tide),a);
  float t=uMotion.x;
  vec2 q=vec2(p.x,1.-p.y);
  float water=max(-flow.z,0.);
  float glow=max(flow.z,0.);
  float streaks=sin(q.x*511.+sin(q.x*126.)*3.);
  float wave=sin(q.y*302.+2.6*t+sin(q.x*38.+t))+.46*sin(q.y*583.-3.3*t+q.x*84.);
  vec2 sampleAt=p+water*vec2(.0016*wave,.004*wave);
  // Crossfade two half-cycle offsets so flowing features never snap back.
  vec2 velocity=flow.xy*vec2(.013,-.033);
  float phase=fract(t*.77+q.x*2.);
  vec3 c=plate(sampleAt,a,b);
  if(uMotion.y>.5 && dot(flow.xy,flow.xy)>.0002){
    vec3 first=plate(sampleAt-velocity*(phase-.5),a,b);
    vec3 second=plate(sampleAt-velocity*(fract(phase+.5)-.5),a,b);
    c=mix(c,mix(first,second,abs(phase*2.-1.)),.48);
  }else if(uMotion.z>0.){
    vec2 dx=vec2(1./1774.,0.),dy=vec2(0.,1./887.);
    vec3 mean=(plate(p+dx,a,b)+plate(p-dx,a,b)+plate(p+dy,a,b)+plate(p-dy,a,b))*.25;
    c+=clamp(c-mean,-.07,.07)*uMotion.z*(1.-water);
  }
  float current=sin(q.y*205.-t*9.+streaks*1.35);
  float pulse=sin(q.x*61.+q.y*13.-t*1.72);
  c*=1.+glow*(.14*pulse+.22*smoothstep(.35,.85,flow.y)*current)+water*wave*.095;
  float day=uLight.x, dusk=uLight.y;
  vec2 d=(vec2(uv.x,1.-uv.y)-vec2(uLight.z,0.27+0.27*dusk))*vec2(uLight.w,1.);
  float value=dot(c,vec3(.27,.58,.15));
  float lit=smoothstep(.66,1.,value);
  vec3 night=vec3(.19,.32,.61)*c+lit*c*vec3(.32,.43,.58);
  float heat=uRegion.w*smoothstep(.22,.62,c.r-c.b)*smoothstep(.62,1.,c.r);
  night=mix(night,c*vec3(1.,.72,.5),heat*.85);
  vec3 warm=c*vec3(1.16,.71,.67)+vec3(.14,.035,.02)*value;
  vec3 sky=mix(night,mix(c,warm,dusk),day);
  float glare=1./(1.+dot(d,d)*52.);
  float haze=glare*(.14+.66*dusk)*day;
  vec3 sun=mix(vec3(1.,.86,.68),vec3(1.,.46,.17),dusk);
  float streak=1./(1.+d.y*d.y*26000.+d.x*d.x*16.);
  sky+=sun*(haze*(.45+value)+day*streak*.32);
  sky+=lit*sky*.11;
  sky+=glow*c*(.15+.13*pulse)*(.52+lit);
  sky+=sun*water*smoothstep(1.05,1.44,wave)*(.055+lit*.37)*(.22+.78*day);
  sky+=vec3(.09,.13,.18)*water*lit*(1.-day);
  gl_FragColor=vec4(sky,1.);
}`;

export function daylight(scene: Phaser.Scene, world?: Surface) {
  const level = world ? surfaces.indexOf(world) + 1 : 0;
  const water = world?.vehicle === 'Skimming' || world?.event === 'shoal' || world?.event === 'garden';
  const sky = scene.add
    .shader(
      { name: 'SurfaceDay', fragmentSource, initialUniforms: { uSky: 0, uFlow: 1, uFront: 2, uRefuge: 3 } },
      0,
      0,
      1,
      1,
      [front, 'surface-flow', front, front]
    )
    .setDepth(-5);
  const stream = coastline(scene, level, sky);
  const light = [1, 0, 0, 1],
    view = [1, 1, 0, 0];
  const motion = [0, 0, 0],
    regions = [0, 0, Number(water), Number(world?.event === 'embers')];
  const auto = getVisualQualityProfile().tier !== 'low';
  return (hour: number, travel: number, zoom: number, time: number) => {
    const { width: w, height: h } = scene.scale;
    const angle = ((hour - 6) * Math.PI) / 12;
    const day = Phaser.Math.Clamp(0.5 + Math.sin(angle) * 1.8, 0, 1);
    const dusk = Math.max(0, 1 - Math.abs(Math.sin(angle)) * 1.65);
    const sun = 0.5 - 0.39 * Math.cos(angle);
    stream(travel);
    const cover = Math.max(w * 0.5, h) * zoom;
    view[0] = w / (cover * 2);
    view[1] = h / cover;
    view[2] = (1 - view[0]) * (0.15 + 0.7 * Phaser.Math.Clamp((travel + 3000) / 19800, 0, 1));
    regions[0] = (travel - 4800) / 1230;
    regions[1] = (travel - 10400) / 1330;
    view[3] = (1 - view[1]) * 0.5;
    light[0] = day;
    light[1] = dusk;
    light[2] = sun;
    light[3] = w / h;
    const detail = auto && shouldRenderRuntimeSecondaryEffects();
    motion[0] = time;
    motion[1] = Number(detail && time > 0);
    // Only recover contrast when the backing buffer magnifies the paintings.
    motion[2] = detail ? Phaser.Math.Clamp(scene.game.canvas.height / (887 * view[1]) - 1, 0, 0.72) : 0;
    sky
      .setUniform('uMotion', motion)
      .setUniform('uRegion', regions)
      .setPosition(w / 2, h / 2)
      .setScale(w, h)
      .setUniform('uLight', light)
      .setUniform('uView', view);
    return {
      sun,
      day,
      dusk,
      view,
      angle: Math.max(0, Math.sin(angle)),
      detail,
      time,
      reflection: sky.textures[travel < 5300 ? 0 : travel < 10900 ? 2 : 3],
    };
  };
}

export type Light = ReturnType<ReturnType<typeof daylight>>;
