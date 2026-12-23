import Phaser from 'phaser';
import { glides, leafBird, leaves, looks, shares } from '@/config/wonders/leafBird';
import { PARTICLE, PARTICLE_ATLAS } from '@/systems/effects/particleTextureFactory';
import type { Rover } from '@/systems/exploration/rover';
import type { Visitor } from '@/systems/exploration/visitor';
import { ease } from '@/systems/flight/passage';
import type { Light } from '../light';

// Banks in each painting where a tree can stand: from the left and from the top. The first is the finest.
const perches = [
  [
    [0.285, 0.466],
    [0.7, 0.392],
    [0.353, 0.412],
    [0.742, 0.47],
    [0.582, 0.492],
    [0.804, 0.514],
    [0.228, 0.548],
    [0.13, 0.55],
    [0.92, 0.48],
  ],
  [
    [0.458, 0.448],
    [0.229, 0.498],
    [0.726, 0.598],
    [0.342, 0.606],
    [0.675, 0.44],
    [0.83, 0.46],
    [0.1, 0.485],
    [0.93, 0.53],
  ],
  [
    [0.419, 0.525],
    [0.508, 0.525],
    [0.819, 0.537],
    [0.606, 0.412],
    [0.171, 0.537],
    [0.023, 0.5],
    [0.116, 0.49],
    [0.96, 0.54],
  ],
];
/** Where the sun stands in each painting. */
const suns = [
  [0.148, 0.33],
  [0.338, 0.09],
  [0.687, 0.38],
];
// The second of each appearance that Still shows.
const pictures = { ripple: 4.4, gaze: 17, descent: 22.5, greeting: 8 };
const mix = (a: number, b: number, u: number) => a + (b - a) * u;
/** A low sun may stand behind the hills. The bird comes and goes above them. */
const horizon = (y: number) => Math.max(0.09, y);
/** How high its crown reaches above its feet. */
const high = 1.42;
const bump = (u: number) => Math.sin(Math.PI * Math.max(0, Math.min(1, u))) ** 2;

/** How it holds itself. Angles in radians, all of them measured on the bird. */
interface Pose {
  /** Turned to you, nose up, rolled so that you see it from above. */
  yaw: number;
  pitch: number;
  roll: number;
  /** How high the arms are, and the hands on top of that. */
  lift: number;
  hand: number;
  /** 0 with open wings, 1 with folded ones. */
  fold: number;
  /** How high it holds its head, and how far that turns to you. */
  neck: number;
  face: number;
  /** How far it sits. */
  sit: number;
  /** Half the angle of its tail, how much it bends, and its length. */
  fan: number;
  bend: number;
  long: number;
}

