import Phaser from 'phaser';
import { BEAT, dives, held, lanternMedusa, turns } from '@/config/wonders/lanternMedusa';
import { visitorLight } from '../visitorLight';
import type { Rover } from '@/systems/exploration/rover';
import type { Visitor } from '@/systems/exploration/visitor';
import { ease } from '@/systems/flight/passage';
import type { Light } from '../light';

// The second of each appearance that Still shows.
const pictures = { ripple: 5, gaze: 13, descent: 21.5, greeting: 8 };
const mix = (a: number, b: number, u: number) => a + (b - a) * u;
/** Drawn together fast, opened slowly. */
const beat = (age: number) => {
  const u = (((age / BEAT) % 1) + 1) % 1;
  return u < 0.26 ? ease(u / 0.26) : 1 - ease((u - 0.26) / 0.74);
};

export function livingLantern(scene: Phaser.Scene, rover: Rover, visitor: Visitor) {
  const frame = [1, 720, 0, 0],
    mood = [0, 0, 0, 0],
    bell = [0, 0, 0, 0],
    pool = [0, 0, 1, 0],
    heart = [0, 0, 0, 0],
    seed = [0, 0, 0],
    awake = [0, 0, 1];
  // Built while the ship is still landing, so its program is ready long before it is needed.
  const medusa = scene.add
    .shader(
      { name: 'LanternMedusa', fragmentSource: lanternMedusa, initialUniforms: { uAir: 0, uDome: 1 } },
      -2,
      -2,
      1,
      1,
      ['surface-air', 'surface-sky-light']
    )
    // Over the water and behind the ship.
    .setDepth(2.4);
  const warmth = visitorLight(scene, rover, 0xffb99a, 0.4, 430, 210);
  let cold = true,
    place = 0,
    // Where she comes beside you. She does not follow your turns after that.
    berth = 0,
    // She swims the way you were flying when she came.
    way = 1,
    level = -0.17,
    depth = 0,
    renew = true,
    fresh: typeof visitor.kind;

  function shine(left: number, z: number, sky: Light) {
    const { width: w, height: h } = scene.scale;
    const { kind, age: clock, presence, trail } = visitor;
    const { aura, view, time, day } = sky;
    const still = !time;
    const age = still && kind ? pictures[kind] : clock;
    const rest = kind ? visitor.tempo[kind] - clock : 0;
    const show = kind ? presence * (still ? ease(clock / 3) * ease(rest / 3) : 1) : 0;
    const aspect = w / h;
    // In Still she stays where she came, however you steer.
    const begins = fresh !== kind || frame[0] !== aspect || frame[1] !== h;
    renew = !still || begins;
    if (renew) {
      place = (((rover.x - left) * z) / w - 0.5) * aspect;
    }
    if (begins || age < turns - 1) berth = place;
    if (fresh !== kind) way = rover.direction;
    fresh = kind;
    const narrow = 1 - Math.min(1, aspect / 1.2);
    frame[0] = aspect;
    frame[1] = h;
    frame[2] = time;
    frame[3] = day;
    mood.fill(0);
    seed[1] = seed[2] = pool[3] = heart[0] = heart[1] = heart[2] = 0;
    heart[3] = place;
    awake[0] = 0;
    if (kind === 'ripple') {
      // The coral blushes, from one end of the reef to the other.
      mood[1] = mix(-0.75, 0.75, age / 10) * aspect;
      mood[2] = (3 - 1.5 * day) * ease(age / 1.5) * ease((11 - age) / 1.5);
    } else if (kind === 'gaze') {
      // Something opens and closes under your ship.
      const pull = beat(age);
      pool[0] = place + (still ? 0 : ((trail * z) / h) * 0.7);
      pool[2] = (0.44 - 0.09 * pull) * (1 - 0.35 * narrow) * (0.75 + 0.25 * ease(age / 9));
      pool[3] = (0.85 + 0.2 * pull) * ease((age - 1) / 4) * ease((27 - age) / 5);
      mood[0] = 0.35 * ease(age / 5) * ease((28 - age) / 5);
    } else if (kind) {
      const near = kind === 'descent';
      const pull = still ? 0.25 : beat(near ? age - turns : age);
      // She swims on her side: with every beat a little faster, then she glides.
      let lean = 1.36;
      bell[3] = pull;
      if (near) {
        mood[0] = ease(age / 5) * ease((37 - age) / 6);
        const come = ease((age - turns + 1) / 9),
          away = ease((age - dives) / 9);
        // Every beat is a push, and between two beats she still glides on.
        const free = aspect - 0.06;
        const pace = Math.min(1, free / 0.34);
        const push = pace * (0.012 * (age - held) + (still ? 0 : 0.014 * (beat(age - turns - 0.5) - 0.5)));
        const whole = Math.min(0.145 - 0.055 * narrow, 0.36 * free);
        const size = whole * (1 - 0.35 * away);
        // All of her stays in the picture until she dives, also where the waves bend her outline by 0.03.
        const room = 0.5 * free;
        const beside = Math.max(
          0.5 * whole + 0.031 * pace - room,
          Math.min(
            berth * way + 0.16 * Math.min(1, aspect),
            room - 1.15 * whole - (0.012 * (dives - held) + 0.007) * pace
          )
        );
        bell[0] = way * (mix(-0.5 * aspect - 0.3, beside, come) + push + (0.5 * aspect + 1.1) * away ** 1.5);
        depth = -0.135 - 0.03 * (1 - come) - 0.09 * away + (still ? 0 : 0.008 * Math.sin(age * 0.7));
        const trust = visitor.gesture(still);
        depth += Math.min(0, trust) * 0.065;
        lean -= 0.24 * trust;
        bell[2] = size;
        lean += 0.12 * (1 - come) + 0.16 * away;
        awake[0] = 1.15 * ease((age - turns + 0.5) / 3) * ease((36.6 - age) / 6);
        heart[0] = Math.max(0, Math.min(1, (age - 17.5) / 9));
        heart[1] = 0.45 + 0.55 * ease((age - 13) / 3);
        heart[1] += 0.36 * visitor.warmth;
        // The young turn in the beam beyond the bow instead of directly under the keel.
        heart[3] += trust * visitor.beam * (0.11 - 0.06 * day) * Math.min(1, aspect);
        heart[3] += (bell[0] - heart[3]) * 0.8 * Math.max(0, -trust);
        heart[2] = still ? 0.03 : 0.05 * Math.sin(age * 0.45);
        // Before that you only see her from above.
        pool[0] = place - 0.25 * way * ease((age - 6) / 6);
        pool[2] = mix(0.2, 0.5, ease(age / 9)) * (1 - 0.35 * narrow);
        pool[3] = 1.1 * ease((age - 2) / 4) * ease((turns + 4 - age) / 5);
        seed[0] = mix(place, 0, ease((age - dives) / 8));
        seed[1] = ease((age - dives - 0.5) / 3) * ease((37.5 - age) / 4);
        // The reef lights up again behind her.
        mood[1] = mix(0.8, -0.8, (age - 30) / 7) * way * aspect;
        mood[2] = 1.1 * ease((age - 29.5) / 1.5) * ease((37.5 - age) / 1.5);
        if (age < 29.5 && visitor.warmth) {
          mood[1] = still ? berth : place;
          mood[2] = 1.6 * visitor.warmth * ease((29.5 - age) / 2);
        }
      } else {
        // Far out she passes under the waves.
        seed[2] = 1;
        bell[0] =
          way *
          ((0.06 + 0.022 * age) * aspect + (still ? 0 : 0.01 * Math.min(1, aspect / 0.3) * (beat(age - 0.5) - 0.5)));
        depth = -0.035;
        bell[2] = 0.05 * (1 - 0.2 * narrow);
        awake[0] = 0.95 * ease(age / 4) * ease((15.8 - age) / 4);
        heart[1] = 0.9;
        heart[2] = still ? 0 : 0.05 * Math.sin(age * 0.5);
        mood[0] = 0.25 * awake[0];
      }
      awake[1] = way * Math.sin(lean);
      awake[2] = Math.cos(lean);
    }
    const shown = show > 0.002;
    medusa.setVisible(shown || cold);
    // Where most of the light is.
    const lit = awake[0] * heart[1],
      open = 0.4 * pool[3],
      blush = 0.2 * mood[2];
    const middle = (lit * bell[0] + open * pool[0] + blush * mood[1]) / (lit + open + blush + 1e-6);
    aura.x = Math.max(0, Math.min(1, 0.5 + middle / aspect));
    aura.hush = visitor.hush;
    aura.power =
      Math.min(1, (kind === 'descent' ? 0.75 : 0.12) * awake[0] * heart[1] + 0.3 * pool[3] + 0.16 * mood[2]) *
      show *
      (kind === 'descent' ? ease((dives + 8 - age) / 6) : 1);
    if (!shown && !cold) return;
    medusa
      .setUniform('uView', view)
      .setUniform('uFrame', frame)
      .setUniform('uHeart', heart)
      .setUniform('uSeed', seed)
      .setUniform('uAwake', awake)
      .setUniform('uShow', show);
  }
  function draw(left: number, base: number, z: number, { aura }: Light) {
    const { width: w, height: h } = scene.scale;
    // The water under the ship.
    if (renew) level = 0.5 - (base - rover.surface(rover.x) * z) / h;
    mood[3] = level;
    pool[1] = level - 0.13;
    bell[1] = level + depth;
    medusa.setUniform('uMood', mood).setUniform('uPool', pool).setUniform('uBell', bell);
    if (!cold) medusa.setPosition(w / 2, h / 2).setScale(w, h);
    cold = false;
    warmth(left, base, z, aura.power);
  }
  return { shine, draw };
}
