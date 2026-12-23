import Phaser from 'phaser';
import { glides, leaves, looks, sailDragon, shares } from '@/config/wonders/sailDragon';
import { PARTICLE, PARTICLE_ATLAS } from '@/systems/effects/particleTextureFactory';
import type { Rover } from '@/systems/exploration/rover';
import type { Visitor } from '@/systems/exploration/visitor';
import { ease } from '@/systems/flight/passage';
import type { Light } from '../light';

// Flat walls and rocks in each painting that can carry it: from the left, from the top, and how far it can move over
// on either side. The first is the finest.
const perches = [
  [
    [0.58, 0.333, 0.006],
    [0.045, 0.349, 0.03],
    [0.04, 0.476, 0.03],
    [0.211, 0.405, 0.015],
    [0.3, 0.52, 0.03],
    [0.394, 0.228, 0.006],
    [0.47, 0.285, 0.01],
    [0.738, 0.457, 0.02],
    [0.885, 0.492, 0.01],
    [0.974, 0.45, 0.018],
  ],
  [
    [0.438, 0.42, 0.014],
    [0.556, 0.418, 0.014],
    [0.045, 0.427, 0.03],
    [0.12, 0.44, 0.01],
    [0.22, 0.469, 0.03],
    [0.36, 0.442, 0.03],
    [0.64, 0.449, 0.03],
    [0.8, 0.465, 0.03],
    [0.97, 0.397, 0.02],
  ],
  [
    [0.478, 0.48, 0.02],
    [0.385, 0.44, 0.008],
    [0.58, 0.5, 0.008],
    [0.089, 0.345, 0.008],
    [0.18, 0.5, 0.008],
    [0.3, 0.452, 0.008],
    [0.7, 0.42, 0.008],
    [0.806, 0.578, 0.008],
    [0.95, 0.425, 0.008],
  ],
];
/** Where the sun stands in each painting. */
const suns = [
  [0.823, 0.478],
  [0.76, 0.08],
  [0.94, 0.08],
];
// The second of each appearance that Still shows.
const pictures = { ripple: 4.4, gaze: 17, descent: 22.5, greeting: 8 };
const mix = (a: number, b: number, u: number) => a + (b - a) * u;
/** A low sun may stand behind the hills. The animal comes and goes above them. */
const horizon = (y: number) => Math.max(0.09, y);
const bump = (u: number) => Math.sin(Math.PI * Math.max(0, Math.min(1, u))) ** 2;

/** How it holds itself. Angles in radians, all of them measured on the animal. */
interface Pose {
  /** Turned to you, nose up, rolled so that you see it from above. */
  yaw: number;
  pitch: number;
  roll: number;
  /** How high the arms are, and the hands on top of that. */
  lift: number;
  hand: number;
  /** 0 with open sails, 1 with folded ones. */
  fold: number;
  /** How high it holds its head, and how far that turns to you. */
  neck: number;
  face: number;
  sway: number;
  /** 1 with its neck in a bow and its head low, as a swan that rests. */
  rest: number;
  /** How high its tail is. */
  tail: number;
}
/** The fingers of a wing: how long they are, and how far back they point when the sail is open and when it is folded. */
const fingers = [
  [0.98, 0.1, 1.5],
  [0.9, 0.52, 1.6],
  [0.76, 0.98, 1.7],
  [0.62, 1.5, 1.82],
];