export function livingGarden(scene: Phaser.Scene, rover: Rover, visitor: Visitor) {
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
    .shader({ name: 'LeafBird', fragmentSource: leafBird, initialUniforms: { uAir: 0, uDome: 1 } }, -2, -2, 1, 1, [
      'surface-air',
      'surface-sky-light',
    ])
    // In front of the sky, behind the hills beside the road.
    .setDepth(-1.5);
  const warmth = scene.add
    .image(0, 0, PARTICLE_ATLAS, PARTICLE.glow)
    .setBlendMode(Phaser.BlendModes.ADD)
    .setTint(0xffc45e)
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
    before = 0,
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
    const joint = [0.1, 0.05, 0.04];
    // The arm goes out from the shoulder, and the feathers back from the arm: forward, out, and how high that turns.
    const put = (into: number[], at: number, from: number[], open: number[], shut: number[], up: number) => {
      const o = mix(open[1], shut[1], fold),
        end = [
          from[0] + mix(open[0], shut[0], fold),
          from[1] + o * Math.cos(up),
          from[2] + o * Math.sin(up) - 0.05 * fold * (into === out[0] ? 0 : 1),
        ];
      see(into, at, end[0], end[2], side * end[1], pose);
      return end;
    };
    const fore = lift + 0.4 * hand,
      last = lift + hand;
    const elbow = put(out[0], 0, joint, [0.05, 0.32], [-0.17, 0.05], lift),
      wrist = put(out[0], 2, elbow, [0.1, 0.34], [0.2, 0.02], fore);
    put(out[1], 0, elbow, [-0.46, 0.05], [-0.42, 0], fore);
    put(out[1], 2, wrist, [-0.42, 0.26], [-0.62, 0.02], last);
    put(out[2], 0, wrist, [0.0, 0.78], [-0.72, 0.03], last);
  }
  function hold(pose: Pose) {
    const { neck: high, sit } = pose;
    see(trunk, 0, mix(0.15, 0.1, sit), mix(0.02, 0.1, sit), 0, pose);
    see(trunk, 2, mix(-0.15, -0.08, sit), mix(0, -0.04, sit), 0, pose);
    // The neck stays upright by itself, however the trunk leans.
    const level = { ...pose, pitch: 0.35 * pose.pitch, roll: 0.35 * pose.roll };
    const bend = [0, 0],
      top = [0, 0];
    see(bend, 0, mix(0.2, 0.17, high), mix(0.02, 0.12, high), 0, level);
    see(top, 0, mix(0.4, 0.13, high), mix(0.06, 0.4, high), 0.03 * pose.face, level);
    for (let i = 0; i < 2; i++) {
      neck[i] = trunk[i] + bend[i];
      neck[2 + i] = trunk[i] + top[i];
    }
    const turn = level.yaw + pose.face;
    const down = mix(-0.05, -0.1, high);
    face[0] = way * Math.cos(down) * Math.cos(turn);
    face[1] = Math.sin(down);
    face[3] = sit;
    const along = Math.atan2(trunk[3] - trunk[1], trunk[2] - trunk[0]);
    tail[0] = mix(along, Math.PI / 2 + way * 0.06, sit);
    tail[1] = pose.fan;
    tail[2] = pose.bend;
    tail[3] = pose.long;
    wing(near, 1, pose);
    // The far wing is held a little higher, or you would see it from its edge.
    wing(far, -1, { ...pose, lift: pose.lift + 0.38 });
  }

  function look([x, y]: number[], view: number[], aspect: number) {
    spotX = ((x - view[2]) / view[0] - 0.5) * aspect;
    spotY = 0.5 - (y - (1 - view[1] - view[3])) / view[1];
  }
  /** How large it can be there, with its whole crown in the picture. */
  function room(spot: number[], view: number[], aspect: number) {
    look(spot, view, aspect);
    const over = (0.012 / view[0]) * aspect;
    const size = Math.min(0.15, 0.3 * aspect, (roof - spotY) / high, (0.5 * aspect - Math.abs(spotX) + over) / 1.15);
    return spotY < -0.1 ? 0 : size;
  }
  /** How far it has to stand beside its spot, to be in the picture. */
  function shift(size: number, aspect: number) {
    const most = Math.max(0, 0.5 * aspect - 1.15 * size);
    return Math.max(-most, Math.min(most, spotX)) - spotX;
  }
  /** Whether a part of it is outside the picture where it sits, or behind the buttons. */
  function cut(view: number[], aspect: number) {
    look(perch, view, aspect);
    const out = Math.abs(spotX + aside) + 1.15 * small - 0.5 * aspect;
    return out > 0.02 || spotY + high * small > roof + 0.02 || spotY < -0.15;
  }
  function choose({ view, weight }: Light, aspect: number) {
    let best = Infinity;
    const most = Math.min(0.15, 0.3 * aspect);
    perches.forEach((painting, index) =>
      painting.forEach((spot, i) => {
        const lack = 1 - room(spot, view, aspect) / most;
        const cost =
          9 * (1 - weight(index, spot[0])) +
          4 * lack +
          Math.abs(spotX - 0.2 * rover.direction * aspect) / aspect +
          (i ? 0.3 : 0);
        if (cost < best) {
          best = cost;
          perch = spot;
          region = index;
          // It looks at the road that you came along.
          looking = spotX > place ? -1 : 1;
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
    const comes = fresh !== kind,
      // On the clock of the visit, which also runs in Still.
      past = comes ? 0 : Math.max(0, clock - before);
    before = clock;
    // Two rows of buttons where hud.css stacks them, else one. When that changes, it glides to its new place.
    const under = 0.5 - (w <= 840 && h >= 480 ? 136 : 80) / h;
    roof = comes || still ? under : mix(under, roof, Math.exp(-5 * past));
    // When you drag the window, it may not fit in its place any more, or its place may be gone. Then it fades, chooses a new one unseen, and comes back.
    // The same when you drive on until it is out of the picture, or into the next painting.
    look(perch, view, aspect);
    const stands = spotX + aside,
      head = stands + 0.4 * looking * small;
    const behind = Math.max(Math.abs(stands), Math.abs(head)) > 0.5 * aspect || weight(region, perch[0]) < 0.3;
    const lost = kind === 'gaze' && (behind || (shape !== `${w} ${h}` && cut(view, aspect)));
    const anew = comes || (lost && !there);
    there = comes ? 1 : Math.max(0, Math.min(1, there + (lost && !anew ? -2 : 2) * past));
    if (anew) {
      shape = `${w} ${h}`;
      choose(sky, aspect);
      // While you drag it keeps some room, or it would soon have to go again.
      small = Math.max(0.04, (comes ? 1 : 0.75) * room(perch, view, aspect));
      aside = shift(small, aspect);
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
    if (comes || (still && begins) || age < 2) {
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
      // One tree among the others. Then its crown stirs, opens, and under it a head comes up.
      way = looking;
      const wake = ease((age - 9) / 3) * ease((27 - age) / 3),
        open = ease((age - 11) / 3.5) * ease((25.5 - age) / 3.5);
      const breath = still ? 0 : Math.sin(age * 0.8);
      hold({
        yaw: 0.3,
        pitch: 0.35,
        roll: 0,
        lift: -0.5,
        hand: 0,
        fold: 1,
        neck: wake,
        face: 0.35 * wake + 0.25 * open * (still ? 0.4 : Math.sin(age * 0.55)),
        sit: 1,
        fan: mix(0.8, 1.4, open) + 0.012 * breath,
        // It shakes its tail when it opens it.
        bend: still ? 0 : 0.03 * breath + 0.03 * open * Math.sin(age * 21) * ease((14.5 - age) / 1.5),
        long: mix(0.92, 1.05, open),
      });
      const size = Math.max(0.02, Math.min(small, (roof - spotY) / high));
      // Its feet stand on the bank: the hip is a leg above them.
      const lift = 0.27 - trunk[3];
      trunk[1] += lift;
      trunk[3] += lift;
      neck[1] += lift;
      neck[3] += lift;
      for (const side of [near, far])
        side.forEach((points, i) => {
          points[1] += lift;
          if (i < 2) points[3] += lift;
        });
      body[0] = spotX + aside;
      body[1] = spotY;
      body[2] = size;
      face[2] = open;
      // It goes when its bank goes, where one painting gives way to the next.
      const bank = ease(2 * weight(region, perch[0])) * ease((2 * size) / small - 0.5) * ease(there);
      body[3] = ease((age - 1) / 5) * ease((30.8 - age) / 3.5) * bank;
      glow[0] = open;
      glow[1] = ease((age - 11) / 1) * ease((26 - age) / 1.5);
      glow[2] = mix(0.2, 0.14, wake);
      glow[3] = 1 - wake;
      light = 0.3 * open * bank;
      middle = body[0];
    } else if (kind === 'descent') {
      const come = ease((age - 2.5) / (glides - 2.5)),
        away = ease((age - leaves) / 9.5);
      const size = Math.max(0.04, Math.min(0.29, (aspect - 0.03) / 2.85, (roof - 0.03) / 1.25));
      body[2] = mix(mix(0.04, size, come ** 1.5), 0.04, away);
      // How high its wings reach while it glides. When it turns, that is a little more.
      const least = 1.26 + 0.1 * Math.min(1, 8 * Math.max(away, 1 - come));
      // Strong strokes when it comes and goes. In between it glides, and as long as it is too large to lift its wings
      // without going down behind the hills.
      const calm = Math.max(
        ease((age - glides + 2) / 3) * ease((leaves + 1 - age) / 2),
        Math.min(1, (1.66 - (roof - 0.03) / body[2]) / (1.66 - least))
      );
      const beat = still ? 0.9 : age * 3.1;
      const reach = still ? 0 : mix(0.62, 0.07, calm);
      const wind = still ? 0 : Math.sin(age * 0.7);
      const eye = ease((age - looks) / 2) * ease((leaves + 1 - age) / 2);
      const give = ease((age - shares) / 2.5) * ease((leaves + 1 - age) / 3);
      const yaw = mix(mix(1.1, 0.5, come), -0.45, away);
      hold({
        yaw,
        pitch: mix(mix(-0.15, 0.1, come), 0.4, away) + 0.03 * wind,
        roll: mix(mix(0.45, 0.08, come), 0.4, away) + 0.03 * wind + 0.08 * give,
        lift: mix(0.38, 0.16, calm) + reach * Math.sin(beat),
        // The hand follows the arm.
        hand: 0.22 + 0.8 * reach * Math.sin(beat - 0.9),
        fold: 0.12 * reach * (1 + Math.cos(beat)),
        neck: 0.55 * eye,
        face: 0.35 * eye,
        sit: 0,
        fan: 0.13 + 0.2 * give,
        bend: 0.05 + 0.05 * wind,
        long: 1.75 * mix(0.5, 1, Math.cos(yaw)),
      });
      face[2] = 0.3 + 0.7 * eye;
      const beside = berth * aspect + way * 0.4 * Math.min(1, aspect);
      const arc = Math.sin(Math.PI * come);
      body[0] = mix(mix(startX * aspect, beside, come), sun[0], away) - way * 0.16 * arc * Math.min(1, aspect);
      body[1] =
        mix(mix(startY, 0.1, come) + 0.05 * arc, horizon(sun[1]), away) - 0.04 * reach * body[2] * Math.sin(beat);
      const whole = (body[2] / size) ** 3;
      // As much room as it needs in the widest beat, so that no feather leaves the picture.
      const back = body[2] * mix(1.88, 2, whole),
        ahead = body[2] * mix(1.6, 0.8, whole);
      body[0] = way * Math.max(back - 0.5 * aspect, Math.min(0.5 * aspect - ahead, way * body[0]));
      // Its wings reach highest when they beat.
      body[1] = Math.min(body[1], roof - body[2] * mix(1.66, least, still ? 1 : calm));
      body[3] = ease((age - 2) / 2) * ease((leaves + 9.5 - age) / 2.5);
      glow[0] = 0.4 + 0.6 * give;
      glow[1] = 0.6 + 0.4 * eye;
      glow[2] = 0.45 * (1 - come) + 0.45 * away;
      mood[0] = ease(age / 5) * ease((38.6 - age) / 6);
      mood[1] = berth * aspect;
      mood[3] = give;
      light = 0.35 * come * (1 - away) + 0.55 * give;
      middle = body[0];
    } else if (kind) {
      // Far away it flies from one garden to the next.
      const beat = still ? 0.8 : age * 3.4,
        reach = still ? 0.2 : 0.6 * bump((age * 0.17) % 1);
      hold({
        yaw: 0.3,
        pitch: 0.06,
        roll: 0.35,
        lift: 0.3 + reach * Math.sin(beat),
        hand: 0.1 + 0.8 * reach * Math.sin(beat - 0.9),
        fold: 0,
        neck: 0,
        face: 0,
        sit: 0,
        fan: 0.13,
        bend: 0.1,
        long: 1.6,
      });
      face[2] = 0.3;
      body[2] = Math.min(0.09, 0.15 * aspect);
      body[0] = way * mix(-0.22, 0.33, age / 17) * aspect;
      body[1] = Math.min(roof - 1.65 * body[2], 0.26) - 0.04 * Math.sin((age / 17) * Math.PI);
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
