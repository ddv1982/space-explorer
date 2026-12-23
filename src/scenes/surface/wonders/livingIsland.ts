import Phaser from 'phaser';
import { arrives, islandTurtle, leaves, looks, shares } from '@/config/wonders/islandTurtle';
import { PARTICLE, PARTICLE_ATLAS } from '@/systems/effects/particleTextureFactory';
import type { Rover } from '@/systems/exploration/rover';
import { terrain } from '@/systems/exploration/terrain';
import type { Visitor } from '@/systems/exploration/visitor';
import { ease } from '@/systems/flight/passage';
import type { Light } from '../light';

/** Where the light in the sky stands in each painting. */
const lamps = [
  [0.507, 0.2],
  [0.565, 0.21],
  [0.512, 0.14],
];
// The second of each appearance that Still shows.
const pictures = { ripple: 4, gaze: 18, descent: 25, greeting: 9 };
const mix = (a: number, b: number, u: number) => a + (b - a) * u;
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
const bump = (u: number) => Math.sin(Math.PI * clamp(u, 0, 1)) ** 2;

/** How it holds itself. Angles in radians. */
interface Pose {
  /** Turned to you, nose up, and tipped so that you see its back. */
  yaw: number;
  pitch: number;
  roll: number;
  /** 0 with everything inside its shell, 1 with head and flippers out. */
  out: number;
  /** Where it is in its stroke, and how wide that is. */
  beat: number;
  reach: number;
  /** How far its head turns to you, and how high it is. */
  face: number;
  chin: number;
}

