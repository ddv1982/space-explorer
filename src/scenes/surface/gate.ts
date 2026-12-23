import Phaser from 'phaser';
import { GATE, gates, type Gate } from '@/config/gates';
import { shaderSource } from '@/config/shaderSource';
import { offsetTo } from '@/systems/exploration/survey';
import { terrain } from '@/systems/exploration/terrain';
import { PARTICLE, PARTICLE_ATLAS } from '@/systems/effects/particleTextureFactory';
import { mixColor } from '@/utils/colorUtils';
import { warmShader } from '@/utils/warmShader';
import { rgb } from './climate';
import type { Light } from './light';
import type { Rover } from '@/systems/exploration/rover';

/** The front legs stand on the near edge of the road, a little closer to the lens than the wheels. */
const CLOSER = 1.05;
/** That edge lies this much lower on the screen than the middle of the road. */
const EDGE = 15;
/** Where most front legs come down, from the centre, and how wide they are. */
const FEET: NonNullable<Gate['feet']> = [
  [-386, 58],
  [386, 58],
];
const SPILL = 9;

const pour = shaderSource(`
precision mediump float;
varying vec2 outTexCoord;
uniform sampler2D uStone;
uniform vec4 uFlow; // seconds, speed, own light, opacity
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
  // Sand and water fall in loose threads and drift apart. Metal holds together and glows.
  float thread=texture2D(uStone,abs(fract(vec2(side*.31+.13*sin(drop*5.+t*.6),fall*1.7-t*.8))*2.-1.)).r;
  float loose=mix(smoothstep(.2,.62,thread+.34*(1.-abs(side-sway)))*(1.-.35*drop),1.,uFlow.z);
  body*=loose;
  float dust=(1.-uFlow.z)*splash*exp(-abs(side)*.5)*(.35+.5*grain);
  vec3 c=mix(uCool,uHot,core*mix(.55,1.,uFlow.z))*body*lip*mix(.9,1.2,uFlow.z)+uCool*halo*.42*lip*uFlow.z+uHot*dust*.5;
  float a=max(body*lip,dust*.6)*uFlow.w;
  gl_FragColor=vec4(c*uFlow.w,a);
}`);

/** Columns this wide let the foot of a leg follow the road. */
const COLUMN = 12;

/** One front leg, cut along the ground it stands on. Its origin is the middle of the gate, on the road's edge. */
function leg(scene: Phaser.Scene, frame: number, side: number, soil: (x: number) => number) {
  const { u0, v0, u1, v1 } = scene.textures.getFrame('surface-gate', frame)!;
  const count = GATE.width / 2 / COLUMN;
  const top = GATE.below - GATE.height;
  const vertices: number[] = [],
    indices: number[] = [];
  const add = (x: number, y: number) =>
    vertices.push(x, y, u0 + (u1 - u0) * (0.5 + x / GATE.width), v0 + ((v1 - v0) * (y - top)) / GATE.height);
  for (let i = 0; i <= count; i++) {
    const x = side * i * COLUMN;
    add(x, top);
    // Loose soil lies unevenly against it.
    add(x, Math.min(GATE.below, soil(x) + 2.5 * Math.sin(i * 2.4)));
    if (i) indices.push(2 * i - 2, 2 * i - 1, 2 * i, 0, 2 * i - 1, 2 * i, 2 * i + 1, 0);
  }
  const mesh = scene.add.mesh2d(0, 0, 'surface-gate', vertices, indices);
  mesh.buildOrderedIndices();
  return mesh.setUseOrderedIndices(true);
}

