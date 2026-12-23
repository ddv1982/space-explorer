import Phaser from 'phaser';
import { arrives, cloudRay, leaves, looks, returns, slips } from '@/config/wonders/cloudRay';
import { PARTICLE, PARTICLE_ATLAS } from '@/systems/effects/particleTextureFactory';
import type { Rover } from '@/systems/exploration/rover';
import type { Visitor } from '@/systems/exploration/visitor';
import { ease } from '@/systems/flight/passage';
import type { Light } from '../light';

/** Where the light in the sky stands in each painting. */
const suns = [
  [0.42, 0.42],
  [0.565, 0.26],
  [0.5, 0.2],
];
/** Clouds in each painting where somebody fits in. */
const skies = [
  [
    [0.05, 0.27],
    [0.72, 0.3],
    [0.95, 0.15],
  ],
  [
    [0.08, 0.2],
    [0.7, 0.18],
    [0.91, 0.15],
  ],
  [
    [0.22, 0.14],
    [0.76, 0.22],
    [0.96, 0.23],
  ],
];
/** How high in each painting there is open air to cross. */
const lanes = [0.37, 0.13, 0.48];
// The second of each appearance that Still shows.
const pictures = { ripple: 4, gaze: 18, descent: 21.5, greeting: 9 };
const mix = (a: number, b: number, u: number) => a + (b - a) * u;
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
type Point = [number, number, number];

/** How a ray holds itself: where it flies in space, how far it leans so that you see its back, and its wings. */
interface Pose {
  ahead: Point;
  roll: number;
  /** How high its wings are, and the tips on top of that. */
  lift: number;
  hand: number;
}

/** One animal: the numbers for its shader, and how much room it takes. */
function ray(scene: Phaser.Scene) {
  const four = () => [0, 0, 0, 0];
  const body = [0, 0, 1, 0],
    mood = four(),
    ahead = four(),
    side = four(),
    up = four(),
    tail = four(),
    glow = four(),
    sun = four(),
    quad = [0, 0, 1, 1];
  const picture = scene.add.shader(
    { name: 'CloudRay', fragmentSource: cloudRay, initialUniforms: { uAir: 0 } },
    -2,
    -2,
    1,
    1,
    ['surface-air']
  );
  function hold({ ahead: [x, y, z], roll, lift, hand }: Pose, steep = 1.8) {
    // It never flies straight at you or away from you: there is always something of its side to see.
    const flat = Math.hypot(x, y),
      depth = clamp(z, -steep * flat, steep * flat),
      long = Math.hypot(flat, depth) || 1;
    const [ax, ay, az] = [x / long, y / long, depth / long];
    const level = Math.hypot(ax, az) || 1;
    const bx = -az / level,
      bz = ax / level;
    const [cx, cy, cz] = [-bz * ay, bz * ax - bx * az, bx * ay];
    // You see its back, whichever way it goes.
    const lean = roll * clamp(3 * ax, -1, 1),
      cos = Math.cos(lean),
      sin = Math.sin(lean);
    ahead.splice(0, 4, ax, ay, az, lift);
    side.splice(0, 4, bx * cos - cx * sin, -cy * sin, bz * cos - cz * sin, hand);
    up.splice(0, 3, cx * cos + bx * sin, cy * cos, cz * cos + bz * sin);
  }
  /** How far it reaches from its middle: left, right, down and up. */
  function room(reach: number) {
    const out = [0, 0, 0, 0];
    for (const lift of [ahead[3] - reach, ahead[3] + reach])
      for (let s = -1; s <= 1; s += 0.25)
        for (const f of [0.42 - 0.62 * Math.abs(s), -0.5 + 0.3 * Math.abs(s)]) {
          const h = lift * s * s + side[3] * s ** 4;
          for (const i of [0, 1]) {
            const at = ahead[i] * f + side[i] * s + up[i] * h;
            out[2 * i] = Math.min(out[2 * i], at);
            out[2 * i + 1] = Math.max(out[2 * i + 1], at);
          }
        }
    for (const i of [0, 1]) {
      out[2 * i] = Math.min(out[2 * i], tail[2 + i]) - 0.05;
      out[2 * i + 1] = Math.max(out[2 * i + 1], tail[2 + i]) + 0.05;
    }
    return out;
  }
  return { picture, body, mood, ahead, side, up, tail, glow, sun, quad, hold, room };
}