export function livingIsland(scene: Phaser.Scene, rover: Rover, visitor: Visitor) {
  const four = () => [0, 0, 0, 0];
  const frame = [1, 720, 0, 0],
    mood = four(),
    body = [0, 0, 1, 0],
    glow = four(),
    ahead = [1, 0, 0, 0],
    up = [0, 1, 0, 0],
    side = [0, 0, 1, 0],
    front = four(),
    hind = four(),
    lamp = four();
  // Built while the ship is still landing, so its program is ready long before it is needed.
  const beast = scene.add
    .shader(
      { name: 'IslandTurtle', fragmentSource: islandTurtle, initialUniforms: { uAir: 0, uDome: 1 } },
      -2,
      -2,
      1,
      1,
      ['surface-air', 'surface-sky-light']
    )
    // In front of the sky, behind the hills beside the road.
    .setDepth(-1.5);
  const warmth = scene.add
    .image(0, 0, PARTICLE_ATLAS, PARTICLE.glow)
    .setBlendMode(Phaser.BlendModes.ADD)
    .setTint(0xb48cff)
    .setDepth(6.9)
    .setVisible(false);
  // Loose stones beside the road. They forget their weight when it is near.
  const stones = Array.from({ length: 9 }, () =>
    scene.add.image(0, 0, 'surface-stone').setTint(0xa088ff).setDepth(2.8).setVisible(false)
  );
  let cold = true,
    place = 0,
    // Where it comes beside you, as a part of the width. It does not follow your turns after that.
    berth = 0,
    way = 1,
    // Where in the painting it hangs, as one island among the others.
    spotX = 0.5,
    spotY = 0.3,
    // Which way it lies there: with its face to you.
    facing = 1,
    // Where on the screen it sets out: a part of the width, and the height.
    startX = 0,
    startY = 0,
    // How high it may be, from the middle of the screen.
    roof = 0,
    // The window for which it chose its place.
    shape = '',
    // How much of it is there while it changes places.
    there = 1,
    // How large it is among the islands.
    small = 0.1,
    // The middle of the loose stones, on the road.
    heap = 0,
    // 1 while you drive over the ceiling.
    over = 0,
    age = 0,
    fresh: typeof visitor.kind;

  function hold({ yaw, pitch, roll, out, beat, reach, face, chin }: Pose) {
    const [cy, sy, cp, sp, cr, sr] = [yaw, pitch, roll].flatMap((a) => [Math.cos(a), Math.sin(a)]);
    ahead[0] = way * cy * cp;
    ahead[1] = sp;
    ahead[2] = sy * cp;
    const u = [-way * cy * sp, cp, -sy * sp],
      s = [-way * sy, 0, cy];
    for (let i = 0; i < 3; i++) {
      up[i] = u[i] * cr + s[i] * sr;
      side[i] = s[i] * cr - u[i] * sr;
    }
    ahead[3] = face;
    up[3] = chin;
    glow[3] = out;
    // A long pull down and back, and a slow way up again.
    const flap = 0.15 + reach * Math.sin(beat),
      sweep = 0.38 + 0.6 * reach * Math.sin(beat - 1.3);
    front[0] = front[2] = flap * out;
    front[1] = front[3] = mix(1.5, sweep, out);
    hind[0] = hind[2] = (-0.12 + 0.3 * reach * Math.sin(beat - 2)) * out;
    hind[1] = mix(-1.3, 0.95 + 0.4 * reach * Math.sin(beat - 0.6), out);
    hind[3] = mix(-1.3, 0.95 + 0.4 * reach * Math.sin(beat - 1.6), out);
  }
  /** Keeps all of it in the picture, however far its flippers go in this stroke. */
  function keep(aspect: number, reach: number) {
    const room = [0, 0, 0];
    const see = (f: number, u: number, o: number) => {
      const x = ahead[0] * f + up[0] * u + side[0] * o,
        y = ahead[1] * f + up[1] * u + side[1] * o;
      room[0] = Math.max(room[0], -x);
      room[1] = Math.max(room[1], x);
      room[2] = Math.max(room[2], y);
    };
    see(1.75, 0.2, 0);
    see(1.75, 0.2, 0.35);
    see(-1.35, 0, 0);
    see(-0.05, 1.12, 0);
    see(-0.5, 0.75, 0);
    for (const o of [-1, 1]) {
      see(0.75, 0.1, 0.85 * o);
      see(-0.75, 0.1, 0.7 * o);
      see(-1.3, 0, 0.85 * o);
      for (const flap of [-0.25, 0.15]) see(-1.42, flap, 0.7 * o);
      for (const flap of [0.15 - reach, 0.15 + reach])
        for (const sweep of [0.3 - 0.6 * reach, 0.4 + 0.6 * reach]) {
          const long = 1.62 * Math.cos(1.1 * flap);
          see(
            0.6 - long * Math.sin(sweep + 0.3),
            1.6 * Math.sin(1.15 * flap),
            o * (0.5 + long * Math.cos(sweep + 0.3))
          );
        }
    }
    const least = (room[0] + 0.05) * body[2] - 0.5 * aspect,
      most = 0.5 * aspect - (room[1] + 0.05) * body[2];
    body[0] = least > most ? 0.5 * (least + most) : clamp(body[0], least, most);
    body[1] = Math.min(body[1], roof - room[2] * body[2]);
  }

  function shine(left: number, z: number, sky: Light) {
    const { width: w, height: h } = scene.scale;
    const { kind, age: clock, presence } = visitor;
    const { aura, view, time, day, weight } = sky;
    const still = !time;
    age = still && kind ? pictures[kind] : clock;
    const rest = kind ? visitor.tempo[kind] - clock : 0;
    const show = kind ? presence * (still ? ease(clock / 3) * ease(rest / 3) : 1) : 0;
    const aspect = w / h;
    const comes = fresh !== kind,
      begins = comes || frame[0] !== aspect || frame[1] !== h;
    // In Still it stays where it came, however you steer.
    if (!still || begins) {
      place = (((rover.x - left) * z) / w - 0.5) * aspect;
      over = rover.turn;
    }
    if (comes) way = rover.direction;
    if (comes || (!still && age < (kind === 'ripple' ? 1 : shares))) heap = rover.x;
    // A screen that you turn is another picture. A window that changes a little is not.
    const turned = comes || Math.abs(aspect / frame[0] - 1) > 0.1,
      past = Math.max(0, time - frame[2]);
    // Two rows of buttons where hud.css stacks them, else one. Below the ceiling road there is less room. When that
    // changes, it glides to its new place.
    const buttons = 0.5 - (w <= 840 && h >= 480 ? 136 : 80) / h,
      under = mix(buttons, Math.min(buttons, 0.2), over);
    roof = turned || still ? under : mix(under, roof, Math.exp(-5 * past));
    const see = (x: number, y: number) => [
      ((x - view[2]) / view[0] - 0.5) * aspect,
      0.5 - (y - (1 - view[1] - view[3])) / view[1],
    ];
    const space = Math.min(0.12, 0.2 * aspect, 0.3 * (roof + 0.12));
    // When you drag the window, it may not fit in its place any more, or its place may be gone. Then it fades, chooses a new one unseen, and comes back.
    const lost =
      kind === 'gaze' && shape !== `${w} ${h}` && Math.abs(see(spotX, spotY)[0]) + 1.3 * small > 0.5 * aspect;
    const anew = turned || (lost && (still || !there));
    there = turned || still ? 1 : Math.max(0, Math.min(1, there + (lost && !anew ? -2 : 2) * past));
    small = anew ? space : Math.min(small, space);
    if (anew) {
      shape = `${w} ${h}`;
      // An open piece of sky ahead of you. While you drag it keeps away from the sides, or it would soon have to go again.
      const most = Math.max(0.05, 0.5 - ((turned ? 2 : 4) * small) / aspect);
      const x = clamp(place / aspect + 0.34 * rover.direction, -most, most);
      facing = x > place / aspect ? -1 : 1;
      spotX = view[2] + (x + 0.5) * view[0];
      spotY = 1 - view[1] - view[3] + (0.5 - (roof - 1.35 * small)) * view[1];
    }
    fresh = kind;
    frame[0] = aspect;
    frame[1] = h;
    frame[2] = time;
    frame[3] = day;
    if (!still || begins) {
      let sum = 0;
      lamp[0] = lamp[1] = 0;
      lamps.forEach(([x, y], region) => {
        const much = weight(region, x) + 1e-3,
          at = see(x, y);
        lamp[0] += much * at[0];
        lamp[1] += much * at[1];
        sum += much;
      });
      lamp[0] = clamp(lamp[0] / sum, -0.8 * aspect, 0.8 * aspect);
      lamp[1] /= sum;
    }
    if (turned || (still && begins) || age < 2) {
      berth = place / aspect;
      startX = lamp[0] / aspect;
      startY = lamp[1];
    }
    mood.fill(0);
    glow.fill(0);
    body[3] = 0;
    let light = 0,
      middle = 0;
    if (kind === 'ripple') {
      mood[1] = mix(-0.1, 1.3 + 0.5 * aspect, age / 10);
      mood[2] = ease((age - 0.3) / 1.6) * ease((10 - age) / 3);
      middle = lamp[0];
      light = 0.16 * mood[2];
    } else if (kind === 'gaze') {
      // One island among the others. Then it puts out its flippers, and its head.
      way = facing;
      const out = ease((age - 8) / 5) * ease((28 - age) / 4),
        turn = ease((age - 12) / 4) * ease((27 - age) / 4);
      hold({
        yaw: mix(0.2, 0.75, turn),
        pitch: 0.05 * turn,
        roll: 0.26,
        out,
        beat: still ? 0.6 : age * 0.9,
        reach: 0.22,
        face: 0.45 * turn,
        chin: 0.12 * turn,
      });
      // The far one lies back along its shell, or its end would stick out beside the head.
      front[3] += 0.65 * out;
      [body[0], body[1]] = see(spotX, spotY);
      body[1] = Math.min(body[1], roof - 1.3 * small);
      body[2] = small;
      body[3] = ease((age - 1) / 5) * ease((31.6 - age) / 4) * ease(there);
      glow[0] = 0.12 + 0.6 * turn;
      glow[1] = ease((age - 14) / 2) * ease((26 - age) / 2);
      glow[2] = 0.2;
      light = 0.25 * turn;
      middle = body[0];
    } else if (kind === 'descent') {
      const come = ease((age - 2.5) / (arrives - 2.5)),
        away = ease((age - leaves) / 10);
      const size = Math.min(0.25, (aspect - 0.03) / 3.15, (roof + 0.1) / 1.6);
      const eye = ease((age - looks) / 2.5) * ease((leaves + 1 - age) / 2.5);
      const give = ease((age - shares) / 4) * ease((leaves + 2 - age) / 4);
      const reach = still ? 0.2 : mix(0.5, 0.26, come * (1 - away));
      hold({
        yaw: mix(mix(1.05, 0.5, come), -0.6, away),
        pitch: mix(mix(-0.22, 0.03, come), 0.4, away),
        roll: mix(0.3, 0.36, come),
        out: 1,
        beat: still ? 0.5 : age * 1.15,
        reach,
        face: 0.6 * eye,
        chin: 0.1 - 0.22 * eye,
      });
      const beside = berth * aspect + way * 0.3 * Math.min(1, aspect);
      const arc = Math.sin(Math.PI * come);
      body[2] = mix(mix(0.04, size, come ** 1.5), 0.04, away);
      body[0] = mix(mix(startX * aspect, beside, come), lamp[0], away) - way * 0.12 * arc * Math.min(1, aspect);
      body[1] =
        mix(mix(startY, mix(0.15, -0.03, over), come), lamp[1], away) +
        (still ? 0 : 0.008 * Math.sin(age * 1.15 - 1.8));
      keep(aspect, reach);
      body[3] = ease((age - 2) / 2.5) * ease((leaves + 10 - age) / 2.5);
      glow[0] = 0.2 + 0.8 * give;
      glow[1] = 0.55 * come * (1 - away) + 0.45 * eye;
      glow[2] = 0.45 * (1 - come) + 0.5 * away;
      mood[0] = ease(age / 5) * ease((41.6 - age) / 6);
      mood[3] = 0.55 * come * (1 - away) * (1 - over);
      light = 0.4 * come * (1 - away) + 0.6 * give;
      middle = body[0];
    } else if (kind) {
      // Far away it swims from island to island.
      const reach = still ? 0.2 : 0.42;
      hold({
        yaw: 0.35,
        pitch: 0.08,
        roll: 0.3,
        out: 1,
        beat: still ? 0.5 : age * 1.3,
        reach,
        face: 0,
        chin: 0.05,
      });
      body[2] = Math.min(0.075, 0.13 * aspect);
      body[0] = way * mix(-0.3, 0.3, age / 20) * aspect;
      body[1] = 0.26 + 0.03 * Math.sin(age * 0.2);
      keep(aspect, reach);
      body[3] = ease(age / 3) * ease((19.6 - age) / 3);
      glow[0] = 0.35;
      glow[1] = 0.6;
      glow[2] = 0.38;
      light = 0.12 * body[3];
      middle = body[0];
    }
    side[3] = show;
    beast.setVisible(show > 0.002 || cold);
    aura.x = clamp(0.5 + middle / aspect, 0, 1);
    aura.hush = visitor.hush;
    aura.power = Math.min(1, 0.8 * light) * show;
    if (show <= 0.002 && !cold) return;
    beast
      .setUniform('uView', view)
      .setUniform('uFrame', frame)
      .setUniform('uMood', mood)
      .setUniform('uBody', body)
      .setUniform('uGlow', glow)
      .setUniform('uAhead', ahead)
      .setUniform('uUp', up)
      .setUniform('uSide', side)
      .setUniform('uFront', front)
      .setUniform('uHind', hind)
      .setUniform('uLamp', lamp);
  }
  /** Loose stones let go of the road, one after the other, turn in the air and come down softly. */
  function drift(left: number, base: number, z: number, time: number) {
    const { height: h } = scene.scale;
    const { kind } = visitor;
    stones.forEach((stone, i) => {
      const chance = (i * 0.618) % 1;
      const high =
        kind === 'descent'
          ? ease((age - shares - 0.35 * i) / 5) * ease((leaves + 5 - 0.25 * i - age) / 5)
          : kind === 'ripple'
            ? 0.3 * bump((age - 2 - 0.3 * i) / 4.5)
            : 0;
      const seen = Math.min(1, high * 9) * side[3];
      stone.setVisible(seen > 0.01);
      if (seen <= 0.01) return;
      const x = heap + (i - 4) * 74 + 50 * chance,
        size = (18 + 32 * ((i * 0.381) % 1)) * z;
      const rise = 6 + high * (46 + 120 * chance) + (time ? 5 * high * Math.sin(time * 0.7 + i * 2) : 0);
      const y = base - (terrain(rover.world, x) + rise) * z;
      stone
        .setPosition((x - left) * z, over > 0.5 ? h - y : y)
        .setDisplaySize(size, size)
        .setRotation(i * 1.9 + high * (chance - 0.5) * 3)
        .setAlpha(seen);
    });
  }
  function draw(left: number, base: number, z: number, { aura, time }: Light) {
    const { width: w, height: h } = scene.scale;
    if (!cold) beast.setPosition(w / 2, h / 2).setScale(w, h);
    cold = false;
    drift(left, base, z, time);
    warmth
      .setVisible(aura.power > 0.01)
      .setPosition((rover.x - left) * z, base - (rover.y + 34) * z)
      .setDisplaySize(470 * z, 220 * z)
      .setAlpha(0.4 * aura.power);
  }
  return { shine, draw };
}