export function livingSails(scene: Phaser.Scene, rover: Rover, visitor: Visitor) {
  const four = () => [0, 0, 0, 0];
  const frame = [1, 720, 0, 0],
    mood = four(),
    body = [0, 0, 1, 0],
    glow = four(),
    sun = [0, 0, 1, 0],
    trunk = four(),
    neck = four(),
    face = [1, 0, 0, 0],
    tail = four(),
    near = [four(), four(), four()],
    far = [four(), four(), four()];
  // Built while the ship is still landing, so its program is ready long before it is needed.
  const beast = scene.add
    .shader({ name: 'SailDragon', fragmentSource: sailDragon, initialUniforms: { uAir: 0, uDome: 1 } }, -2, -2, 1, 1, [
      'surface-air',
      'surface-sky-light',
    ])
    // In front of the sky, behind the hills beside the road.
    .setDepth(-1.5);
  const warmth = scene.add
    .image(0, 0, PARTICLE_ATLAS, PARTICLE.glow)
    .setBlendMode(Phaser.BlendModes.ADD)
    .setTint(0xffb648)
    .setDepth(6.9)
    .setVisible(false);
  let cold = true,
    place = 0,
    // Where it comes beside you, as a part of the width. It does not follow your turns after that.
    berth = 0,
    way = 1,
    // Which way it looks from its wall.
    looking = 1,
    perch = perches[0][0],
    region = 0,
    // Where the buttons end, from the middle of the screen.
    roof = 0,
    // The window for which it chose its place.
    shape = '',
    // How much of it is there while it changes places.
    there = 1,
    // Where on the screen it sets out from the sun: a part of the width, and the height.
    startX = 0,
    startY = 0,
    spotX = 0,
    spotY = 0,
    aside = 0,
    small = 0,
    fresh: typeof visitor.kind;

  /** Puts a point of the animal on the screen: forward, up, and out towards you. */
  function see(out: number[], at: number, f: number, u: number, o: number, pose: Pose) {
    const { yaw, pitch, roll } = pose;
    const y1 = u * Math.cos(roll) + o * Math.sin(roll),
      o1 = o * Math.cos(roll) - u * Math.sin(roll);
    const f2 = f * Math.cos(pitch) - y1 * Math.sin(pitch),
      y2 = f * Math.sin(pitch) + y1 * Math.cos(pitch);
    const x = f2 * Math.cos(yaw) - o1 * Math.sin(yaw),
      depth = f2 * Math.sin(yaw) + o1 * Math.cos(yaw);
    // What is nearer to you is larger.
    const lens = 1 / (1 - 0.24 * Math.max(-1.6, Math.min(1.6, depth)));
    out[at] = way * x * lens;
    out[at + 1] = y2 * lens;
  }
  function wing(out: number[][], side: number, pose: Pose) {
    const { lift, hand, fold } = pose;
    // The arm lies in the plane of the wing: out from the shoulder, and forward.
    let o = 0.06,
      f = 0.12,
      u = 0.05;
    const step = (out1: number[], at: number, long: number, back: number, up: number) => {
      const flat = long * Math.cos(back);
      const o1 = o + flat * Math.cos(up),
        u1 = u + flat * Math.sin(up),
        f1 = f - long * Math.sin(back);
      see(out1, at, f1, u1, side * o1, pose);
      return [o1, u1, f1];
    };
    [o, u, f] = step(out[0], 0, 0.34, mix(0.42, 0.95, fold), lift);
    [o, u, f] = step(out[0], 2, 0.36, mix(-0.5, -0.75, fold), lift + 0.4 * hand);
    fingers.forEach(([long, open, shut], i) => {
      // The hindmost fingers hang behind the beat.
      step(out[1 + (i >> 1)], 2 * (i % 2), long, mix(open, shut, fold), lift + hand * (1 - 0.12 * i));
    });
  }
  function hold(pose: Pose) {
    see(trunk, 0, 0.12, 0.03, 0, pose);
    see(trunk, 2, -0.27, 0, 0, pose);
    const { neck: high, sway, rest, tail: up } = pose;
    // The neck stays upright by itself, however the trunk leans.
    const level = { ...pose, pitch: 0.35 * pose.pitch, roll: 0.35 * pose.roll };
    const bend = [0, 0],
      top = [0, 0];
    see(bend, 0, 0.3 + 0.2 * rest, mix(0.0, 0.26, high) + 0.3 * rest, 0, level);
    see(top, 0, mix(0.6, 0.4, high) + 0.02 * rest, mix(0.1, 0.5, high) - 0.2 * rest, 0.04 * pose.face, level);
    // Both are measured from the shoulder.
    const base = [0, 0];
    see(base, 0, 0.12, 0.03, 0, level);
    for (let i = 0; i < 2; i++) {
      neck[i] = trunk[i] + bend[i] - base[i];
      neck[2 + i] = trunk[i] + top[i] - base[i];
    }
    const turn = level.yaw + pose.face;
    const down = mix(-0.06, -0.22, high) - 0.5 * rest - 0.25 * Math.max(0, pose.face);
    face[0] = way * Math.cos(down) * Math.cos(turn);
    face[1] = Math.sin(down);
    see(face, 2, -0.55, -0.02 + 0.05 * sway, 0.06 * sway, pose);
    see(tail, 0, -0.85, 0.02 - 0.1 * sway + 0.35 * up, 0.16 * sway, pose);
    see(tail, 2, -1.16, 0.06 + 0.12 * sway + up, -0.1 * sway, pose);
    wing(near, 1, pose);
    // The far wing is held a little higher, or you would see it from its edge.
    wing(far, -1, { ...pose, lift: pose.lift + 0.24 });
  }

  function look([x, y]: number[], view: number[], aspect: number) {
    spotX = ((x - view[2]) / view[0] - 0.5) * aspect;
    spotY = 0.5 - (y - (1 - view[1] - view[3])) / view[1];
  }
  /** How large it can be there, looking that way, with its head and its wings in the picture. */
  function room(spot: number[], view: number[], aspect: number, side: number) {
    look(spot, view, aspect);
    const over = (spot[2] / view[0]) * aspect,
      left = 0.5 * aspect + spotX,
      right = 0.5 * aspect - spotX,
      back = side > 0 ? 1.4 : 1,
      front = 2.4 - back;
    const size = Math.min(
      0.2,
      0.32 * aspect,
      (roof - spotY) / 1.5,
      aspect / 2.4,
      (left + over) / back,
      (right + over) / front
    );
    return spotY < -0.06 ? 0 : size;
  }
  /** How far it has to sit beside its spot, to be in the picture with its tail and its head. */
  function shift(size: number, aspect: number, side: number) {
    const back = side > 0 ? 1.4 : 1;
    return Math.max(size * back - 0.5 * aspect - spotX, Math.min(0.5 * aspect - spotX - size * (2.4 - back), 0));
  }
  /** Whether a part of it is outside the picture where it sits, or behind the buttons. */
  function cut(view: number[], aspect: number) {
    look(perch, view, aspect);
    const back = looking > 0 ? 1.4 : 1,
      x = spotX + aside,
      out = Math.max(small * back - x, x + small * (2.4 - back)) - 0.5 * aspect;
    return out > 0.02 || spotY + 1.2 * small > roof || spotY < -0.15;
  }
  function choose({ view, weight }: Light, aspect: number) {
    let best = Infinity;
    const most = Math.min(0.2, 0.32 * aspect);
    perches.forEach((painting, index) =>
      painting.forEach((spot, i) => {
        for (const side of [1, -1]) {
          const lack = 1 - room(spot, view, aspect, side) / most;
          const cost =
            9 * (1 - weight(index, spot[0])) +
            4 * lack +
            Math.abs(spotX - 0.2 * rover.direction * aspect) / aspect +
            (i ? 0.6 : 0) +
            // It sits with its face to you when there is room for that.
            (spotX > place === side > 0 ? 0.3 : 0);
          if (cost < best) {
            best = cost;
            perch = spot;
            region = index;
            looking = side;
          }
        }
      })
    );
  }

  function shine(left: number, z: number, sky: Light) {
    const { width: w, height: h } = scene.scale;
    const { kind, age: clock, presence } = visitor;
    const { aura, view, time, day, weight } = sky;
    const still = !time;
    const age = still && kind ? pictures[kind] : clock;
    const rest = kind ? visitor.tempo[kind] - clock : 0;
    const show = kind ? presence * (still ? ease(clock / 3) * ease(rest / 3) : 1) : 0;
    const aspect = w / h;
    const begins = fresh !== kind || frame[0] !== aspect || frame[1] !== h;
    // In Still it stays where it came, however you steer.
    if (!still || begins) place = (((rover.x - left) * z) / w - 0.5) * aspect;
    if (fresh !== kind || (still && begins) || age < 2) berth = place / aspect;
    if (fresh !== kind) way = rover.direction;
    // A screen that you turn is another picture. A window that changes a little is not.
    const turned = fresh !== kind || Math.abs(aspect / frame[0] - 1) > 0.1,
      past = Math.max(0, time - frame[2]);
    // Two rows of buttons where hud.css stacks them, else one. When that changes, it glides to its new place.
    const under = 0.5 - (w <= 840 && h >= 480 ? 136 : 80) / h;
    roof = turned || still ? under : mix(under, roof, Math.exp(-5 * past));
    // When you drag the window, it may not fit in its place any more, or its place may be gone. Then it fades, chooses a new one unseen, and comes back.
    const lost = kind === 'gaze' && shape !== `${w} ${h}` && (weight(region, perch[0]) < 0.5 || cut(view, aspect));
    const anew = turned || (lost && (still || !there));
    there = turned || still ? 1 : Math.max(0, Math.min(1, there + (lost && !anew ? -2 : 2) * past));
    if (anew) {
      shape = `${w} ${h}`;
      choose(sky, aspect);
      // While you drag it keeps some room, or it would soon have to go again.
      small = Math.max(0.04, (turned ? 1 : 0.75) * room(perch, view, aspect, looking));
      aside = shift(small, aspect, looking);
    }
    fresh = kind;
    frame[0] = aspect;
    frame[1] = h;
    frame[2] = time;
    frame[3] = day;
    look(perch, view, aspect);
    // The nearest sun of the paintings in view.
    let sunX = 0,
      sunY = 0,
      sum = 0;
    suns.forEach(([x, y], region) => {
      const much = weight(region, x) + 1e-3;
      sunX += much * ((x - view[2]) / view[0] - 0.5) * aspect;
      sunY += much * (0.5 - (y - (1 - view[1] - view[3])) / view[1]);
      sum += much;
    });
    if (!still || begins) {
      sun[0] = Math.max(-0.7 * aspect, Math.min(0.7 * aspect, sunX / sum));
      sun[1] = Math.min(0.55, sunY / sum);
    }
    if (turned || (still && begins) || age < 2) {
      startX = sun[0] / aspect;
      startY = horizon(sun[1]);
    }
    mood.fill(0);
    glow.fill(0);
    body[3] = 0;
    let light = 0,
      middle = 0;
    if (kind === 'ripple') {
      middle = mood[1] = way * mix(-0.7, 0.9, age / 10) * aspect;
      mood[2] = ease((age - 0.3) / 1.6) * ease((10.2 - age) / 2);
      light = 0.14 * mood[2];
    } else if (kind === 'gaze') {
      // It sits on the works with its sails up, as one sail among the others. Then it lifts its head.
      way = looking;
      const wake = ease((age - 9) / 3.5) * ease((25 - age) / 3.5);
      const breath = still ? 0 : Math.sin(age * 0.8);
      hold({
        yaw: 0.72,
        pitch: mix(0.3, 0.55, wake),
        roll: 0.06,
        lift: mix(0.6, 1.12, wake) + 0.02 * breath,
        hand: 0.16 + 0.03 * breath,
        fold: mix(1.1, 0.2, wake),
        neck: wake,
        face: mix(-0.2, 0.25, wake),
        sway: still ? 0.5 : Math.sin(age * 0.5),
        rest: 1 - wake,
        tail: 0,
      });
      // Its wings stay below the buttons, also when the painting moves up behind them.
      const high = (roof - spotY) / 1.5,
        size = Math.max(0.02, Math.min(small, high));
      body[2] = size;
      // Its feet stand on the wall.
      body[0] = spotX + aside - trunk[2] * size;
      body[1] = spotY - (trunk[3] - 0.24) * size;
      // It goes when its wall goes, where one painting gives way to the next.
      const wall = ease(2 * weight(region, perch[0])) * ease((2 * high) / small - 0.5) * ease(there);
      body[3] = ease((age - 1) / 5) * ease((28.4 - age) / 4.5) * wall;
      glow[0] = 0.55 + 0.55 * wake;
      glow[1] = ease((age - 11.5) / 1.5) * ease((25 - age) / 2);
      glow[2] = mix(0.24, 0.12, wake);
      glow[3] = 1;
      light = 0.25 * wake * wall;
      middle = body[0];
    } else if (kind === 'descent') {
      const come = ease((age - 2.5) / (glides - 2.5)),
        away = ease((age - leaves) / 9.5);
      const size = Math.min(0.345, 0.43 * (aspect - 0.02), (roof + 0.05) / 1.21);
      // Strong strokes when it comes and goes. In between it hangs in the warm wind.
      const calm = ease((age - glides + 2) / 3) * ease((leaves + 1 - age) / 2);
      const beat = still ? 0.6 : age * 2.1;
      const reach = still ? 0 : mix(0.45, 0.06, calm) * (1 - 0.6 * come * (1 - away));
      const wind = still ? 0 : Math.sin(age * 0.7);
      const eye = ease((age - looks) / 2) * ease((leaves + 1 - age) / 2);
      const give = ease((age - shares) / 2.5) * ease((leaves - age) / 2.5);
      hold({
        yaw: mix(mix(1.2, 0.62, come), -0.5, away),
        pitch: mix(mix(-0.1, 0.12, come), 0.5, away) + 0.03 * wind,
        roll: mix(mix(0.5, 0.1, come), 0.35, away) + 0.03 * wind + 0.06 * give,
        lift: 0.16 + 0.25 * away + reach * Math.sin(beat),
        // The hand follows the arm.
        hand: 0.15 * calm + 0.9 * reach * Math.sin(beat - 0.9),
        fold: 0.1 * reach * (1 + Math.cos(beat)),
        neck: mix(0.25, 0.7, eye),
        face: 0.3 * eye,
        sway: still ? 0.4 : Math.sin(age * 0.9),
        rest: 0,
        // Out of the way of the rover.
        tail: 0.2 * come * (1 - away),
      });
      const beside = berth * aspect + way * 0.4 * Math.min(1, aspect);
      const arc = Math.sin(Math.PI * come);
      const high = 0.08;
      body[0] = mix(mix(startX * aspect, beside, come), sun[0], away) - way * 0.16 * arc * Math.min(1, aspect);
      body[1] = mix(mix(startY, high, come) + 0.05 * arc, horizon(sun[1]), away) - 0.03 * reach * Math.sin(beat);
      body[2] = mix(mix(0.05, size, come ** 1.5), 0.05, away);
      const whole = (body[2] / size) ** 3;
      // As much room as its wings need in the widest beat, so that none of them leaves the picture.
      const back = body[2] * mix(1.78, 1.5, whole),
        ahead = body[2] * mix(1.36, 0.8, whole);
      body[0] = way * Math.max(back - 0.5 * aspect, Math.min(0.5 * aspect - ahead, way * body[0]));
      body[1] = Math.min(body[1], roof - body[2] * mix(1.78, 1.21, whole ** 2));
      body[3] = ease((age - 2) / 2) * ease((leaves + 9.5 - age) / 2.5);
      glow[0] = 0.6 + 0.4 * come + 0.35 * give;
      glow[1] = eye;
      glow[2] = 0.45 * (1 - come) + 0.45 * away;
      mood[0] = ease(age / 5) * ease((38.6 - age) / 6);
      mood[1] = berth * aspect;
      mood[3] = give;
      light = 0.45 * come * (1 - away) + 0.55 * give;
      middle = body[0];
    } else if (kind) {
      // Far away it glides from one warm wind to the next.
      const beat = still ? 0.8 : age * 2.6,
        reach = still ? 0.2 : 0.5 * bump((age * 0.17) % 1);
      hold({
        yaw: 0.35,
        pitch: 0.06,
        roll: 0.35,
        lift: 0.45 + reach * Math.sin(beat),
        hand: 0.1 + 0.8 * reach * Math.sin(beat - 0.9),
        fold: 0,
        neck: 0.1,
        face: 0,
        sway: still ? 0.4 : Math.sin(age),
        rest: 0,
        tail: 0,
      });
      body[2] = Math.min(0.1, 0.17 * aspect);
      body[0] = way * mix(-0.25, 0.33, age / 17) * aspect;
      body[1] = Math.min(roof - 1.9 * body[2], 0.24) - 0.04 * Math.sin((age / 17) * Math.PI);
      body[3] = ease(age / 3) * ease((16.6 - age) / 3);
      glow[0] = 0.75;
      glow[2] = 0.36;
      light = 0.12 * body[3];
      middle = body[0];
    }
    sun[2] = way;
    sun[3] = show;
    beast.setVisible(show > 0.002 || cold);
    aura.x = Math.max(0, Math.min(1, 0.5 + middle / aspect));
    aura.hush = visitor.hush;
    aura.power = Math.min(1, 0.85 * light) * show;
    if (show <= 0.002 && !cold) return;
    beast
      .setUniform('uView', view)
      .setUniform('uFrame', frame)
      .setUniform('uMood', mood)
      .setUniform('uBody', body)
      .setUniform('uGlow', glow)
      .setUniform('uSun', sun)
      .setUniform('uTrunk', trunk)
      .setUniform('uNeck', neck)
      .setUniform('uFace', face)
      .setUniform('uTail', tail);
    for (let i = 0; i < 3; i++) beast.setUniform(nears[i], near[i]).setUniform(fars[i], far[i]);
  }
  function draw(left: number, base: number, z: number, { aura }: Light) {
    const { width: w, height: h } = scene.scale;
    if (!cold) beast.setPosition(w / 2, h / 2).setScale(w, h);
    cold = false;
    warmth
      .setVisible(aura.power > 0.01)
      .setPosition((rover.x - left) * z, base - (rover.y + 34) * z)
      .setDisplaySize(470 * z, 220 * z)
      .setAlpha(0.45 * aura.power);
  }
  return { shine, draw };
}
const nears = ['uNearA', 'uNearB', 'uNearC'] as const;
const fars = ['uFarA', 'uFarB', 'uFarC'] as const;
