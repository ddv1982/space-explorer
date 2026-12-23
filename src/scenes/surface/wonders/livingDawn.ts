import Phaser from 'phaser';
import { burns, dawnOwl, lands, leaves, looks } from '@/config/wonders/dawnOwl';
import { PARTICLE, PARTICLE_ATLAS } from '@/systems/effects/particleTextureFactory';
import type { Rover } from '@/systems/exploration/rover';
import type { Visitor } from '@/systems/exploration/visitor';
import { ease } from '@/systems/flight/passage';
import type { Light } from '../light';

/** Where the sun stands in each painting. */
const suns = [
  [0.5, 0.4],
  [0.505, 0.27],
  [0.496, 0.33],
];
// The second of each appearance that Still shows.
const pictures = { ripple: 4.4, gaze: 18, descent: 28, greeting: 9 };
const mix = (a: number, b: number, u: number) => a + (b - a) * u;
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
/** From 0 to 1 and back, round `at`. */
const wink = (age: number, at: number, long = 0.22) => Math.max(0, 1 - Math.abs(age - at) / long) ** 0.7;
/** How high it is when it sits, measured in its own size, and half as wide as its body. */
const tall = 2.92,
  half = 0.98;

export function livingDawn(scene: Phaser.Scene, rover: Rover, visitor: Visitor) {
  const four = () => [0, 0, 0, 0];
  const frame = [1, 720, 0, 0],
    mood = four(),
    body = [0, 0, 0.1, 0],
    head = four(),
    eye = four(),
    wing = four(),
    lamp = four(),
    hill = four(),
    sun = four();
  // Built while the ship is still landing, so its program is ready long before it is needed.
  const beast = scene.add
    .shader({ name: 'DawnOwl', fragmentSource: dawnOwl, initialUniforms: { uAir: 0 } }, -2, -2, 1, 1, ['surface-air'])
    // In front of the sky, behind the hills beside the road.
    .setDepth(-1.5);
  const warmth = scene.add
    .image(0, 0, PARTICLE_ATLAS, PARTICLE.glow)
    .setBlendMode(Phaser.BlendModes.ADD)
    .setTint(0xffc873)
    .setDepth(6.9)
    .setVisible(false);
  let cold = true,
    place = 0,
    way = 1,
    // Where in the painting it sits, as a part of its width, and the same on the screen. It is as large as a hill, and it
    // stays where it sits when you drive on.
    spotX = 0.5,
    across = 0,
    // Where the ground beside the road begins, how far that is behind the land itself, and whether to look anew.
    ground = -0.2,
    behind = 0,
    anew = true,
    before = 0,
    roof = 0.4,
    // Where it sits when it greets you from far away, and how high it is above the ground.
    far = 0,
    share = 0,
    lifted = 0,
    // The size it has when it sits.
    seated = 0,
    // Which way its face turns to see you: -1 to 1. And the side over which its head comes round.
    face = 1,
    round = 1,
    fresh: typeof visitor.kind;

  /** Turns its face to you, slowly when you change sides. */
  function look(x: number, starts: boolean, still: boolean, past: number) {
    const side = x > place ? -1 : 1;
    if (starts) face = side;
    else if (!still) face = mix(side, face, Math.exp(-2.5 * past));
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
    // Two rows of buttons where hud.css stacks them, else one. When that changes, it glides to its new place.
    const under = 0.5 - (w <= 840 && h >= 480 ? 136 : 80) / h;
    roof = comes || still ? under : mix(under, roof, Math.exp(-5 * past));
    const room = Math.max(0.12, roof - ground);
    const large = Math.max(0.03, Math.min(room / tall, (0.49 * aspect) / half)),
      small = 0.55 * large;
    const most = (size: number) => Math.max(0, 0.5 - (half * size + 0.01) / aspect);
    if (comes) {
      behind = 0;
      const x = clamp(place / aspect + (kind === 'descent' ? 0.24 : 0.3) * way, -most(large), most(large));
      spotX = view[2] + (x + 0.5) * view[0];
    } else if (begins && (kind === 'gaze' || kind === 'descent')) {
      // Another window shows another part of the painting. It stays where it was on the screen. If you had left it
      // behind, it stays in its own valley, unless that is now on the other side of you. Then it takes a
      // place on its own side.
      const there = (spotX - view[2]) / view[0] - 0.5;
      if (Math.abs(across) > 0.5 && there * across < 0) across = 0.3 * Math.sign(across);
      if (Math.abs(across) <= 0.5) spotX = view[2] + (across + 0.5) * view[0];
    }
    across = (spotX - view[2]) / view[0] - 0.5;
    fresh = kind;
    anew ||= begins;
    frame[0] = aspect;
    frame[1] = h;
    frame[2] = time;
    frame[3] = day;
    if (!still || begins) {
      let sum = 0;
      sun[0] = sun[1] = 0;
      suns.forEach(([x, y], region) => {
        const much = weight(region, x) + 1e-3;
        sun[0] += much * ((x - view[2]) / view[0] - 0.5) * aspect;
        sun[1] += much * (0.5 - (y - (1 - view[1] - view[3])) / view[1]);
        sum += much;
      });
      sun[0] = clamp(sun[0] / sum, -0.5 * aspect, 0.5 * aspect);
      sun[1] /= sum;
    }
    for (const numbers of [mood, head, eye, wing, lamp, hill]) numbers.fill(0);
    body[3] = 0;
    eye[2] = 0.5;
    lamp[3] = 1;
    wing[2] = 1;
    const breath = still ? 0 : 0.012 * Math.sin(age * 0.9);
    let light = 0,
      middle = 0;
    if (kind === 'ripple') {
      // Something wide goes by before the sun. You hear nothing at all.
      const go = age / 11;
      middle = mood[1] = way * mix(-0.75, 0.75, go) * Math.max(1, aspect);
      mood[2] = 0.12 + 0.16 * Math.sin(Math.PI * go);
      mood[3] = ease(age / 2.5) * ease((10.8 - age) / 2.5);
    } else if (kind === 'gaze') {
      // One of the hills was not there before. Its top turns round, and there are two lamps burning in it.
      const wake = ease((age - 8) / 3.4) * ease((27.4 - age) / 3.4);
      body[0] = clamp(across, -most(small), most(small)) * aspect;
      body[2] = small;
      body[3] = ease((age - 0.5) / 5) * ease((31.5 - age) / 4);
      wing[3] = 1;
      look(body[0], comes || (still && begins), still, past);
      if (comes) round = face;
      head[0] = mix(round * Math.PI, 0.3 * face, wake);
      head[1] = -0.12 * wake;
      head[2] = face * 0.38 * ease((age - 17) / 1.4) * ease((22 - age) / 1.4);
      // While it is a hill, its head lies low between its shoulders.
      head[3] = breath + mix(-0.42, 0.05, wake);
      const open =
        ease((age - 11.2) / 0.7) * ease((24.4 - age) / 0.8) * (1 - wink(age, 15)) * (1 - wink(age, 20.2, 0.5));
      eye[0] = eye[1] = open;
      eye[2] = 0.62;
      eye[3] = 0.25 * (1 - day) + 0.1;
      lamp[2] = mix(0.8, 0.25, wake);
      // The hill thins out before the head turns, and closes over it again.
      hill[0] = 1 - ease((age - 7) / 3.6) * ease((28.6 - age) / 3.6);
      lamp[3] = ease((age - 12.4) / 1.2) * ease((24.5 - age) / 1.4);
      light = 0.22 * open;
      middle = body[0];
    } else if (kind === 'descent') {
      // It comes out of the sun without a sound, and lands beside you.
      const come = ease((age - 0.8) / (lands - 0.8)),
        near = come * come,
        up = ease((age - leaves - 1.6) / 5);
      const flies = Math.max(1 - ease((age - lands - 0.3) / 2.2), ease((age - leaves) / 1.6));
      const pace = 3.1;
      const beat = still ? 0 : Math.sin(age * pace) * Math.min(1, flies);
      const sits = clamp(across, -most(large), most(large)) * aspect;
      body[0] = mix(sun[0], sits, ease((age - 1) / (lands - 1.6))) + up * way * 0.1;
      const above = 0.42 * Math.sin(Math.PI * Math.min(1, near)) * large;
      body[1] =
        mix(mix(clamp(sun[1], -0.05, roof - 0.15) - 0.13 * large * 1.4 - ground, 0, near) + above, 0.75, up * up) +
        0.02 * beat * large * flies;
      body[2] = large * mix(mix(0.1, 1, near), 1.35, up);
      body[3] = ease((age - 1) / 2) * (1 - ease((up - 0.55) / 0.4));
      wing[0] = flies;
      wing[1] = beat * mix(0.35, 0.75, Math.max(up, bellAt(age, lands - 1, 1.8)));
      wing[2] = 1 - Math.max(1 - ease((age - lands + 1) / 1.5), ease((age - leaves - 1) / 1.5));
      // It knows on which side it will sit.
      look(sits, comes || (still && begins), still, past);
      const attends = ease((age - looks + 1.2) / 1) * ease((leaves - age) / 1);
      // It looks at you, puts its head on one side, and then on the other.
      head[0] = face * mix(-0.75 * ease((age - lands - 1.5) / 0.7), 0.36, attends);
      head[1] = mix(0, 0.16, attends);
      head[2] =
        face *
        (0.42 * ease((age - looks - 1) / 0.6) * ease((looks + 2.6 - age) / 0.6) - 0.3 * bellAt(age, burns + 13.4, 1.6));
      head[3] = breath + 0.06 * attends - 0.12 * bellAt(age, leaves + 0.6, 1);
      const open =
        (1 - wink(age, looks - 1.2)) * (1 - wink(age, burns - 0.4, 0.5)) * (1 - 0.94 * bellAt(age, burns + 12, 1.6));
      eye[0] = open;
      eye[1] = open * (1 - wink(age, looks + 3.2, 0.4));
      eye[2] = mix(0.44, 0.68, attends);
      eye[3] = 0.2 * (1 - day) + 0.12 * attends;
      // One lamp for every world that you know.
      lamp[0] = 14 * clamp((age - burns) / 10.5, 0, 1);
      lamp[1] = (still ? 1 : 0.9 + 0.1 * Math.sin(age * 1.7)) * ease((leaves + 3 - age) / 3);
      lamp[2] = 0.85 * (1 - ease((age - 3) / (lands - 3)));
      mood[0] = ease(age / 5) * ease((41.6 - age) / 5);
      light = (0.2 * come + (0.5 * lamp[0] * lamp[1]) / 14) * (1 - up);
      middle = body[0];
    } else if (kind) {
      // Far away two lamps burn on a hill. They go out one after the other, as when somebody winks.
      const size = Math.min(0.07, 0.1 * aspect);
      if (comes) share = clamp(place / aspect + 0.3 * way, -0.42, 0.42);
      far = share * aspect;
      body[0] = far;
      body[2] = size;
      body[3] = ease((age - 0.5) / 3) * ease((18.6 - age) / 3);
      look(far, comes || (still && begins), still, past);
      if (comes) round = face;
      head[0] = mix(round * 2.6, 0.25 * face, ease((age - 4) / 1.6) * ease((16.4 - age) / 1.4));
      eye[0] = ease((age - 5) / 0.6) * (1 - wink(age, 10.5, 0.4));
      eye[1] = ease((age - 5) / 0.6) * (1 - wink(age, 11.4, 0.4));
      eye[2] = 0.4;
      eye[3] = 0.5;
      wing[3] = 0;
      lamp[2] = 0.5;
      light = 0.1 * body[3];
      middle = body[0];
    }
    sun[3] = show;
    beast.setVisible(show > 0.002 || cold);
    aura.x = clamp(0.5 + middle / aspect, 0, 1);
    aura.hush = visitor.hush;
    aura.power = Math.min(1, 0.85 * light) * show;
    lifted = body[1] * (kind === 'descent' ? 1 : 0);
    seated = kind === 'descent' ? large : body[2];
    if (show <= 0.002 && !cold) return;
    beast
      .setUniform('uFrame', frame)
      .setUniform('uMood', mood)
      .setUniform('uHead', head)
      .setUniform('uEye', eye)
      .setUniform('uWing', wing)
      .setUniform('uLamp', lamp)
      .setUniform('uHill', hill)
      .setUniform('uSun', sun);
  }
  function draw(left: number, base: number, z: number, light: Light) {
    const { aura } = light;
    const { width: w, height: h } = scene.scale;
    if (!cold) beast.setPosition(w / 2, h / 2).setScale(w, h);
    cold = false;
    // It sits behind the hills beside the road, and mist lies round its feet. So it only follows the land slowly.
    const past = Math.max(0, visitor.age - before);
    before = visitor.age;
    if (anew || past) {
      const x = left + (w / 2 + clamp(visitor.kind === 'greeting' ? share : across, -0.5, 0.5) * w) / z;
      const edge = 0.5 - (base - rover.surface(x) * z) / h - 0.03;
      // Another window keeps it as far behind as it was.
      ground = anew ? edge + behind : mix(edge, ground, Math.exp(-0.8 * past));
      behind = ground - edge;
      // How large it can be depends on the land, and that is only known here.
      if (anew) {
        anew = false;
        shine(left, z, light);
      }
    }
    // It lands on the ground and leaves it. Where the land is high it sits lower behind it, below the buttons.
    body[1] = Math.min(ground, roof - tall * seated) + lifted;
    beast.setUniform('uBody', body);
    warmth
      .setVisible(aura.power > 0.01)
      .setPosition((rover.x - left) * z, base - (rover.y + 34) * z)
      .setDisplaySize(470 * z, 220 * z)
      .setAlpha(0.45 * aura.power);
  }
  return { shine, draw };
}
/** A gentle hill round `at`, as wide as `long` on each side. */
function bellAt(age: number, at: number, long: number) {
  return ease(1 - Math.abs(age - at) / long);
}
