import Phaser from 'phaser';
import { leaves, looks, mirrorNautilus, rises, shares, waves } from '@/config/wonders/mirrorNautilus';
import { PARTICLE, PARTICLE_ATLAS } from '@/systems/effects/particleTextureFactory';
import type { Rover } from '@/systems/exploration/rover';
import type { Visitor } from '@/systems/exploration/visitor';
import { ease } from '@/systems/flight/passage';
import type { Light } from '../light';

/** The larger sun of each painting: from the left and from the top. */
const suns = [
  [0.565, 0.4],
  [0.63, 0.48],
  [0.412, 0.235],
];
/** How far down each painting its own sea begins. */
const horizons = [0.478, 0.5, 0.52];
// The second of each appearance that Still shows.
const pictures = { ripple: 4, gaze: 19, descent: 27, greeting: 9 };
/** How high the middle of its shell floats, and where nothing of it is above the water. */
const afloat = 0.68,
  sunk = -1.12;
const mix = (a: number, b: number, u: number) => a + (b - a) * u;
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));

export function livingMirror(scene: Phaser.Scene, rover: Rover, visitor: Visitor) {
  const frame = [1, 720, 0, 0],
    mood = [0, 0, 0, 0],
    body = [0, 0, 1, 0],
    twin = [0, 0, 0, 0],
    glow = [0, 0, 0, 1],
    arms = [0, 0, 0, 0],
    sun = [0, 0];
  // Built while the ship is still landing, so its program is ready long before it is needed.
  const beast = scene.add
    .shader({ name: 'MirrorNautilus', fragmentSource: mirrorNautilus, initialUniforms: { uAir: 0 } }, -2, -2, 1, 1, [
      'surface-air',
    ])
    // On the water and behind the ship.
    .setDepth(2.4);
  const warmth = scene.add
    .image(0, 0, PARTICLE_ATLAS, PARTICLE.glow)
    .setBlendMode(Phaser.BlendModes.ADD)
    .setTint(0xffb4a8)
    .setDepth(6.9)
    .setVisible(false);
  let cold = true,
    place = 0,
    // Where it comes beside you, as a part of the width. It does not follow your turns after that.
    berth = 0,
    way = 1,
    // Where in the painting it floats, as a part of its width, and the same on the screen.
    spotX = 0.5,
    across = 0,
    // Which way it lies there: with its face to you.
    facing = 1,
    fresh: typeof visitor.kind,
    // Where the buttons end.
    roof = 0.5,
    // Where the water beside you begins, how far from there it floats, and whether that starts anew.
    sea = -0.11,
    drop = 0,
    anew = true,
    // Where the sea of the painting begins.
    far = 0,
    before = 0;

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
      begins = comes || frame[0] !== aspect || frame[1] !== h;
    // In Still it stays where it came, however you steer.
    if (!still || begins) place = (((rover.x - left) * z) / w - 0.5) * aspect;
    if (comes) way = rover.direction;
    if (comes || (still && begins) || age < (kind === 'ripple' ? 0.3 : 1.5)) berth = place / aspect;
    // Two rows of buttons where hud.css stacks them, else one. When that changes, it slowly takes the room there is.
    const under = 0.5 - (w <= 840 && h >= 480 ? 136 : 80) / h,
      past = Math.max(0, time - frame[2]);
    roof = comes || still ? under : mix(under, roof, Math.exp(-5 * past));
    const small = Math.max(0.04, Math.min(0.13, 0.23 * aspect, (roof - sea - 0.02) / 1.7));
    if (comes) {
      // Open water ahead of you.
      const most = Math.max(0.05, 0.5 - (1.72 * small) / aspect);
      const x = clamp(place / aspect + 0.3 * rover.direction, -most, most);
      facing = x > place / aspect ? -1 : 1;
      spotX = view[2] + (x + 0.5) * view[0];
    } else if (begins && kind === 'gaze') {
      // Another window shows another part of the painting. It stays where it was on the screen. If you had left it
      // behind, it stays on its own piece of water, unless that is now on the other side of you. Then it
      // takes a place on its own side.
      const there = (spotX - view[2]) / view[0] - 0.5;
      if (Math.abs(across) > 0.5 && there * across < 0) across = 0.3 * Math.sign(across);
      if (Math.abs(across) <= 0.5) spotX = view[2] + (across + 0.5) * view[0];
    }
    fresh = kind;
    anew ||= begins;
    drop = 0;
    frame[0] = aspect;
    frame[1] = h;
    frame[2] = time;
    frame[3] = day;
    if (!still || begins) {
      let sum = 0;
      sun[0] = sun[1] = far = 0;
      suns.forEach(([x, y], region) => {
        const much = weight(region, x) + 1e-3;
        sun[0] += much * ((x - view[2]) / view[0] - 0.5) * aspect;
        sun[1] += much * (0.5 - (y - (1 - view[1] - view[3])) / view[1]);
        far += much * (0.5 - (horizons[region] - (1 - view[1] - view[3])) / view[1]);
        sum += much;
      });
      far /= sum;
      sun[0] = clamp(sun[0] / sum, -0.8 * aspect, 0.8 * aspect);
      sun[1] /= sum;
    }
    mood.fill(0);
    twin.fill(0);
    glow.fill(0);
    arms.fill(0);
    let light = 0,
      middle = 0;
    if (kind === 'ripple') {
      // Rings, and nobody who made them.
      middle = body[0] = mood[1] = (berth + 0.16 * way) * aspect;
      drop = -0.035;
      mood[2] = 0.13 * age;
      mood[3] = ease((age - 0.3) / 1) * ease((10.4 - age) / 4);
      light = 0.14 * mood[3];
    } else if (kind === 'gaze') {
      // A reflection without anything above it. It sees you first. Then the one it belongs to is there as well.
      way = facing;
      const mirror = ease((age - 1) / 4) * ease((29.6 - age) / 3),
        real = ease((age - 12) / 4) * ease((25.5 - age) / 3.5);
      const most = Math.max(0, 0.5 * aspect - 1.72 * small);
      across = (spotX - view[2]) / view[0] - 0.5;
      body[0] = clamp(across * aspect, -most, most);
      body[2] = small;
      body[3] = twin[0] = afloat;
      twin[1] = real;
      twin[2] = mirror;
      twin[3] = 0.16;
      glow[2] = ease((age - 7) / 1.5) * ease((27 - age) / 1.5);
      arms[0] = 0.8 * ease((age - 17.5) / 1.5) * ease((22 - age) / 2);
      arms[1] = 0.8 * ease((age - 9) / 1.5) * ease((22 - age) / 2);
      arms[2] = 0.7 * real;
      mood[1] = body[0];
      mood[2] = 0.09 * Math.max(0, age - 11.5);
      mood[3] = 0.9 * ease((age - 11.5) / 1) * ease((20 - age) / 5);
      light = 0.2 * real;
      middle = body[0];
    } else if (kind === 'descent') {
      const size = Math.max(0.04, Math.min(0.26, (aspect - 0.04) / 2.55, (roof - sea) / 1.72));
      const come = ease((age - 1.5) / (rises - 1)),
        up = ease((age - rises) / 4.5),
        down = ease((age - leaves) / 4.5),
        eye = ease((age - looks) / 1.5) * ease((leaves + 1 - age) / 1.5),
        fill = ease((age - shares) / 8) * (1 - ease((age - leaves) / 3));
      const breath = still ? 0 : 0.025 * Math.sin(age * 0.8);
      const beside = berth * aspect + way * 0.24 * Math.min(1, aspect);
      const target = way * clamp(way * beside, 0.8 * size - 0.5 * aspect, 0.5 * aspect - 1.72 * size);
      // First only its reflection passes under you.
      body[0] = mix(-way * (0.5 * aspect + 1.7 * size), target, come);
      drop = -0.022;
      body[2] = size;
      body[3] = mix(sunk, afloat, up) + (sunk - afloat) * down + breath * up;
      twin[0] = afloat + breath;
      twin[1] = up > 0 && down < 1 ? 1 : 0;
      // It stays a little longer than the one it belongs to.
      twin[2] = ease((age - 1.5) / 3) * ease((40.5 - age) / 3);
      glow[0] = fill;
      glow[1] = Math.min(1, 6 * fill);
      glow[2] = Math.max(eye, 0.75 * ease((age - 4) / 2) * (1 - down));
      const wave = (at: number) => ease((age - at) / 1.4) * ease((at + 4.6 - age) / 2);
      arms[0] = wave(waves + 2) + 0.35 * fill;
      // The reflection waves before it does, and once more when it is alone again.
      arms[1] = Math.max(wave(waves), wave(leaves + 4.2)) + 0.35 * fill;
      arms[2] = up * (1 - down);
      mood[0] = ease(age / 5) * ease((40.5 - age) / 6);
      mood[1] = body[0] + 0.1 * way * size;
      const since = age < leaves ? age - rises : age - leaves - 1.5;
      mood[2] = 0.12 * Math.max(0, since);
      mood[3] = 1.2 * ease(since / 0.6) * ease((8.5 - since) / 4);
      light = 0.25 * up * (1 - down) + 0.6 * fill;
      middle = body[0];
    } else if (kind) {
      // Far away it drifts along the horizon, and its reflection runs a little ahead.
      body[2] = Math.min(0.05, 0.1 * aspect);
      body[0] = way * mix(-0.25, 0.3, age / 19) * aspect;
      // On the sea of the painting, or where the water beside you begins when that hides it.
      drop = Math.max(0, 0.6 * (far - sea));
      body[3] = twin[0] = afloat;
      twin[1] = ease((age - 2) / 3) * ease((16 - age) / 3);
      twin[2] = ease(age / 3) * ease((18.6 - age) / 3);
      twin[3] = 0.34;
      glow[0] = 0.8;
      glow[1] = 0.7 * twin[1];
      glow[2] = 1;
      arms[2] = 0.4 * twin[1];
      light = 0.12 * twin[1];
      middle = body[0];
    }
    glow[3] = way;
    arms[3] = show;
    beast.setVisible(show > 0.002 || cold);
    aura.x = clamp(0.5 + middle / aspect, 0, 1);
    aura.hush = visitor.hush;
    aura.power = Math.min(1, 0.85 * light) * show;
    if (show <= 0.002 && !cold) return;
    beast
      .setUniform('uFrame', frame)
      .setUniform('uMood', mood)
      .setUniform('uTwin', twin)
      .setUniform('uGlow', glow)
      .setUniform('uArms', arms)
      .setUniform('uSun', sun);
  }
  function draw(left: number, base: number, z: number, light: Light) {
    const { aura } = light;
    const { width: w, height: h } = scene.scale;
    if (!cold) beast.setPosition(w / 2, h / 2).setScale(w, h);
    cold = false;
    // It lies on the water, but does not go up and down with every wave. You can also drive on in Still, so this
    // runs on the clock of the visit.
    const past = Math.max(0, visitor.age - before);
    before = visitor.age;
    if (anew || past) {
      const edge = 0.5 - (base - rover.surface(left + (w / 2 + body[0] * h) / z) * z) / h;
      sea = anew ? edge : mix(edge, sea, Math.exp(-1.6 * past));
      // How large it can be depends on the water, and that is only known here.
      if (anew) {
        anew = false;
        shine(left, z, light);
      }
    }
    body[1] = sea + drop;
    beast.setUniform('uBody', body);
    warmth
      .setVisible(aura.power > 0.01)
      .setPosition((rover.x - left) * z, base - (rover.y + 34) * z)
      .setDisplaySize(470 * z, 220 * z)
      .setAlpha(0.45 * aura.power);
  }
  return { shine, draw };
}
