import Phaser from 'phaser';
import { bows, brassStrider, footfalls, NECK, rounds, strides } from '@/config/wonders/brassStrider';
import { PARTICLE, PARTICLE_ATLAS } from '@/systems/effects/particleTextureFactory';
import type { Rover } from '@/systems/exploration/rover';
import type { Visitor } from '@/systems/exploration/visitor';
import { ease } from '@/systems/flight/passage';
import { mixColor } from '@/utils/colorUtils';
import type { Light } from '../light';

// The great clock in each painting: from the left and from the top.
const clocks = [
  [0.52, 0.41],
  [0.518, 0.41],
  [0.502, 0.23],
];
// The second of each appearance that Still shows.
const pictures = { ripple: 4.1, gaze: 14, descent: 19, greeting: 7.5 };
/** How long a step takes. In between it stands, as the hand of a clock does. */
const STEP = 1.5;

// Where each foot comes down, from the middle of the screen in screen heights, with the size of the bird there.
type Step = [x: number, ground: number, size: number];
interface Walk {
  steps: Step[];
  /** When each step ends. The first two are already done. */
  times: readonly number[];
  facing: 1 | -1;
}
const walks: Record<'gaze' | 'descent' | 'greeting', Walk> = {
  // Far away behind the bridges. In the middle of its round it stops and looks.
  gaze: {
    steps: [-0.8, -0.64, -0.48, -0.32, -0.16, 0, 0.16, 0.32, 0.48, 0.64].map((x) => [x, -0.2, 0.42]),
    times: rounds.gaze,
    facing: 1,
  },
  descent: {
    steps: [
      [2.0, -0.36, 0.88],
      [1.7, -0.36, 0.88],
      [1.4, -0.36, 0.88],
      [1.12, -0.36, 0.88],
      [0.84, -0.36, 0.88],
      [0.55, -0.36, 0.88],
      [0.18, -0.36, 0.88],
      [-0.2, -0.35, 0.86],
      [-0.58, -0.33, 0.82],
      [-1, -0.3, 0.77],
      [-1.45, -0.27, 0.72],
      [-1.95, -0.25, 0.68],
    ],
    times: footfalls,
    facing: -1,
  },
  greeting: {
    steps: [0.95, 0.83, 0.71, 0.59, 0.47, 0.35, 0.23, 0.11, -0.01, -0.13].map((x) => [x, -0.18, 0.31]),
    times: rounds.greeting,
    facing: -1,
  },
};

const mix = (a: number, b: number, u: number) => a + (b - a) * u;
/** How long its neck is, for a bird of size 1. */
const LONG = 0.66;

