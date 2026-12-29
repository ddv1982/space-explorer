import Phaser from 'phaser';
import { finds, greets, sandShip, scatters } from '@/config/wonders/sandShip';
import { PARTICLE, PARTICLE_ATLAS } from '@/systems/effects/particleTextureFactory';
import type { Rover } from '@/systems/exploration/rover';
import type { Visitor } from '@/systems/exploration/visitor';
import { ease } from '@/systems/flight/passage';
import type { Light } from '../light';

// Where something still burns in each painting: from the left, from the top, and how the wreck slopes there.
const lamps = [
  [0.67, 0.35, 0.32],
  [0.54, 0.46, 0],
  [0.52, 0.2, 0],
];
// How high the sky is open in each painting, from the middle of the picture.
const skies = [0.3, 0.27, 0.23];
// The second of each appearance that Still shows.
const pictures = { ripple: 4.2, gaze: 16, descent: 20, greeting: 8 };
const mix = (a: number, b: number, u: number) => a + (b - a) * u;
const bump = (u: number) => Math.sin(Math.PI * Math.max(0, Math.min(1, u))) ** 2;

export function livingBeacon(scene: Phaser.Scene, rover: Rover, visitor: Visitor) {
  const frame = [1, 720, 0, 0],
    mood = [0, 0, 0, 0],
    ship = [0, 0, 1, 0],
    pose = [0, 0, 0, 0],
    beam = [0, 0, 0, 1],
    lamp = [0, 0];
  // Built while the ship is still landing, so its program is ready long before it is needed.
  const ghost = scene.add
    .shader({ name: 'SandShip', fragmentSource: sandShip, initialUniforms: { uAir: 0, uDome: 1 } }, -2, -2, 1, 1, [
      'surface-air',
      'surface-sky-light',
    ])
    // In front of the sky, behind the hills beside the road.
    .setDepth(-1.5);
  const pool = scene.add
    .image(0, 0, PARTICLE_ATLAS, PARTICLE.glow)
    .setBlendMode(Phaser.BlendModes.ADD)
    .setTint(0xffd08a)
    .setDepth(6.9)
    .setVisible(false);
  let cold = true,
    level = -0.17,
    place = 0,
    // How far the beam looks at the road, and how high it looks otherwise.
    road = 0,
    high = 0,
    x = 0,
    y = 0,
    open = 0,
    shift = 0,
    poolX = 0,
    poolY = 0,
    poolZ = 1,
    renew = true,
    fresh: typeof visitor.kind;

  function shine(left: number, z: number, sky: Light) {
    const { width: w, height: h } = scene.scale;
    const { kind, age: clock, presence } = visitor;
    const { aura, view, time, weight, day } = sky;
    const still = !time;
    const age = still && kind ? pictures[kind] : clock;
    const rest = kind ? visitor.tempo[kind] - clock : 0;
    const show = kind ? presence * (still ? ease(clock / 3) * ease(rest / 3) : 1) : 0;
    const aspect = w / h;
    const narrow = 1 - Math.min(1, aspect / 1.3);
    // In Still it stays where it came, however you steer.
    const begins = fresh !== kind || frame[0] !== aspect || frame[1] !== h;
    renew = !still || begins;
    fresh = kind;
    // The lamp belongs to the painting and goes where that goes.
    let slope = 0,
      above = 0;
    x = y = 0;
    for (let i = 0; i < lamps.length; i++) {
      const share = weight(i, view[2] + view[0] * 0.5);
      x += lamps[i][0] * share;
      y += lamps[i][1] * share;
      slope += lamps[i][2] * share;
      above += skies[i] * share;
    }
    // A narrow or a very wide screen may not show that place: then somebody signals from the nearest part that it does
    // show. A lamp that is in the picture stays exactly where it is painted.
    const top = 1 - view[1] - view[3];
    const hold = (v: number, from: number, size: number, edge: number) =>
      Math.max(from + edge * size, Math.min(from + (1 - edge) * size, v));
    if (begins) shift = hold(x, view[2], view[0], 0.03) === x ? 0 : hold(x, view[2], view[0], 0.14) - x;
    // While you drive on it may reach the edge, but it does not go out of the picture.
    const seen = hold(x + shift, view[2], view[0], 0.03);
    y = hold(y - (seen - x) * slope, top, view[1], 0.04);
    x = seen;
    if (renew) {
      place = (((rover.x - left) * z) / w - 0.5) * aspect;
      open = above;
    }
    frame[0] = aspect;
    frame[1] = h;
    frame[2] = time;
    frame[3] = day;
    mood.fill(0);
    pose.fill(0);
    lamp[0] = lamp[1] = ship[3] = 0;
    beam[0] = ((x - view[2]) / view[0] - 0.5) * aspect;
    beam[1] = 0.5 - (y - top) / view[1];
    beam[2] = place;
    road = high = 0;
    let near = 0;
    if (kind === 'ripple') {
      // Somebody signals: short, short, long. Then sand rises from the dunes.
      lamp[1] = 1.2 * (bump((age - 1) / 0.9) + bump((age - 2.3) / 0.9) + bump((age - 3.6) / 2.4));
      mood[1] = 0.9 * ease((age - 2.5) / 2.5) * ease((10.8 - age) / 3);
      mood[2] = mix(beam[0], place, ease((age - 3) / 6));
    } else if (kind === 'gaze') {
      // A searchlight goes over the sky, stops, and looks at you.
      const on = ease((age - 1) / 2) * ease((26 - age) / 3);
      const turn = still ? 1 : ease((age - 9.5) / 3) * ease((22.5 - age) / 3);
      const swing = Math.PI / 2 + 0.75 * Math.cos((age - 1) * 0.42);
      lamp[1] = on * (0.8 + 0.4 * turn);
      lamp[0] = 0.9 * on;
      beam[2] = mix(beam[0] + Math.cos(swing) * 1.3, place, turn);
      road = turn;
      high = mix(beam[1] + Math.sin(swing) * 1.3, 0.04, turn);
      mood[0] = 0.3 * on;
      near = 0.35 * turn * on;
    } else if (kind) {
      pose[2] = 1;
      if (kind === 'descent') {
        const come = ease((age - 4.5) / 11),
          leave = ease((age - scatters + 2) / 12);
        const size = 0.98 * (1 - 0.3 * narrow);
        mood[0] = ease((age - 1) / 5) * ease((38.5 - age) / 6);
        ship[0] =
          // Its lamp stays in the picture, however narrow that is.
          mix(aspect / 2 + 1.5, Math.max(0.16 * Math.min(1.4, aspect), 0.5 * size - 0.36 * aspect), come) -
          0.012 * Math.min(1, aspect / 1.3) * Math.max(0, Math.min(age, 30) - 13) -
          (0.5 * aspect + 0.5) * leave ** 1.4;
        ship[1] = 0.2 + 0.05 * narrow + 0.2 * leave + (still ? 0 : 0.008 * Math.sin(age * 0.6));
        ship[2] = size;
        ship[3] = 0.9 * ease((age - 5) / 8) * ease((36.5 - age) / 9) + 0.1 * ease((age - greets) / 2) * (1 - leave);
        const salute = visitor.gesture(still);
        pose[0] = mix(0.05, -0.02, come) - 0.16 * leave + 0.12 * salute;
        pose[1] = ease((age - finds + 2) / 6.5) * 1.05;
        pose[2] = ease((age - 4.5) / 2) * ease((37.6 - age) / 3);
        pose[3] = ease((age - 9) / 5) * ease((36 - age) / 5);
        // The lamp under its bow.
        const c = Math.cos(pose[0]),
          s = Math.sin(pose[0]);
        const lx = -0.5 * size,
          ly = -0.06 * size;
        beam[0] = ship[0] + c * lx - s * ly;
        beam[1] = ship[1] + s * lx + c * ly;
        const found = ease((age - finds + 1) / 3) * ease((scatters + 1 - age) / 3);
        // It says hello the way it always did: short, short, long.
        const wink = still
          ? 0
          : Math.max(
              bump((age - greets) / 0.9),
              bump((age - greets - 1.3) / 0.9),
              bump((age - greets - 2.6) / 2) * 0.9
            );
        beam[2] = mix(place - 0.9, place + 0.15 * salute * rover.lookAhead, found);
        road = 1;
        high = 0.03;
        lamp[0] = 1.15 * found * (1 - 0.85 * wink);
        // The lamp itself is the last that goes out.
        lamp[1] = 1.1 * ease((age - finds + 1) / 3) * ease((37 - age) / 4) * (1 - 0.6 * wink);
        mood[1] = 0.8 * ease((age - 26) / 4) * ease((39 - age) / 5);
        mood[2] = ship[0] * 0.5;
        near = lamp[0] / 1.15;
      } else {
        // Far away it follows its old route.
        const size = 0.2 - 0.12 * narrow;
        ship[0] = (-0.03 - 0.02 * age) * aspect;
        ship[1] = open + 0.002 * age;
        ship[2] = size;
        ship[3] = 0.95;
        pose[1] = 1.05;
        pose[2] = 0.9 * ease(age / 4) * ease((16.6 - age) / 4);
        mood[3] = 0.42;
        beam[0] = ship[0] - 0.5 * size;
        beam[1] = ship[1] - 0.06 * size;
        lamp[1] = 0.5 * pose[2] * (bump((age - 7) / 0.9) + bump((age - 8.3) / 0.9) + bump((age - 9.6) / 2));
      }
    }
    const shown = show > 0.002;
    ghost.setVisible(shown || cold);
    aura.x = Math.max(0, Math.min(1, 0.5 + beam[0] / aspect));
    aura.hush = visitor.hush;
    aura.power = Math.min(1, 0.75 * near + 0.14 * lamp[1]) * show;
    if (!shown && !cold) return;
    ghost
      .setUniform('uView', view)
      .setUniform('uFrame', frame)
      .setUniform('uMood', mood)
      .setUniform('uShip', ship)
      .setUniform('uPose', pose)
      .setUniform('uLamp', lamp)
      .setUniform('uShow', show);
  }
  function draw(left: number, base: number, z: number, { aura }: Light) {
    const { width: w, height: h } = scene.scale;
    // The road under the rover.
    if (renew) {
      level = 0.5 - (base - rover.surface(rover.x) * z) / h;
      poolX = (rover.x - left) * z;
      poolZ = z;
      poolY = base - (rover.y + 30) * z;
    }
    beam[3] = high + road * level;
    ghost.setUniform('uBeam', beam);
    if (!cold) ghost.setPosition(w / 2, h / 2).setScale(w, h);
    cold = false;
    pool
      .setVisible(aura.power > 0.01)
      .setPosition(poolX, poolY)
      .setDisplaySize(460 * poolZ, 220 * poolZ)
      .setAlpha(0.6 * aura.power);
  }
  return { shine, draw };
}
