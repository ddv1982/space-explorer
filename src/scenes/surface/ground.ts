import Phaser from 'phaser';
import { surfaces, type Surface } from '@/config/surfaces';
import type { Rover } from '@/systems/exploration/rover';
import { circumference, landings, offsetTo } from '@/systems/exploration/survey';
import { scenery, terrain } from '@/systems/exploration/terrain';
import { relief } from './relief';
import { runtimePerformanceBudget } from '@/systems/RuntimePerformanceBudget';
import { getVisualQualityProfile } from '@/config/visualQuality';
import { withCanvasTexture } from '@/utils/generatedTexture';
import type { Light } from './light';

// One periodic height texture covers the whole world.
const tileWidth = 2048;
const spacing = circumference / tileWidth;
// Pack height and the steepest angle to the horizon on either side into a strip.
// A shadow query at any hour then costs one lookup, including on mobile.
function skyline(scene: Phaser.Scene, world: Surface) {
  return withCanvasTexture(scene, 'surface-ground', tileWidth, 1, (ctx) => {
    const row = ctx.createImageData(tileWidth, 1);
    const heights = Float32Array.from({ length: tileWidth }, (_, i) => terrain(world, i * spacing));
    for (let i = 0; i < tileWidth; i++) {
      const y = heights[i];
      row.data[i * 4] = 128 + y;
      for (const side of [-1, 1]) {
        let slope = 0;
        for (let distance = spacing; distance < 820; distance += spacing) {
          const x = (i + (side * distance) / spacing + tileWidth) % tileWidth;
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
  vec3 row=texture2D(uProfile,vec2(fract((p.x+${spacing / 2}.)/${circumference}.),.5)).rgb;
  float depth=p.y+row.r*255.-128.;
  if(depth<0.) discard;
  float horizon=mix(row.g,row.b,step(.5,uDay.x));
  float direct=smoothstep(horizon-.08,horizon+.07,uDay.y)*uDay.z;
  vec2 uv=vec2(p.x*(10./${circumference}.)+sin(depth*.018)*.035,depth*.00112+p.y*.00053+sin(p.x*(39.*6.2831853/${circumference}.))*.045);
  float grain=texture2D(uStone,abs(fract(uv)*2.-1.)).r;
  grain=.7*grain+.3*texture2D(uStone,abs(fract(uv*vec2(-1.8,1.51)+.38)*2.-1.)).r;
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

// The inversion route projects the same height field above the pilot.
export function rockFace(scene: Phaser.Scene, rover: Rover) {
  const { world } = rover;
  const rgb = Phaser.Display.Color.IntegerToRGB(world.rock);
  const ice = world.vehicle === 'Skimming';
  const floor = scene.add
    .shader({ name: 'SurfaceRock', fragmentSource, initialUniforms: { uProfile: 0, uStone: 1, uSky: 2 } }, 0, 0, 1, 1, [
      skyline(scene, world),
      'surface-basalt',
      'surface-basalt',
    ])
    .setDepth(2);
  const lamp = [0, 0, 0, 0],
    patch = [0, 0, 0, 0],
    day = [0, 0, 0, 0],
    rock = [0, rgb.g / 255, rgb.b / 255, 0];
  return (left: number, base: number, z: number, light: Light, deploy: number, ceiling?: number) => {
    if (ceiling === 0) {
      floor.setVisible(false);
      return;
    }
    const { width: w, height: h } = scene.scale;
    const top = base - 128 * z;
    const span = w / z;
    day[0] = light.sun;
    day[1] = light.angle;
    day[2] = light.day;
    day[3] = light.dusk;
    if (ice) floor.textures[2] = light.reflection;
    rock[0] = rgb.r / 255 + light.heat * 0.22;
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
        .setPosition(w / 2, ceiling ? (h - top) / 2 - (1 - ceiling) * h : (h + top) / 2)
        .setScale(w, ceiling ? top - h : h - top)
        .setUniform('uPatch', patch)
        .setUniform('uTime', light.time)
        .setUniform('uDay', day)
        .setUniform('uRock', rock)
        .setUniform('uLamp', lamp)
        .setUniform('uView', light.view);
  };
}
export function ground(scene: Phaser.Scene, rover: Rover, sites: number[]) {
  const { world } = rover;
  const ice = world.vehicle === 'Skimming';

  const pads = [...sites, ...landings];
  const plants = scenery(world);
  if (!ice && getVisualQualityProfile().tier !== 'low' && runtimePerformanceBudget.pressure < 3) {
    return relief(scene, rover, plants, pads);
  }
  const draw = rockFace(scene, rover);
  const projection = { left: 0, base: 0, z: 0 };
  let lastWidth = 0,
    lastDay = NaN;
  const tile = surfaces.indexOf(world);
  const props = plants.map(({ x, size }) => {
    const support = terrain(world, x);
    const sprite = scene.add.image(0, 0, 'surface-scenery', tile).setOrigin(0.5, 0.91).setDepth(0).setTint(0xb7cbe3);
    return { sprite, x, y: support, size };
  });
  return (left: number, base: number, z: number, light: Light, deploy: number) => {
    draw(left, base, z, light, deploy);
    light.coverGround(Math.min(1, (base + 130 * z) / scene.scale.height));
    if (
      projection.left === left &&
      projection.base === base &&
      projection.z === z &&
      lastWidth === scene.scale.width &&
      lastDay === light.day
    )
      return projection;
    lastWidth = scene.scale.width;
    lastDay = light.day;
    const span = scene.scale.width / z;
    for (const { sprite, x, y, size } of props) {
      const offset = offsetTo(left, x);
      sprite.setVisible(offset >= -size && offset <= span + size);
      if (sprite.visible)
        sprite
          .setAlpha((0.38 + 0.44 * light.day) * Phaser.Math.SmoothStep(Math.abs(offsetTo(rover.x, x)), 28, 150))
          .setPosition(offset * z, base - y * z)
          .setDisplaySize(size * z, size * z);
    }
    projection.left = left;
    projection.base = base;
    projection.z = z;
    return projection;
  };
}