export function livingClockwork(scene: Phaser.Scene, rover: Rover, visitor: Visitor) {
  const frame = [1, 720, 0, 0],
    beat = [0, 0, 0, 0],
    mood = [0, 0, 0],
    hull = [0, 0, 1, 1],
    legs = new Array<number>(16).fill(0),
    neck = new Array<number>(NECK * 4).fill(0),
    head = [1, 0, 0, 0],
    dial = [0, 0, 0],
    run = [0, 0],
    feet = [
      [0, 0],
      [0, 0],
    ];
  // Built while the ship is still landing, so its program is ready long before it is needed.
  const bird = scene.add
    .shader(
      { name: 'BrassStrider', fragmentSource: brassStrider, initialUniforms: { uAir: 0, uDome: 1 } },
      -2,
      -2,
      1,
      1,
      ['surface-air', 'surface-sky-light']
    )
    // In front of the sky, behind the hills beside the road.
    .setDepth(-1.5);
  const pool = scene.add
    .image(0, 0, PARTICLE_ATLAS, PARTICLE.glow)
    .setBlendMode(Phaser.BlendModes.ADD)
    .setTint(0xffc46b)
    .setDepth(6.9)
    .setVisible(false);
  // A foot that heavy raises dust behind the hills.
  const dust = Array.from({ length: 7 }, (_, i) =>
    scene.add
      .image(0, 0, PARTICLE_ATLAS, PARTICLE.smoke)
      .setDepth(5.2)
      .setRotation(i * 2.4)
      .setVisible(false)
  );
  let cold = true,
    landed = -1,
    heavy = 0,
    trodden = 9,
    aside = 0,
    bend: number[] = [];

  /** The joints of the neck, with its two bends pulled out so far. Gives its length. */
  function fold(far: number, size: number) {
    let sum = 0;
    for (let i = 0; i < NECK; i++) {
      const u = i / (NECK - 1),
        v = 1 - u,
        o = i * 4;
      for (let k = 0; k < 2; k++) {
        const a = bend[k],
          d = bend[k + 6];
        const b = mix(a, bend[k + 2], far),
          c = mix(d, bend[k + 4], far);
        neck[o + k] = v * v * v * a + 3 * v * v * u * b + 3 * v * u * u * c + u * u * u * d;
        run[k] = v * v * (b - a) + 2 * v * u * (c - b) + u * u * (d - c);
      }
      neck[o + 2] = size * mix(0.062, 0.031, ease(u * 1.3));
      neck[o + 3] = Math.atan2(run[1], run[0]);
      if (i) sum += Math.hypot(neck[o] - neck[o - 4], neck[o + 1] - neck[o - 3]);
    }
    return sum;
  }

  /** Feet, knees and body at a moment of its walk. A foot that stands does not move. */
  function walk({ steps, times, facing }: Walk, age: number, wide: number, small: number, lift: number) {
    let done = 0;
    while (done < times.length && age >= times[done]) done++;
    // Step number `done` is under way, or waits for its time.
    const u = done < times.length ? ease((age - times[done] + STEP) / STEP) : 0;
    const from = steps[done],
      stand = steps[done + 1],
      to = steps[Math.min(steps.length - 1, done + 2)];
    const middle = (i: number) => (from[i] * (1 - u) + stand[i] + to[i] * u) / 2;
    const size = middle(2) * small;
    const swing = done % 2;
    feet[swing][0] = mix(from[0], to[0], u) * wide;
    feet[swing][1] = lift + mix(from[1], to[1], u) + 0.2 * size * Math.sin(Math.PI * u) ** 1.2;
    feet[1 - swing][0] = stand[0] * wide;
    feet[1 - swing][1] = lift + stand[1];
    hull[0] = middle(0) * wide + facing * 0.03 * size;
    // It sinks a little on every footfall.
    const since = done ? age - times[done - 1] : 9;
    landed = since;
    heavy = (1 - swing) * 8;
    const settle = Math.exp(-since * 3.2) * Math.sin(Math.min(since, 3) * 7);
    hull[1] = lift + middle(1) + size * (0.73 + 0.018 * Math.sin(Math.PI * u) - 0.02 * settle);
    hull[2] = size;
    hull[3] = facing;
    for (let i = 0; i < 2; i++) {
      const o = i * 8,
        hx = hull[0] + facing * (i ? -0.06 : 0) * size,
        hy = hull[1] - 0.09 * size;
      const [fx, fy] = feet[i];
      const dx = fx - hx,
        dy = fy - hy,
        far = Math.hypot(dx, dy) || 1;
      const upper = 0.36 * size,
        lower = 0.4 * size,
        reach = Math.min(far, (upper + lower) * 0.995);
      const along = (reach * reach + upper * upper - lower * lower) / (2 * reach),
        out = Math.sqrt(Math.max(0, upper * upper - along * along));
      legs[o] = hx;
      legs[o + 1] = hy;
      // The joint of a bird bends backwards.
      legs[o + 2] = hx + (dx / far) * along + (dy / far) * out * facing;
      legs[o + 3] = hy + (dy / far) * along - (dx / far) * out * facing;
      legs[o + 4] = fx;
      legs[o + 5] = fy;
      legs[o + 7] = 0.021 * size;
    }
  }

  function shine(left: number, z: number, sky: Light) {
    const { width: w, height: h } = scene.scale;
    const { kind, age: clock, presence } = visitor;
    const { aura, view, time, weight, hour, day } = sky;
    const still = !time;
    const age = still && kind ? pictures[kind] : clock;
    const rest = kind ? visitor.tempo[kind] - clock : 0;
    const show = kind ? presence * (still ? ease(clock / 3) * ease(rest / 3) : 1) : 0;
    const aspect = w / h;
    const place = still ? -0.08 * Math.min(1, aspect) : (((rover.x - left) * z) / w - 0.5) * aspect;
    let x = 0,
      y = 0;
    for (let i = 0; i < clocks.length; i++) {
      const share = weight(i, view[2] + view[0] * 0.5);
      x += clocks[i][0] * share;
      y += clocks[i][1] * share;
    }
    frame[0] = aspect;
    frame[1] = h;
    frame[2] = time;
    frame[3] = day;
    beat[0] = ((x - view[2]) / view[0] - 0.5) * aspect;
    beat[1] = 0.5 - (y - (1 - view[1] - view[3])) / view[1];
    beat[2] = 9;
    beat[3] = 0;
    mood[0] = mood[1] = mood[2] = head[3] = 0;
    const tick = (since: number, strength: number) => {
      if (since < 0) return;
      beat[2] = still ? 0.3 : since * 0.75;
      beat[3] = strength * ease(since / 0.08) * Math.exp(-since * 1.1);
    };
    // The clock of this world, which its eye shows.
    dial[0] = (hour / 12) * 2 * Math.PI;
    dial[1] = (hour % 1) * 2 * Math.PI;
    let close = 0;
    if (kind === 'ripple') {
      // The whole city ticks, a few times, and stops again.
      const count = Math.floor((age - 0.8) / 1.6);
      tick(still ? 0.4 : count > 5 ? 9 : age - 0.8 - Math.max(0, count) * 1.6, 1.1 * ease((11 - age) / 2));
    } else if (kind) {
      const way = walks[kind];
      const narrow = 1 - Math.min(1, aspect / 1.3);
      const near = kind === 'descent';
      const wide = Math.min(1.25, aspect / 1.78) * (1 + (near ? 0.6 : 0.25) * narrow);
      // On a phone the road lies higher in the picture, and so does the ground it walks on.
      walk(way, age, wide, 1 - 0.42 * narrow, near ? 0.26 * narrow : 0);
      const [bx, by, size, facing] = hull;
      let last = -1;
      for (const at of way.times) if (at <= age) last = at;
      dial[2] = still ? 0.4 : way.times.reduce((sum, at) => sum + ease((age - at + STEP) / STEP), 0) * 0.45;
      // On a very wide screen it dissolves at the edge of the picture instead of walking all the way out.
      mood[2] = near ? ease((36.8 - age) / 1.8) : ease(age / 3) * ease((visitor.tempo[kind] - age) / 3.5);
      mood[1] = near ? 0.04 : kind === 'gaze' ? 0.34 : 0.5;
      mood[0] = near ? ease((age - 1) / 4) * ease((35.5 - age) / 6) : 0.3 * mood[2];
      if (last >= 0) tick(age - last, near ? (age > strides ? 1 : 0.35) : 0.7);
      // How far it has bent down to you.
      const bow = near ? ease((age - bows + 1) / 3.4) * ease((strides - age) / 2.4) : 0;
      close = near ? ease((age - 6) / 6) * ease((34 - age) / 5) : 0;
      const nod = still ? 0 : 0.012 * Math.sin(age * 1.3);
      // Up close it carries its head low, so that you keep seeing it.
      const highX = bx + facing * (near ? 0.69 : 0.42) * size,
        highY = by + (near ? 0.17 : 0.42) * size;
      const lowX = Math.max(
          -0.5 * aspect + 0.12,
          Math.min(0.5 * aspect - 0.1, place + 0.42 * Math.min(1, aspect / 1.6))
        ),
        lowY = 0.04 + nod;
      let hx = mix(highX, lowX, bow) + facing * 0.22 * size * Math.sin(Math.PI * bow);
      const hy = mix(highY, lowY, bow) + 0.05 * Math.sin(Math.PI * bow);
      const watch = kind === 'gaze' ? ease((age - 11) / 1.5) * ease((19 - age) / 1.5) : 0;
      const angle = mix(-0.12 - 0.35 * watch, -0.5, bow);
      head[0] = Math.cos(angle) * facing;
      head[1] = Math.sin(angle);
      // Out of the chest, up and over, and into the back of the skull.
      const cx = bx + facing * 0.27 * size,
        cy = by + 0.06 * size;
      // A neck of brass does not stretch: on a wide screen the head stops where the neck ends.
      const reach = Math.sqrt(Math.max(0, (0.97 * LONG * size) ** 2 - (hy - cy) ** 2));
      hx = Math.max(cx - reach, Math.min(cx + reach, hx));
      // Folded like the neck of a heron while it walks, and it only unfolds to bend down.
      bend = [
        cx,
        cy,
        cx + facing * mix(near ? 0.44 : 0.24, 0.3, bow) * size,
        cy + mix(near ? -0.18 : 0.02, -0.02, bow) * size,
        hx - facing * mix(near ? 0.3 : 0.2, 0.193, bow) * size,
        hy + mix(near ? 0.08 : -0.2, 0.18, bow) * size,
        hx,
        hy,
      ];
      // It folds deeper when the head is close, until the length is right.
      let low = 0.05;
      for (let step = 3; step > 0.001; step /= 2) if (fold(low + step, size) < LONG * size) low += step;
      fold(low, size);
      const blink = still || !near ? 1 : 1 - Math.exp(-(((age - 21) * 4.5) ** 2));
      head[2] = near ? ease((age - bows - 1.2) / 1.6) * blink : 0.35 + 0.65 * watch;
      head[3] = near ? 0.45 + 0.55 * bow : 0.4 + 1.1 * watch;
    }
    const shown = show > 0.002;
    bird.setVisible(shown || cold);
    aura.x = Math.max(0, Math.min(1, 0.5 + (close ? neck[(NECK - 1) * 4] : beat[0]) / aspect));
    aura.hush = visitor.hush;
    aura.power = Math.min(1, 0.6 * close * head[2] + 0.16 * beat[3]) * show;
    if (!shown && !cold) return;
    bird
      .setUniform('uView', view)
      .setUniform('uFrame', frame)
      .setUniform('uBeat', beat)
      .setUniform('uMood', mood)
      .setUniform('uHull', hull)
      .setUniform('uLegs[0]', legs)
      .setUniform('uNeck[0]', neck)
      .setUniform('uHead', head)
      .setUniform('uDial', dial)
      .setUniform('uShow', show);
  }
  function draw(left: number, base: number, z: number, { aura, time, day }: Light) {
    const { width: w, height: h } = scene.scale;
    if (!cold) bird.setPosition(w / 2, h / 2).setScale(w, h);
    cold = false;
    pool
      .setVisible(aura.power > 0.01)
      .setPosition((rover.x - left) * z, base - (rover.y + 34) * z)
      .setDisplaySize(430 * z, 210 * z)
      .setAlpha(0.45 * aura.power);
    // Where the leg goes down behind the hills, which is higher than its foot.
    const ridge = (x: number) => base - rover.surface(left + x / z) * z - h * 0.06;
    const [kneeX, kneeY, footX, footY] = legs.slice(heavy + 2, heavy + 6);
    const down = (kneeY - 0.5 + ridge(w / 2 + footX * h) / h) / Math.max(0.05, kneeY - footY);
    const rise = visitor.kind === 'descent' && time ? landed / 1.7 : -1;
    // Dust stays where the foot came down, also when the leg above it leans on.
    if (rise < trodden || rise < 0) aside = (kneeX - footX) * (1 - Math.max(0, Math.min(1, down)));
    trodden = rise;
    const at = w / 2 + (footX + aside) * h;
    dust.forEach((puff, i) => {
      puff.setVisible(rise > 0 && rise < 1 && Math.abs(at - w / 2) < 0.6 * w);
      if (!puff.visible) return;
      const side = (i - 3) / 3,
        out = 1 - (1 - rise) ** 3;
      puff
        .setPosition(at + side * h * (0.03 + 0.1 * out), ridge(at) - h * (0.035 * out * (1.4 - Math.abs(side)) - 0.01))
        .setDisplaySize(h * (0.05 + 0.11 * out), h * (0.04 + 0.07 * out))
        .setTint(mixColor(0x8d949c, 0xd8b98f, day))
        .setAlpha(0.75 * (1 - rise) ** 1.5 * visitor.presence);
    });
  }
  return { shine, draw };
}
