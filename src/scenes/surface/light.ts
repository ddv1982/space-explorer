import Phaser from 'phaser';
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
uniform vec4 uLight;
uniform vec4 uView;
void main(){
  vec2 uv=outTexCoord;
  vec2 p=uv*uView.xy+uView.zw;
  vec3 c=texture2D(uSky,p).rgb;
  float day=uLight.x, dusk=uLight.y;
  vec2 d=(vec2(uv.x,1.-uv.y)-vec2(uLight.z,0.27+0.27*dusk))*vec2(uLight.w,1.);
  float value=dot(c,vec3(.27,.58,.15));
  float lit=smoothstep(.66,1.,value);
  vec3 night=vec3(.19,.32,.61)*c+lit*c*vec3(.32,.43,.58);
  vec3 warm=c*vec3(1.16,.71,.67)+vec3(.14,.035,.02)*value;
  vec3 sky=mix(night,mix(c,warm,dusk),day);
  float glare=1./(1.+dot(d,d)*52.);
  float haze=glare*(.14+.66*dusk)*day;
  vec3 sun=mix(vec3(1.,.86,.68),vec3(1.,.46,.17),dusk);
  float streak=1./(1.+d.y*d.y*26000.+d.x*d.x*16.);
  sky+=sun*(haze*(.45+value)+day*streak*.32);
  sky+=lit*sky*.11;
  gl_FragColor=vec4(sky,1.);
}`;

export function daylight(scene: Phaser.Scene) {
  const sky = scene.add
    .shader({ name: 'SurfaceDay', fragmentSource, initialUniforms: { uSky: 0 } }, 0, 0, 1, 1, ['surface-sky'])
    .setDepth(-5);
  const texture = scene.textures.getFrame('surface-sky');
  const light = [1, 0, 0, 1],
    view = [1, 1, 0, 0];
  const auto = getVisualQualityProfile().tier !== 'low';
  return (hour: number, travel: number, zoom: number) => {
    const { width: w, height: h } = scene.scale;
    const angle = ((hour - 6) * Math.PI) / 12;
    const day = Phaser.Math.Clamp(0.5 + Math.sin(angle) * 1.8, 0, 1);
    const dusk = Math.max(0, 1 - Math.abs(Math.sin(angle)) * 1.65);
    const sun = 0.5 - 0.39 * Math.cos(angle);
    const cover = Math.max(w / texture.width, h / texture.height) * zoom;
    view[0] = w / (cover * texture.width);
    view[1] = h / (cover * texture.height);
    view[2] = (1 - view[0]) * (0.5 + 0.29 * Math.sin(travel / 3400));
    view[3] = (1 - view[1]) * 0.5;
    light[0] = day;
    light[1] = dusk;
    light[2] = sun;
    light[3] = w / h;
    sky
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
      reflections: auto && shouldRenderRuntimeSecondaryEffects(),
    };
  };
}

export type Light = ReturnType<ReturnType<typeof daylight>>;
