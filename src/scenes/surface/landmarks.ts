import { trails } from '@/config/trails';
import { site } from '@/config/discoveries';
import Phaser from 'phaser';
import { offsetTo } from '@/systems/exploration/survey';
import type { Surface } from '@/config/surfaces';
import { terrain, siteSizes } from '@/systems/exploration/terrain';
import { PARTICLE_ATLAS, PARTICLE } from '@/systems/effects/particleTextureFactory';
import type { Light } from './light';
import type { Headlight } from './vehicle';

// Baseline and footprint in each 320 px atlas cell, excluding transparent margins.
const bounds = [
  [294, 194],
  [267, 298],
  [288, 307],
  [285, 216],
  [277, 240],
  [290, 278],
  [294, 235],
  [294, 274],
  [295, 235],
  [296, 221],
  [297, 236],
  [297, 198],
];

// Shade a single atlas cell in local game units. This pass is shared by the
// 2D and World3D surfaces. All colour operations preserve premultiplied alpha.
const fragmentSource = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 outTexCoord;
uniform sampler2D uArt;
uniform sampler2D uStone;
uniform vec4 uCell;    // Atlas column, row from bottom, baseline and display span
uniform vec4 uLight;   // Daylight, twilight, sun offset and restored flag
uniform vec4 uLamp;    // Offset from headlight, direction and deployment
uniform vec4 uSoil;    // Local bedrock colour and half-width of footing
void main(){
  vec2 uv=outTexCoord;
  vec4 art=texture2D(uArt,(uCell.xy+clamp(uv,.002,.998))/vec2(3.,2.));
  vec2 p=vec2(uv.x-.5,uv.y-uCell.z)*uCell.w;
  float day=uLight.x;
  float dusk=uLight.y;
  float side=uLight.z*(uv.x-.5);
  vec3 sky=mix(vec3(.20,.33,.54),vec3(.99,1.,1.),day);
  sky=mix(sky,vec3(1.,.62,.45),dusk*(.42+side));
  sky*=.84+.23*uv.y+side*.36;
  vec2 ray=p+uLamp.xy;
  float d=max(0.,ray.x*uLamp.z);
  float beam=smoothstep(0.,18.,d)*(1.-smoothstep(70.,196.,d))*uLamp.w;
  beam*=1.-smoothstep(.1,1.,abs(ray.y+.08*d)/(10.+.47*d));
  vec3 light=sky+vec3(1.,.81,.49)*beam*(1.12-.91*day);
  float hot=abs(art.g-art.r);
  float emit=smoothstep(.22,.62,hot)*smoothstep(.58,.93,max(art.g,art.r));
  vec3 c=art.rgb*(light+emit*(1.-day)*.7);
  c+=art.rgb*vec3(.09,.27,.19)*uLight.w;
  float edge=abs(p.x)/uSoil.w;
  float shade=(1.-smoothstep(.42,1.19,edge))*(1.-smoothstep(0.,12.,abs(p.y+1.)));
  float contact=exp(-abs(p.y+1.)*.37)*(1.-smoothstep(.46,1.1,edge));
  c*=1.-.39*contact;
  c+=art.rgb*vec3(.09,.14,.18)*uv.y*(1.-day);
  float rock=texture2D(uStone,vec2(uv.x*.74+.12,uv.y*1.6)).r;
  float lip=(1.-smoothstep(rock*13.-4.,rock*13.,p.y))*shade;
  vec3 soil=(uSoil.rgb+.10)*(.35+rock*2.)*light;
  vec4 base=vec4(soil*lip*(1.-.52*contact),lip);
  vec4 surface=vec4(c,art.a)+vec4(.008,.015,.025,1.)*shade*.76*(1.-art.a);
  gl_FragColor=base+surface*(1.-base.a);
}`;
export function landmarkFrame(world: Surface, i: number) {
  return i < 3 ? trails[world.event].relics[i] : i === site.station ? 1 : i === site.secret ? 2 : i;
}
export function landmarks(scene: Phaser.Scene, world: Surface, points: number[]) {
  const { r, g, b } = Phaser.Display.Color.IntegerToRGB(world.rock);
  const sites = points.map((x, i) => {
    const frame = landmarkFrame(world, i);
    const [baseline, width] = bounds[frame];
    const size = siteSizes[i],
      foot = 1 - baseline / 320;
    const art = scene.add
      .shader({ name: 'SurfaceSite', fragmentSource, initialUniforms: { uArt: 0, uStone: 1 } }, 0, 0, 1, 1, [
        frame < 6 ? 'surface-relics' : 'surface-monuments',
        'surface-basalt',
      ])
      .setDepth(2.1)
      .setUniform('uCell', [frame % 3, 1 - Math.floor((frame % 6) / 3), foot, size])
      .setUniform('uSoil', [r / 255, g / 255, b / 255, (width * size) / 640]);
    const glow = scene.add.image(0, 0, PARTICLE_ATLAS, PARTICLE.glow).setDepth(4).setBlendMode(Phaser.BlendModes.ADD);
    return { art, glow, x, y: terrain(world, x), size, foot, light: [0, 0, 0, 0], beam: [0, 0, 0, 0] };
  });
  return (left: number, base: number, z: number, sky: Light, lamp: Headlight, mask: number, inside: boolean) => {
    const width = scene.scale.width;
    sites.forEach(({ art, glow, x, y, size, foot, light, beam }, i) => {
      const px = offsetTo(left, x) * z,
        py = base - y * z,
        span = size * z;
      const visible = !inside && px > -span * 0.5 && px < width + span * 0.5;
      art.setVisible(visible);
      glow.setVisible(visible);
      if (!visible) return;
      const done = !!(mask & (1 << i));
      light[0] = sky.day;
      light[1] = sky.dusk;
      light[2] = sky.sun - 0.5;
      light[3] = Number(done);
      beam[0] = (px - lamp.x) / z;
      beam[1] = (lamp.y - py) / z;
      beam[2] = lamp.direction;
      beam[3] = lamp.power;
      art
        .setPosition(px, py - (0.5 - foot) * span)
        .setScale(span)
        .setUniform('uLight', light)
        .setUniform('uLamp', beam);
      glow
        .setPosition(px, py - span * 0.43)
        .setTint(done ? 0x64ffb7 : world.colour)
        .setDisplaySize(span * 0.5, span * 0.5)
        .setAlpha(done ? 0.44 : 0.24 + 0.12 * Math.sin(sky.time * 2.8));
    });
  };
}
