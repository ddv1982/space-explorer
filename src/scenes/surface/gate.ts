import Phaser from 'phaser';
import { GATE, gates } from '@/config/gates';
import { shaderSource } from '@/config/shaderSource';
import { offsetTo } from '@/systems/exploration/survey';
import { terrain } from '@/systems/exploration/terrain';
import { PARTICLE, PARTICLE_ATLAS } from '@/systems/effects/particleTextureFactory';
import { warmShader } from '@/utils/warmShader';
import { rgb } from './climate';
import type { Light } from './light';
import type { Rover } from '@/systems/exploration/rover';

/** The front columns stand closer to the lens, so they pass faster and larger than the road. */
const CLOSER = 1.16;
const SPILL = 9;

const pour = shaderSource(`
precision mediump float;
varying vec2 outTexCoord;
uniform sampler2D uStone;
uniform vec4 uFlow; // seconds, speed, aspect, opacity
uniform vec3 uCool;
uniform vec3 uHot;
void main(){
  float drop=1.-outTexCoord.y;
  float side=(outTexCoord.x-.5)*${SPILL.toFixed(1)}*2.;
  float t=uFlow.x*uFlow.y;
  // The stream accelerates, thins, then shreds before it lands.
  float fall=sqrt(drop+.03);
  float sway=.16*sin(drop*9.-t*2.1)*drop;
  float grain=texture2D(uStone,abs(fract(vec2(side*.09+.3,fall*.9-t*.42))*2.-1.)).r;
  float body=1.-smoothstep(.55-.2*drop,1.05-.25*drop+.5*(grain-.4)*drop,abs(side-sway));
  float core=1.-smoothstep(.0,.62,abs(side-sway)+.5*(grain-.45));
  float splash=smoothstep(.8,1.,drop);
  float halo=exp(-abs(side-sway)*(.62-.3*splash))*(.35+.65*splash);
  float lip=smoothstep(0.,.02,drop);
  vec3 c=mix(uCool,uHot,core)*body*lip*1.2+uCool*halo*.42*lip;
  float a=max(body*lip,0.)*uFlow.w;
  gl_FragColor=vec4(c*uFlow.w,a);
}`);

/** A single great structure on each world. The road runs between its two layers. */
export function gate(scene: Phaser.Scene, rover: Rover) {
  const { world } = rover;
  const spec = gates[world.event];
  if (!spec || !scene.textures.exists('surface-gate')) return;
  const ground = terrain(world, spec.x);
  // Behind the terrain mesh, so the far shoulder hides the footings.
  const far = scene.add.image(0, 0, 'surface-gate', 0).setDepth(0.5);
  const near = scene.add.image(0, 0, 'surface-gate', 1).setDepth(9.6);
  const origin = 1 - GATE.below / GATE.height;
  const lamps = [2, 3].map((frame, i) =>
    scene.add
      .image(0, 0, 'surface-gate', frame)
      .setDepth(i ? 9.61 : 0.51)
      .setBlendMode(Phaser.BlendModes.ADD)
  );
  for (const layer of [far, near, ...lamps]) layer.setOrigin(0.5, origin);
  const glow = (depth: number) =>
    scene.add
      .image(0, 0, PARTICLE_ATLAS, PARTICLE.glow)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(spec.glow)
      .setDepth(depth);
  const pool = glow(2.6),
    wash = glow(8.2);
  const { pour: stream } = spec;
  const fall =
    stream &&
    scene.add
      .shader({ name: 'GatePour', fragmentSource: pour, initialUniforms: { uStone: 0 } }, -2, -2, 1, 1, [
        'surface-basalt',
      ])
      .setDepth(0.6)
      .setUniform('uCool', rgb(stream.cool))
      .setUniform('uHot', rgb(stream.hot));
  const sparks = stream
    ? Array.from({ length: 14 }, (_, i) => ({ image: glow(2.7), seed: (i * 0.618) % 1, side: i % 2 ? 1 : -1 }))
    : [];
  const flow = [0, stream?.speed ?? 0, 1, 1];
  const all = [far, near, ...lamps, pool, wash, ...(fall ? [fall] : []), ...sparks.map(({ image }) => image)];
  const air = Phaser.Display.Color.IntegerToColor(spec.tint);
  const cold = warmShader(scene);
  let shown = true;
  const tint = (light: Light, floor: number) => {
    const level = floor + (1 - floor) * Math.max(light.day, light.flash * 0.7);
    const warm = light.dusk * 0.12;
    return Phaser.Display.Color.GetColor(
      air.red * level,
      air.green * level * (1 - warm),
      air.blue * level * (1 - warm * 2)
    );
  };
  return (left: number, base: number, z: number, light: Light) => {
    const w = scene.scale.width;
    const x = offsetTo(left, spec.x) * z;
    const reach = GATE.width * 0.62 * CLOSER * z;
    const visible = x > -reach && x < w + reach;
    if (visible !== shown) for (const item of all) item.setVisible(visible);
    shown = visible;
    if (!visible) {
      if (fall && fall.visible !== cold()) fall.setVisible(cold());
      return;
    }
    const y = base - ground * z;
    far
      .setPosition(x, y - spec.rise * z)
      .setDisplaySize(GATE.width * z, GATE.height * z)
      .setTint(tint(light, 0.66));
    near
      .setPosition(w / 2 + (x - w / 2) * CLOSER, y + 26 * z)
      .setDisplaySize(GATE.width * z * CLOSER, GATE.height * z * CLOSER)
      .setTint(tint(light, 0.42));
    lamps.forEach((lamp, i) => {
      const layer = i ? near : far;
      lamp
        .setPosition(layer.x, layer.y)
        .setDisplaySize(layer.displayWidth, layer.displayHeight)
        .setAlpha(0.78 - 0.6 * light.day);
    });
    const beat = 0.86 + 0.14 * Math.sin(light.time * 2.3) * Math.sin(light.time * 0.9);
    const source = x + (stream?.x ?? 0) * z;
    const strength = beat * (1 - 0.45 * light.day);
    pool
      .setPosition(source, y - 6 * z)
      .setDisplaySize(620 * z, 120 * z)
      .setAlpha(0.62 * strength);
    // The same light sweeps over the crawler as it drives past.
    const gap = offsetTo(rover.x, spec.x + (stream?.x ?? 0));
    const close = Math.max(0, 1 - Math.abs(gap) / 330);
    wash
      .setPosition((offsetTo(left, rover.x) + Math.sign(gap) * 16) * z, base - (rover.y + 34) * z)
      .setDisplaySize(170 * z, 96 * z)
      .setAlpha(0.42 * close * close * strength);
    if (!stream || !fall) return;
    const top = stream.y + spec.rise;
    const tall = top + 46;
    flow[0] = light.time;
    fall
      .setPosition(source, y - (top - tall / 2) * z)
      .setScale(stream.width * SPILL * z, tall * z)
      .setUniform('uFlow', flow);
    for (const { image, seed, side } of sparks) {
      const t = (light.time * (0.7 + 0.5 * seed) + seed * 7) % 1;
      const throwOut = side * (20 + 120 * seed) * t;
      image
        .setPosition(source + throwOut * z, y - (8 + (150 + 130 * seed) * t * (1 - t)) * z)
        .setDisplaySize((9 - 5 * t) * z, (9 - 5 * t) * z)
        .setAlpha((light.time ? 1 - t : 0) * 0.95);
    }
  };
}