export function livingCradle(scene: Phaser.Scene, rover: Rover, visitor: Visitor) {
  const frame = [1, 720, 0, 0],
    mist = [0, 0, 0, 0];
  // Built while the ship is still landing, so the program is ready long before it is needed.
  const mother = ray(scene),
    calf = ray(scene);
  // In front of the sky, behind the hills beside the road. The calf comes to you.
  mother.picture.setDepth(-1.5);
  calf.picture.setDepth(-1.6);
  const warmth = scene.add
    .image(0, 0, PARTICLE_ATLAS, PARTICLE.glow)
    .setBlendMode(Phaser.BlendModes.ADD)
    .setTint(0x9dffe0)
    .setDepth(6.9)
    .setVisible(false);
  let cold = true,
    place = 0,
    // How high the ship is on the screen, and where the calf thinks it is. It follows slowly, also when you turn round.
    height = -0.2,
    ship = -0.2,
    shipX = 0,
    layer = -1.6,
    // Where it comes beside you, as a part of the width. It does not follow your turns after that.
    berth = 0,
    way = 1,
    // Where in the painting the cloud hangs, as a part of its width, and the same on the screen.
    spotX = 0.5,
    spotY = 0.3,
    lane = 0.2,
    // How high they fly on the screen when they greet you.
    high = 0.2,
    across = 0,
    roof = 0.4,
    fresh: typeof visitor.kind;

  const beat = (age: number, pace: number) => Math.sin(age * pace);
  /** Lets the tail hang behind it. */
  function trail(it: typeof mother, age: number, long: number) {
    const [ax, ay] = it.ahead;
    const sway = 0.1 * Math.sin(age * 1.1);
    it.tail[0] = -0.95 * ax * long + sway * ay;
    it.tail[1] = -0.95 * ay * long - 0.04;
    it.tail[2] = -1.5 * ax * long - 1.6 * sway * ay;
    it.tail[3] = -1.5 * ay * long - 0.1 + 0.8 * sway;
  }
  /** Keeps all of it between the sides of the picture and below the buttons. */
  function keep(it: typeof mother, aspect: number, reach: number, closed = true) {
    const { body, room } = it;
    const [west, east, , top] = room(reach);
    const least = -0.5 * aspect + 0.01 - west * body[2],
      most = 0.5 * aspect - 0.01 - east * body[2];
    if (closed) body[0] = least > most ? 0.5 * (least + most) : clamp(body[0], least, most);
    body[1] = Math.min(body[1], roof - top * body[2]);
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
    const comes = fresh !== kind,
      begins = comes || frame[0] !== aspect || frame[1] !== h,
      past = Math.max(0, time - frame[2]);
    // In Still it stays where it came, however you steer.
    if (!still || begins) place = (((rover.x - left) * z) / w - 0.5) * aspect;
    if (comes) way = rover.direction;
    if (comes || (still && begins) || age < (kind === 'ripple' ? 0.3 : 1.5)) berth = place / aspect;
    const late = Math.exp(-1.2 * past);
    ship = comes || (still && begins) ? height : still ? ship : mix(height, ship, late);
    shipX = comes || (still && begins) ? place / aspect : still ? shipX : mix(place / aspect, shipX, late);
    // Two rows of buttons where hud.css stacks them, else one. When that changes, it glides to its new place.
    const under = 0.5 - (w <= 840 && h >= 480 ? 136 : 80) / h;
    roof = comes || still ? under : mix(under, roof, Math.exp(-5 * past));
    const small = Math.max(0.04, Math.min(0.17, 0.25 * aspect, 0.45 * roof));
    if (comes) {
      // An open piece of sky ahead of you.
      const most = Math.max(0.05, 0.5 - (1.2 * small) / aspect);
      const x = clamp(place / aspect + 0.3 * rover.direction, -most, most);
      spotX = view[2] + (x + 0.5) * view[0];
      spotY = 1 - view[1] - view[3] + 0.33 * view[1];
      // Better still, one where the painter made a cloud.
      let best = 0.45;
      skies.forEach((spots, region) => {
        for (const [sx, sy] of spots) {
          const at = (sx - view[2]) / view[0] - 0.5,
            off = Math.abs(at - x) + (Math.abs(at - place / aspect) < 0.16 ? 1 : 0);
          if (weight(region, sx) < 0.6 || Math.abs(at) > most || off > best) continue;
          best = off;
          spotX = sx;
          spotY = sy;
        }
      });
    } else if (begins && kind === 'gaze') {
      // Another window shows another part of the painting. It stays where it was on the screen. If you had left it
      // behind, it stays in its own piece of sky, unless that is now on the other side of you. Then it
      // takes a place on its own side.
      const there = (spotX - view[2]) / view[0] - 0.5;
      if (Math.abs(across) > 0.5 && there * across < 0) across = 0.3 * Math.sign(across);
      if (Math.abs(across) <= 0.5) spotX = view[2] + (across + 0.5) * view[0];
    }
    fresh = kind;
    frame[0] = aspect;
    frame[1] = h;
    frame[2] = time;
    frame[3] = day;
    if (!still || begins) {
      let sum = 0;
      const lamp = [0, 0];
      if (begins) lane = 0;
      suns.forEach(([x, y], region) => {
        const much = weight(region, x) + 1e-3;
        lamp[0] += much * ((x - view[2]) / view[0] - 0.5) * aspect;
        lamp[1] += much * (0.5 - (y - (1 - view[1] - view[3])) / view[1]);
        sum += much;
        if (begins) lane += much * lanes[region];
      });
      if (begins) lane /= sum;
      // A low and wide window may show only what is above or below that lane.
      high = Math.max(0, 0.5 - (lane - (1 - view[1] - view[3])) / view[1]);
      for (const { sun } of [mother, calf]) {
        sun[0] = clamp(lamp[0] / sum, -0.8 * aspect, 0.8 * aspect);
        sun[1] = lamp[1] / sum;
      }
    }
    calf.sun[2] = 1;
    for (const { mood, glow, body, up } of [mother, calf]) {
      mood.fill(0);
      glow.fill(0);
      body[3] = up[3] = 0;
    }
    const { body, mood, glow } = mother;
    let light = 0,
      middle = 0;
    let near = -1.6;
    if (kind === 'ripple') {
      // A note goes through the clouds, and nobody hears it.
      middle = mood[1] = (berth + 0.2 * way) * aspect;
      mood[2] = 0.17 * age;
      mood[3] = ease((age - 0.3) / 1) * ease((10.5 - age) / 4);
      light = 0.14 * mood[3];
    } else if (kind === 'gaze') {
      // One of the painted clouds breathes. Then it opens, and there is somebody in it, with somebody under her wing.
      across = (spotX - view[2]) / view[0] - 0.5;
      const face = across > place / aspect ? -1 : 1;
      if (comes) way = face;
      const wake = ease((age - 7) / 5) * ease((29 - age) / 5);
      const flap = still ? 0.2 : beat(age, 0.9);
      mother.hold({
        ahead: [way * 0.94, 0.12, 0.34],
        roll: mix(0.42, 0.62, wake),
        lift: mix(0.3, 0.12, wake) + (0.04 + 0.12 * wake) * flap,
        hand: 0.1 * wake * (still ? 0 : beat(age - 0.6, 0.9)) - 0.1,
      });
      trail(mother, still ? 1 : age, 0.75);
      body[0] = across * aspect;
      // A low and wide window may show only what is above or below its cloud.
      body[1] =
        Math.max(0.02, 0.5 - (spotY - (1 - view[1] - view[3])) / view[1]) + (still ? 0 : 0.006 * beat(age, 0.5));
      body[2] = small;
      keep(mother, aspect, 0.16);
      body[3] = ease((age - 0.5) / 5) * ease((31.6 - age) / 4);
      glow[2] = ease((age - 10) / 1.2) * ease((26 - age) / 1.2);
      // The cloud breathes light, twice before it opens and once after it has closed.
      mist[0] = 0.7 * body[3] * (still ? 0.4 : 0.5 - 0.5 * Math.cos(age * 1.5)) * (1 - 0.7 * wake);
      glow[3] = 1 - ease((age - 8) / 5) * ease((29 - age) / 5);
      glow[0] = 0.32 * Math.max(0, age - 16);
      glow[1] = 0.8 * ease((age - 15.5) / 1) * ease((21 - age) / 2);
      // The small one looks out from under her, and goes back.
      const peek = ease((age - 13.5) / 2) * ease((24 - age) / 2);
      calf.hold({ ahead: [way * 0.9, 0.05, 0.42], roll: 0.5, lift: 0.1 + 0.2 * (still ? 0 : beat(age, 2.1)), hand: 0 });
      trail(calf, still ? 2 : age, 0.5);
      calf.body[0] = body[0] + way * small * mix(0.05, 0.22, peek);
      calf.body[1] = body[1] - small * mix(0.1, 0.62, peek);
      calf.body[2] = 0.34 * small;
      calf.body[3] = ease(4 * peek) * body[3];
      calf.glow[2] = ease((age - 15) / 0.8);
      calf.glow[0] = 0.5 * Math.max(0, age - 16);
      calf.glow[1] = glow[1];
      light = 0.25 * wake;
      middle = body[0];
    } else if (kind === 'descent') {
      const size = Math.max(0.05, Math.min(0.36, 0.3 * aspect, 0.92 * roof));
      const come = ease((age - 1.5) / (arrives - 1.5)),
        away = ease((age - leaves) / 11);
      const calm = ease((age - arrives + 2) / 3) * ease((leaves + 2 - age) / 3);
      const eye = ease((age - looks) / 1.2) * ease((leaves + 1 - age) / 1.5);
      const pace = 1.35,
        reach = mix(0.38, 0.13, calm);
      const flap = still ? 0.3 : beat(age, pace);
      mother.hold({
        ahead: [way * 0.95, mix(mix(-0.16, 0.06, come), 0.3, away), mix(mix(-0.1, 0.32, come), -0.55, away)],
        roll: mix(0.42, 0.66, calm),
        // Mostly down, so that she keeps her height.
        lift: mix(-0.16, 0.1, calm) + reach * flap,
        hand: (still ? 0 : 0.6 * reach * beat(age - 0.5, pace)) - 0.05,
      });
      trail(mother, still ? 1 : age, 0.85);
      body[2] = mix(size * mix(1.12, 1, come), 0.25 * size, away);
      const beside = berth * aspect + way * 0.22 * Math.min(1, aspect);
      const target = clamp(beside, -0.5 * aspect, 0.5 * aspect);
      body[0] = target;
      body[1] = mix(mix(0.3, 0.17, come), 0.34, away) + (still ? 0 : 0.008 * beat(age, 0.6));
      keep(mother, aspect, 0.2);
      // She comes from behind you, and leaves for the light.
      body[0] = mix(mix(-way * (0.5 * aspect + 1.9 * size), body[0], come), way * 0.3 * aspect, away);
      body[3] = ease((age - 1) / 1.5) * ease((leaves + 11.3 - age) / 3.5);
      mother.up[3] = 0.5 * away;
      glow[2] = eye;
      const song = age - slips - 1;
      glow[0] = 0.4 * (song % 5);
      glow[1] = song > 0 ? ease((song % 5) / 0.6) * ease((4.4 - (song % 5)) / 1.5) * ease((returns + 3 - age) / 2) : 0;
      if (still) glow[0] = 0.5;
      // The calf: out from under her wing, twice round your ship, and home.
      const where = (at: number): Point => {
        const go = ease((at - slips) / 3.4) * ease((returns + 3 - at) / 3.4);
        // It joins its circle and leaves it in full flight, so that it never has to stop and turn on the spot.
        const turn = (at - slips - 3.45) * 1.18,
          wide = Math.min(0.24, 0.3 * aspect);
        const home = [body[0] - way * 0.05 * size, body[1] - 0.12 * size, -0.4];
        const most = Math.max(0, 0.5 * aspect - wide - 0.45 * size),
          x = clamp(shipX * aspect, -most, most);
        return [
          mix(home[0], x + way * wide * Math.cos(turn), go),
          mix(home[1], ship + 0.075 + 0.31 * wide * Math.sin(turn), go),
          mix(home[2], -wide * Math.sin(turn), go),
        ];
      };
      const here = where(age),
        next = where(age + 0.25);
      const out = age > slips && age < returns + 3;
      if (out) {
        calf.hold(
          {
            ahead: [next[0] - here[0], next[1] - here[1], next[2] - here[2]],
            roll: 0.8,
            lift: 0.08 + (still ? 0.1 : 0.22 * beat(age, 4.2)),
            hand: still ? 0 : 0.14 * beat(age - 0.2, 4.2),
          },
          1.2
        );
        trail(calf, age * 1.6, 0.55);
        const go = ease((age - slips) / 3.4) * ease((returns + 3 - age) / 3.4);
        calf.body[0] = here[0];
        calf.body[1] = here[1];
        calf.body[2] = size * mix(0.2, 0.26, go) * (1 + 0.5 * here[2]);
        calf.body[3] = ease(8 * go);
        calf.glow[2] = 1;
        calf.glow[0] = glow[0];
        calf.glow[1] = glow[1];
        // Behind her wing, behind your ship, or between you and the ship.
        if (go >= 0.4) near = here[2] > 0 ? 9.5 : 2.9;
      }
      mood[0] = ease(age / 5) * ease((42.6 - age) / 6);
      light = 0.35 * come * (1 - away) + 0.4 * glow[1];
      middle = body[0];
    } else if (kind) {
      // Far away they fly off through the open air at the side, she and the small one behind her.
      const go = age / 19;
      const size = Math.min(0.12, 0.17 * aspect);
      for (const [it, much, late] of [
        [mother, 1, 0],
        [calf, 0.45, 1.1],
      ] as const) {
        const speed = it === mother ? 1.3 : 2.4;
        it.hold({
          ahead: [way * 0.95, 0.1, -0.2],
          roll: 0.6,
          lift: 0.08 + (still ? 0.1 : 0.24 * beat(age - late, speed)),
          hand: still ? 0 : 0.15 * beat(age - late - 0.4, speed),
        });
        trail(it, age, 0.7);
        it.body[2] = size * much;
        it.body[0] = way * (mix(0.06, 0.4, go) * aspect - 1.25 * size * late);
        it.body[1] = Math.min(high + 0.05 * go, roof - 0.9 * size) - 0.35 * size * late;
        it.body[3] = ease((age - 0.5) / 3) * ease((18.6 - age) / 3);
        it.glow[2] = 1;
      }
      light = 0.12 * body[3];
      middle = body[0];
    }
    if (near !== layer) calf.picture.setDepth((layer = near));
    mother.sun[3] = calf.sun[3] = show;
    aura.x = clamp(0.5 + middle / aspect, 0, 1);
    aura.hush = visitor.hush;
    aura.power = Math.min(1, 0.85 * light) * show;
    for (const it of [mother, calf]) {
      const seen = show > 0.002 && (it === mother || it.body[3] > 0);
      it.picture.setVisible(seen || cold);
      if (!seen && !cold) continue;
      // The first covers the whole picture, because it also darkens it. The second is only as large as it has to be.
      const wide = 3.6 * it.body[2];
      it.quad.splice(0, 4, ...(it === mother ? [0, 0, aspect, 1] : [it.body[0], it.body[1], wide, wide]));
      it.picture
        .setUniform('uFrame', frame)
        .setUniform('uMood', it.mood)
        .setUniform('uBody', it.body)
        .setUniform('uAhead', it.ahead)
        .setUniform('uSide', it.side)
        .setUniform('uUp', it.up)
        .setUniform('uTail', it.tail)
        .setUniform('uGlow', it.glow)
        .setUniform('uSun', it.sun)
        .setUniform('uMist', mist)
        .setUniform('uQuad', it.quad);
    }
  }
  function draw(left: number, base: number, z: number, { aura }: Light) {
    const { width: w, height: h } = scene.scale;
    height = 0.5 - (base - rover.y * z) / h;
    if (!cold)
      for (const { picture, quad } of [mother, calf])
        picture.setPosition(w / 2 + quad[0] * h, h / 2 - quad[1] * h).setScale(quad[2] * h, quad[3] * h);
    cold = false;
    warmth
      .setVisible(aura.power > 0.01)
      .setPosition((rover.x - left) * z, base - (rover.y + 34) * z)
      .setDisplaySize(470 * z, 220 * z)
      .setAlpha(0.45 * aura.power);
  }
  return { shine, draw };
}
