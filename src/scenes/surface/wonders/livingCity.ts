import Phaser from 'phaser';
import { cityBelow, knocks, leaves, opens, stands } from '@/config/wonders/cityBelow';
import { circumference } from '@/systems/exploration/survey';
import type { Rover } from '@/systems/exploration/rover';
import type { Visitor } from '@/systems/exploration/visitor';
import { ease } from '@/systems/flight/passage';
import type { Light } from '../light';

// Where the sea meets the far shore in each painting, from the top.
const shores = [0.509, 0.563, 0.56];

// The second of each appearance that Still shows.
const pictures = { ripple: 5, gaze: 12, descent: 15.5, greeting: 9 };

/** A beat of light that comes up fast and dies slowly. */
const beat = (since: number) => (since < 0 ? 0 : ease(since / 0.12) * Math.exp(-since * 2.4));

export function livingCity(scene: Phaser.Scene, rover: Rover, visitor: Visitor) {
  const frame = [1, 0.5, 720, 0],
    body = [7, 0, 0, 0],
    lit = [0, 0, 0, 0],
    eye = [0, 0, 3.7, 1.9],
    tail = [0, 0, 0, 0.4],
    night = [0, 0, 0, 0],
    road = [0, 1];
  // Built while the ship is still landing, so its program is ready long before it is needed.
  const water = scene.add
    .shader({ name: 'CityBelow', fragmentSource: cityBelow, initialUniforms: { uAir: 0 } }, -2, -2, 1, 1, [
      'surface-air',
    ])
    // On the water, under everything that swims or floats in it.
    .setDepth(2.4);
  let cold = true,
    before = rover.x,
    drift = 0,
    look = 0,
    place = 0,
    held: typeof visitor.kind,
    then = 0;
  function shine(left: number, z: number, sky: Light) {
    const { width: w, height: h } = scene.scale;
    const { kind, age: clock, presence, trail } = visitor;
    const { aura, view, time, weight } = sky;
    const still = !time;
    // Still holds one picture of each appearance, such as the moment that it looks at you, and only fades it.
    const age = still && kind ? pictures[kind] : clock;
    const rest = kind ? visitor.tempo[kind] - clock : 0;
    const show = kind ? presence * (still ? ease(clock / 3) * ease(rest / 3) : 1) : 0;
    let moved = rover.x - before;
    if (Math.abs(moved) > circumference / 2) moved -= Math.sign(moved) * circumference;
    before = rover.x;
    drift = kind ? drift + (moved * z) / (h * 0.16) : 0;
    const dt = Math.min(0.1, Math.max(0, time - then));
    then = time;
    road[0] = left;
    road[1] = w / z;
    // In Still the light and the eye stay where they were when it came, however you steer.
    const fresh = kind !== held;
    held = kind;
    if (!still || fresh) place = ((rover.x - left) * z) / w - 0.5;
    frame[0] = w / h;
    frame[1] = shores.reduce((sum, y, i) => sum + y * weight(i, view[2] + view[0] * 0.5), 0);
    frame[1] = (frame[1] - (1 - view[1] - view[3])) / view[1];
    frame[2] = h;
    frame[3] = time;
    const hull = place * (w / h);
    body[1] = drift;
    body[2] = 0;
    lit[0] = hull;
    lit[2] = lit[3] = eye[0] = tail[1] = 0;
    night.fill(0);
    if (kind === 'ripple') {
      // One street after another comes on far below, runs ahead of you and goes out.
      body[0] = 4.5;
      body[3] = (1.3 + 0.9 * sky.day) * ease(age / 1.5) * ease((11 - age) / 2.5);
      lit[0] = still ? hull : hull + (age / 11 - 0.4) * 1.5;
      lit[1] = 13;
      night[0] = 0.3 * body[3];
    } else if (kind === 'gaze') {
      // The quarter under you wakes, follows you, and knocks back.
      body[0] = 4 - ease(age / 12);
      body[3] = ease(age / 4) * ease((28 - age) / 4);
      lit[0] = still ? hull : hull + ((trail * z) / h) * 0.8;
      lit[1] = 7 + 11 * ease(age / 10);
      const since = (age - 6) % 7;
      lit[3] = still || age < 6 ? 0 : beat(since) + beat(since - 0.7);
      night[0] = 0.5 * body[3];
      night[2] = Math.max(0, since) * 4;
      night[3] = still || age < 6 ? 0 : Math.exp(-since * 0.9);
    } else if (kind === 'descent') {
      const gone = Math.max(0, age - leaves);
      const rise = visitor.gesture(still);
      body[0] = 6.5 - (6.1 + 0.24 * rise) * ease(age / 11.5);
      body[2] = 0.62 * gone * gone;
      body[3] = ease(age / 4) * ease((31 - age) / 4);
      lit[1] = 4 + 60 * ease((age - 1) / 10) ** 2;
      lit[2] = ease((age - 10.5) / 3);
      for (const at of knocks) lit[3] += still ? 0 : beat(age - at);
      lit[3] += 0.7 * visitor.warmth;
      const blink = 1 - Math.exp(-(((age - 15.9) * 4.2) ** 2));
      eye[0] = ease((age - opens) / 2.6) * ease((leaves + 0.6 - age) / 1.4) * (still ? 1 : blink);
      eye[0] *= 1 + 0.65 * Math.min(0, rise);
      night[0] = 0.72 * ease(age / 5) * ease((35 - age) / 5);
      night[1] = 0.62 * ease(age / 6) * ease((36 - age) / 6);
      const since = age - knocks[2];
      night[2] = Math.max(0, since) * 4;
      night[3] = since > 0 ? Math.exp(-since * 0.8) : 0;
      tail[1] = ease((age - stands) / 3.4) * ease((35.4 - age) / 2.6);
    } else if (kind === 'greeting') {
      // Later it only lifts its tail for you, far out.
      body[0] = 5;
      body[3] = 0.8 * ease(age / 3) * ease((15 - age) / 4);
      lit[1] = 11;
      lit[3] = still ? 0 : beat(age - 2.5) + beat(age - 3.2);
      night[0] = 0.4 * body[3];
      tail[1] = 0.92 * ease((age - 5) / 3) * ease((13.6 - age) / 2.4);
    } else body[3] = 0;
    const portrait = Math.min(1, frame[0] / 1.2);
    // The eye follows the ship, a little late.
    const aim = Math.max(-0.22, Math.min(0.22, hull * 1.6 + rover.lookAhead * 0.12));
    if (!still) look += (aim - look) * (1 - Math.exp(-dt * 2.4));
    else if (fresh) look = aim;
    eye[1] = look;
    // It lies between the ship and the controls, whatever the height of the sea.
    eye[2] = 1 / Math.max(0.12, 0.785 - frame[1]);
    eye[3] = 0.57 * eye[2] * (0.45 + 0.55 * portrait);
    // A phone shows the whole tail, in the middle.
    const beside = ease((frame[0] - 0.8) / 0.5);
    tail[0] = (kind === 'greeting' ? 0.22 : 0.13) * frame[0] * beside;
    tail[2] = kind === 'greeting' ? -0.5 : 0.35 * Math.sin(age * 0.5);
    tail[3] = Math.min(kind === 'greeting' ? 0.27 : 0.46, 0.39 * frame[0]);
    const shown = show > 0.002;
    water.setVisible(shown || cold);
    aura.x = tail[1] ? 0.5 + tail[0] / frame[0] : 0.5 + lit[0] / frame[0];
    aura.hush = visitor.hush;
    aura.power = Math.min(1, 0.55 * body[3] * (kind === 'descent' ? ease(age / 10) : 0.25) + 0.4 * lit[3]) * show;
    if (!shown) return;
    water
      .setUniform('uFrame', frame)
      .setUniform('uBody', body)
      .setUniform('uLit', lit)
      .setUniform('uEye', eye)
      .setUniform('uTail', tail)
      .setUniform('uDay', sky.day)
      .setUniform('uShow', show)
      .setUniform('uRoad', road)
      .setUniform('uNight', night);
  }
  function draw() {
    const { width: w, height: h } = scene.scale;
    if (!cold) water.setPosition(w / 2, h / 2).setScale(w, h);
    cold = false;
  }
  return { shine, draw };
}
