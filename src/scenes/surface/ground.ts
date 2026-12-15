import Phaser from 'phaser';
import { surfaces, type Surface } from '@/config/surfaces';
import { terrain, tileWidth, type Rover } from '@/systems/exploration/rover';
import { withCanvasTexture } from '@/utils/generatedTexture';
import { createSeededRandom } from '@/utils/seededRandom';
import type { Light } from './light';

// Pack height and the steepest angle to the horizon on either side into a strip.
// A shadow query at any hour then costs one lookup, including on mobile.
function skyline(scene: Phaser.Scene, world: Surface) {
  return withCanvasTexture(scene, 'surface-ground', tileWidth, 1, (ctx) => {
    const row = ctx.createImageData(tileWidth, 1);
    const heights = Float32Array.from({ length: tileWidth }, (_, i) => terrain(world, i));
    for (let i = 0; i < tileWidth; i++) {
      const y = heights[i];
      row.data[i * 4] = 128 + y;
      for (const side of [-1, 1]) {
        let slope = 0;
        for (let distance = 6; distance < 820; distance += 8) {
          const x = (i + side * distance + tileWidth) % tileWidth;
          slope = Math.max(slope, (heights[x] - y) / distance);
        }
        row.data[i * 4 + (side < 0 ? 1 : 2)] = slope * 255;
      }
      row.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(row, 0, 0);
  });
}

const fragmentSource = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 outTexCoord;
uniform sampler2D uProfile;
uniform sampler2D uStone;
uniform sampler2D uSky;
uniform vec4 uPatch;
uniform float uTime;
uniform vec4 uLamp;
uniform vec4 uDay;
uniform vec4 uRock;
uniform vec4 uView;
void main(){
  vec2 p=vec2(outTexCoord.x,1.-outTexCoord.y)*uPatch.xy+uPatch.zw;
  vec3 row=texture2D(uProfile,vec2(fract((p.x+.5)/2048.),.5)).rgb;
  float depth=p.y+row.r*255.-128.;
  if(depth<0.) discard;
  float horizon=mix(row.g,row.b,step(.5,uDay.x));
  float direct=smoothstep(horizon-.08,horizon+.07,uDay.y)*uDay.z;
  vec2 uv=vec2(p.x*.00059,depth*.0012+p.y*.00062);
  float grain=texture2D(uStone,abs(fract(uv)*2.-1.)).r;
  float edge=1./(1.+depth*.074);
  float d=(p.x-uLamp.x)*uLamp.y;
  float cone=smoothstep(32.,70.,d)*(1.-smoothstep(80.,225.,d))*(1.-smoothstep(4.,38.,depth));
  float spec=pow(grain,4.)*edge;
  vec3 sun=mix(vec3(1.,.98,.93),vec3(1.,.57,.22),uDay.w);
  vec3 c=uRock.rgb*(.25+grain)*(.46+.52*uDay.z+.46*direct);
  c+=sun*direct*(grain*.43*edge+spec*1.3);
  if(uRock.w>0.){
    vec2 sampleUV=vec2(outTexCoord.x,1.-uLamp.z+depth*.0017+grain*.021);
    sampleUV.y+=.004*sin(depth*.45+grain*5.+uTime*2.5);
    vec3 bounced=texture2D(uSky,clamp(sampleUV*uView.xy+uView.zw,0.,1.)).rgb;
    c=mix(c,bounced*(.2+.65*uDay.z)*sun,.64);
    c+=sun*spec*direct*1.2;
  }
  c+=vec3(1.,.76,.36)*cone*(.26+grain)*uLamp.w;
  c+=uRock.rgb*edge*.6+vec3(.29,.34,.45)*exp(-depth*.58);
  gl_FragColor=vec4(mix(c,vec3(.012,.024,.062),smoothstep(14.,305.,depth)),1.);
}`;

export function ground(scene: Phaser.Scene, rover: Rover) {
  const { world } = rover;
  const rand = createSeededRandom(world.title);
  const ice = world.vehicle === 'Skimming';
  const rgb = Phaser.Display.Color.IntegerToRGB(world.rock);
  const floor = scene.add
    .shader({ name: 'SurfaceRock', fragmentSource, initialUniforms: { uProfile: 0, uStone: 1, uSky: 2 } }, 0, 0, 1, 1, [
      skyline(scene, world),
      'surface-basalt',
      'surface-sky',
    ])
    .setDepth(2);
  const tile = surfaces.indexOf(world);
  const props = Array.from({ length: 36 }, (_, i) => {
    const far = i < 24;
    // The first fourteen cells follow campaign order. The last two are ruins and stone.
    const frame = far ? (i % 5 ? tile : 14) : 15;
    const sprite = scene.add
      .image(0, 0, 'surface-scenery', frame)
      .setOrigin(0.5, 0.91)
      .setDepth(far ? 0 : 10);
    sprite.setTint(far ? 0xb7cbe3 : 0x151d35);
    return { sprite, far, offset: rand() * 300 + i * 183, size: 54 + rand() ** 2 * 156 };
  });
  const lamp = [0, 0, 0, 0],
    patch = [0, 0, 0, 0],
    day = [0, 0, 0, 0],
    rock = [rgb.r / 255, rgb.g / 255, rgb.b / 255, 0];
  return (left: number, base: number, z: number, light: Light, deploy: number) => {
    const { width: w, height: h } = scene.scale;
    const top = base - 128 * z;
    const span = w / z;
    day[0] = light.sun;
    day[1] = light.angle;
    day[2] = light.day;
    day[3] = light.dusk;
    rock[3] = Number(ice && light.detail);
    lamp[0] = rover.x;
    lamp[1] = rover.direction;
    lamp[2] = base / h;
    lamp[3] = deploy * (0.88 - 0.68 * light.day);
    patch[0] = span;
    patch[1] = (h - top) / z;
    patch[2] = left;
    patch[3] = -128;
    floor.setVisible(top < h);
    if (top < h)
      floor
        .setPosition(w / 2, (h + top) / 2)
        .setScale(w, h - top)
        .setUniform('uPatch', patch)
        .setUniform('uTime', light.time)
        .setUniform('uDay', day)
        .setUniform('uRock', rock)
        .setUniform('uLamp', lamp)
        .setUniform('uView', light.view);
    props.forEach(({ sprite, offset, size, far }) => {
      const scroll = left * (far ? 0.58 : 1.55);
      const x = Phaser.Math.Wrap(offset - scroll, -220, 4180);
      sprite.setVisible(x <= span + 210);
      if (!sprite.visible) return;
      const y = far ? Math.min(terrain(world, left + x) - 2, -15) : -180 + size * 0.1;
      if (far) sprite.setAlpha((0.36 + 0.46 * light.day) * Phaser.Math.SmoothStep(Math.abs(x - span * 0.46), 32, 153));
      sprite.setPosition(x * z, base - y * z).setDisplaySize(size * z, size * z * (far ? 1 : 0.72));
    });
  };
}