/** A single great structure on each world. The road runs between its two layers. */
export function gate(scene: Phaser.Scene, rover: Rover) {
  const { world } = rover;
  const spec = gates[world.event];
  if (!spec || !scene.textures.exists('surface-gate')) return;
  const ground = terrain(world, spec.x);
  // Behind the terrain mesh, so the far shoulder hides the footings.
  const far = scene.add.image(0, 0, 'surface-gate', 0).setDepth(0.5);
  const soil = (x: number) => (ground - terrain(world, spec.x + x * CLOSER)) / CLOSER;
  const legs = [-1, 1].map((side) => ({
    image: leg(scene, 1, side, soil).setDepth(9.6),
    lamp: leg(scene, 3, side, soil).setDepth(9.61).setBlendMode(Phaser.BlendModes.ADD),
  }));
  // The road darkens behind each foot, and loose soil lies in front of it.
  const feet = (spec.feet ?? FEET).map(([foot, wide]) => ({
    foot,
    wide,
    shade: scene.add.image(0, 0, PARTICLE_ATLAS, PARTICLE.glow).setDepth(2.4).setTint(0),
    heap: scene.add.image(0, 0, PARTICLE_ATLAS, PARTICLE.glow).setDepth(9.62),
  }));
  const near = legs[0]!.image;
  const origin = 1 - GATE.below / GATE.height;
  const lamps = scene.add.image(0, 0, 'surface-gate', 2).setDepth(0.51).setBlendMode(Phaser.BlendModes.ADD);
  for (const layer of [far, lamps]) layer.setOrigin(0.5, origin);
  const glow = (depth: number) =>
    scene.add
      .image(0, 0, PARTICLE_ATLAS, PARTICLE.glow)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(spec.glow)
      .setDepth(depth);
  const pool = glow(2.6),
    wash = glow(8.2);
  const parts = scene.textures.exists('surface-gate-parts')
    ? (spec.parts ?? []).map((part) => ({
        ...part,
        image: scene.add
          .image(0, 0, 'surface-gate-parts', part.frame)
          .setDepth(part.near ? 9.55 : part.lit ? 0.505 : 0.49),
      }))
    : [];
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
  const flow = [0, stream?.speed ?? 0, stream?.lit ? 0 : 1, stream?.lit ? 0.8 : 1];
  const cool = rgb(stream?.cool ?? 0),
    hot = rgb(stream?.hot ?? 0);
  const all: Phaser.GameObjects.Components.Visible[] = [
    far,
    lamps,
    ...legs.flatMap(({ image, lamp }) => [image, lamp]),
    ...feet.flatMap(({ shade, heap }) => [shade, heap]),
    pool,
    wash,
    ...parts.map(({ image }) => image),
    ...(fall ? [fall] : []),
    ...sparks.map(({ image }) => image),
  ];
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
    const glare = 0.78 - 0.6 * light.day;
    lamps.setPosition(far.x, far.y).setDisplaySize(far.displayWidth, far.displayHeight).setAlpha(glare);
    const nearX = w / 2 + (x - w / 2) * CLOSER;
    for (const { image, lamp } of legs) {
      for (const layer of [image, lamp]) layer.setPosition(nearX, y + EDGE * z).setScale(z * CLOSER);
      image.setTint(tint(light, 0.42));
      lamp.setAlpha(glare);
    }
    const earth = mixColor(0x05060c, world.rock, 0.12 + 0.3 * light.day);
    for (const { foot, wide, shade, heap } of feet) {
      const footX = nearX + foot * z * CLOSER,
        footY = y + (EDGE + soil(foot) * CLOSER) * z;
      shade
        .setPosition(footX, footY)
        .setDisplaySize((wide * 2 + 90) * z, 40 * z)
        .setAlpha(0.75);
      heap
        .setPosition(footX, footY)
        .setDisplaySize((wide * 1.6 + 40) * z, 24 * z)
        .setTint(earth)
        .setAlpha(0.75);
    }
    for (const { image, x: dx, y: dy, size, near: front, lit, turn, swing } of parts) {
      const grow = front ? CLOSER : 1;
      const layer = front ? near : far;
      const angle = swing ? swing * Math.sin(light.time * 1.25) : light.time * turn!;
      // The pendulum hangs from the top of its own picture.
      const arm = swing ? size * 0.45 : 0;
      image
        .setPosition(
          layer.x + (dx - Math.sin(angle) * arm) * z * grow,
          layer.y - (dy + arm - Math.cos(angle) * arm) * z * grow
        )
        .setDisplaySize(size * z * grow, size * z * grow)
        .setRotation(angle)
        .setTint(lit ? spec.tint : front ? near.tint : far.tintTopLeft);
    }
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
    if (stream.lit) {
      // Ordinary matter: as bright as the hour, warmer at dusk.
      const level = 0.2 + 0.72 * Math.max(light.day, light.flash);
      fall
        .setUniform(
          'uCool',
          cool.map((c) => c * level)
        )
        .setUniform(
          'uHot',
          hot.map((c) => c * level)
        );
    }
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
