import Phaser from 'phaser';
import { lightSwallow, overhead, SWALLOW_HEIGHT, SWALLOW_WIDTH } from '@/config/wonders/lightSwallow';
import { getVisualQualityProfile } from '@/config/visualQuality';
import { PARTICLE, PARTICLE_ATLAS } from '@/systems/effects/particleTextureFactory';
import type { Rover } from '@/systems/exploration/rover';
import type { Visitor } from '@/systems/exploration/visitor';
import { ease } from '@/systems/flight/passage';
import type { Light } from '../light';

// Time, place in the frame, width of the wings and how far they have opened.
type Key = [age: number, x: number, y: number, width: number, open: number, power: number];
const arrival: Key[] = [
  // Far off and whole, a bird that could be anything. Then it keeps growing.
  [3.5, 0.72, 0.27, 0.06, 0.85, 0],
  [6.5, 0.7, 0.26, 0.1, 0.9, 0.85],
  [10, 0.62, 0.27, 0.25, 1, 0.95],
  [15, 0.5, 0.31, 0.74, 1, 1],
  [19.5, 0.49, 0.29, 1.04, 1, 1],
  [overhead, 0.48, -0.08, 1.9, 1, 0.9],
  [27, 0.47, -0.62, 2.7, 1, 0],
];
const passing: Key[] = [
  [0, 1.08, 0.3, 0.15, 1, 0],
  [3, 0.86, 0.24, 0.2, 1, 0.85],
  [8, 0.5, 0.18, 0.24, 1, 1],
  [12, 0.2, 0.2, 0.2, 1, 0.8],
  [15, -0.08, 0.13, 0.13, 1, 0],
];

// The first sign: a great bird crosses the open water, from its right end (1) to its left (0).
// The sky above it is empty.
const glimpse: Key[] = [
  [0.8, 1, 0, 0.2, 1, 0],
  [3, 0.8, 0, 0.22, 1, 0.8],
  [6, 0.5, 0, 0.24, 1, 1],
  [8.6, 0.22, 0, 0.22, 1, 0.8],
  [10.8, 0, 0, 0.2, 1, 0],
];
// The second: for a moment the ribbons over the pilot fold into two wings.
const hint: Key[] = [
  [6, 0.5, 0.15, 0.3, 0.45, 0],
  [11, 0.5, 0.17, 0.36, 0.8, 0.5],
  [16, 0.5, 0.18, 0.38, 0.95, 0.55],
  [22, 0.5, 0.15, 0.34, 0.6, 0],
];
const paths = { ripple: glimpse, gaze: hint, descent: arrival, greeting: passing };
/** The moment of each path that says the most, for pilots who keep the picture still. */
const stills = { ripple: 6, gaze: 14, descent: 15, greeting: 8 };

/** A smooth path through the keys, without a stop at any of them. Writes place, width, opening and power. */
function follow(keys: Key[], age: number, pose: number[]) {
  const last = keys.length - 1;
  if (age <= keys[0][0] || age >= keys[last][0]) return false;
  let i = 0;
  while (keys[i + 1][0] < age) i++;
  const before = keys[Math.max(0, i - 1)],
    a = keys[i],
    b = keys[i + 1],
    after = keys[Math.min(last, i + 2)];
  const span = b[0] - a[0];
  const u = (age - a[0]) / span;
  const u2 = u * u,
    u3 = u2 * u;
  for (let k = 1; k < 6; k++) {
    const leave = ((b[k] - before[k]) / (b[0] - before[0])) * span;
    const arrive = ((after[k] - a[k]) / (after[0] - a[0])) * span;
    pose[k - 1] =
      (2 * u3 - 3 * u2 + 1) * a[k] + (u3 - 2 * u2 + u) * leave + (3 * u2 - 2 * u3) * b[k] + (u3 - u2) * arrive;
  }
  return true;
}

/** One soft feather with a curved quill, white so that every one can take its own colour. */
function plume(scene: Phaser.Scene) {
  if (scene.textures.exists('surface-plume')) return;
  const canvas = scene.textures.createCanvas('surface-plume', 48, 128);
  if (!canvas) return;
  const { context } = canvas;
  const vane = (inner: number, outer: number, alpha: number) => {
    context.beginPath();
    context.moveTo(25, 4);
    context.bezierCurveTo(25 + outer, 26, 23 + outer, 82, 21, 112);
    context.bezierCurveTo(23 + inner, 78, 25 + inner, 34, 25, 4);
    context.fillStyle = `rgba(255,255,255,${alpha})`;
    context.fill();
  };
  // Layers from wide and faint to narrow and bright make a soft edge.
  for (let i = 0; i < 7; i++) {
    vane(0, 20 - i * 2.4, 0.09);
    vane(0, -14 + i * 1.7, 0.07);
  }
  context.beginPath();
  context.moveTo(25, 4);
  context.quadraticCurveTo(27, 64, 19, 124);
  context.strokeStyle = 'rgba(255,255,255,0.45)';
  context.lineWidth = 1.4;
  context.stroke();
  canvas.refresh();
}

/** Everything the pilot sees of the swallow. The painted ribbons it is made of answer in the sky shader. */
export function livingAurora(scene: Phaser.Scene, rover: Rover, visitor: Visitor) {
  const low = getVisualQualityProfile().tier === 'low';
  const detail = low ? 0.5 : 1;
  const pose = [0, 0, 0, 0],
    guise = [0, 0];
  // Built while the ship is still landing, so its program is ready long before it is needed.
  const figure = scene.add
    .shader(
      { name: 'LightSwallow', fragmentSource: lightSwallow, initialUniforms: { uAir: 0, uPose: pose, uGuise: guise } },
      0,
      0,
      SWALLOW_WIDTH * detail,
      SWALLOW_HEIGHT * detail,
      ['surface-air']
    )
    .setRenderToTexture('surface-swallow')
    // Drawn before the two pictures that show it.
    .setDepth(-3.6)
    .setVisible(false);
  const light = (depth: number) =>
    scene.add
      .image(0, 0, 'surface-swallow')
      .setBlendMode(Phaser.BlendModes.ADD)
      .setOrigin(0.5, 0.44)
      .setDepth(depth)
      .setVisible(false);
  const body = light(-3.4).setBlendMode(Phaser.BlendModes.NORMAL),
    mirror = light(-3.5).setFlipY(true).setOrigin(0.5, 0.56);
  const glow = (depth: number, tint: number) =>
    scene.add
      .image(0, 0, PARTICLE_ATLAS, PARTICLE.glow)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(tint)
      .setDepth(depth)
      .setVisible(false);
  // Its light on the road and on the machine.
  const pool = glow(6.9, 0x4dffc0);
  // What it leaves behind drifts down for a while.
  const feathers = Array.from({ length: low ? 14 : 36 }, (_, i) => ({
    // The nearest ones are close enough to show their quill.
    close: i % 4 === 1,
    image: glow(i % 4 === 1 ? 8.6 : 5.2, i % 4 === 0 ? 0xd9c6ff : i % 2 ? 0x8dffd9 : 0xe8fff6),
    x: (i * 0.618 + 0.09) % 1,
    delay: ((i * 0.377) % 1) * 4.5,
    speed: 0.075 + 0.06 * ((i * 0.271) % 1),
  }));
  plume(scene);
  figure.once('destroy', () => scene.textures.remove('surface-plume'));
  for (const { close, image } of feathers) if (close) image.setTexture('surface-plume');
  const alive = [0, 0, 0, 0];
  // Place in the frame, width, opening and power of the figure this frame.
  const key = [0, 0, 0, 0, 0];
  /** The largest stretch of lake that the road leaves open, from right to left, and whether there is any. */
  const open = [1, 0, 0],
    lake = [1, 0, 0];
  let last: typeof visitor.kind,
    side = 1;
  let stroke = 0,
    then = 0,
    afterglow = 0,
    power = 0;
  function shine(left: number, z: number, sky: Light) {
    const { width: w, height: h } = scene.scale;
    const { kind, age, presence } = visitor;
    const { aura, view, time } = sky;
    const still = !time;
    const dt = Math.min(0.1, Math.max(0, time - then));
    then = time;
    const place = ((rover.x - left) * z) / w;

    // The ribbons. In Still the light swells and fades where it is.
    let look = place,
      attention = 0;
    if (kind === 'ripple') {
      look = still ? 0.62 : 1.12 - (age / 11) * 1.3;
      attention = 1.1 * Math.sin((Math.PI * Math.min(age, 11)) / 11) ** 0.7;
    } else if (kind === 'gaze') {
      look = Math.max(0.04, Math.min(0.96, place + (visitor.trail * z) / w));
      const calm = 1 - Math.min(1, Math.abs(rover.speed) / 200);
      attention = (0.75 + 0.5 * calm + 0.12 * Math.sin(age * 1.6)) * ease(age / 4) * ease((28 - age) / 4);
    } else if (kind === 'descent') {
      look = 0.68;
      attention = 1.5 * ease(age / 3) * ease((6.5 - age) / 3);
    }
    const drain = kind === 'descent' ? ease(age / 6.5) * ease((33 - age) / 6) * presence : 0;
    alive[0] = view[2] + view[0] * look;
    alive[1] = Math.max(0, attention) * presence;
    alive[2] = drain;
    // It glows brightest just after the meeting, and never quite goes out again.
    const memory = visitor.met ? (kind === 'descent' && age > overhead ? 1.4 : 0.5) : 0;
    afterglow += (memory - afterglow) * (still ? 1 : 1 - Math.exp(-dt * 0.5));
    alive[3] = afterglow;
    sky.awaken(alive);

    // Still keeps the composition and leaves out the flight.
    const shown = !!kind && follow(paths[kind], still ? stills[kind] : age, key);
    if (kind === 'ripple') {
      // The open water moves along with the road, and the bird follows it calmly.
      const follows = kind === last && !still ? 1 - Math.exp(-dt * 0.8) : 1;
      for (let i = 0; i < 3; i++) lake[i] += (open[i] - lake[i]) * follows;
      key[0] = lake[1] + (lake[0] - lake[1]) * key[0];
      key[4] *= lake[2];
    }
    if (kind === 'gaze') {
      key[0] = Math.max(0.22, Math.min(0.78, look));
      // By day the ribbons are pale, and so are the wings.
      key[4] *= 1 - 0.35 * sky.day;
      if (w < h) {
        key[1] += 0.07;
        // Clear of the high cliff.
        key[0] += Math.max(0, 0.74 - key[0]) * sky.weight(0, 0.5);
      }
    }
    const glide = visitor.gesture(still) * ease((age - 8) / 5) * ease((26 - age) / 4);
    if (kind === 'descent' && shown) {
      const alongside = Math.max(0.27, Math.min(0.73, place + 0.21 * rover.lookAhead));
      key[0] += (alongside - key[0]) * Math.max(0, glide);
      key[1] += 0.1 * glide;
    }
    // It keeps away from the lamp of the great gate, on the side it came from.
    const gate = (0.5 - view[2]) / view[0];
    if (kind !== last) side = gate < 0.6 ? 1 : -1;
    last = kind;
    if (kind === 'gaze' || kind === 'descent') {
      // It never leaves the picture for that, and a gate that is out of view does not count.
      const clear =
        side > 0 ? Math.max(key[0], Math.min(0.74, gate + 0.24)) : Math.min(key[0], Math.max(0.26, gate - 0.24));
      const beside = sky.weight(2, 0.5) * ease((0.8 - Math.abs(gate - 0.5)) / 0.3);
      key[0] += (clear - key[0]) * beside;
      // On a wide screen the sky out there is open further down, clear of the buttons.
      if (kind === 'gaze' && w >= h) key[1] += 0.1 * beside;
    }
    // On its way past the gate it dips below the lamp.
    if (kind === 'greeting') key[1] += 0.19 * sky.weight(2, 0.5) * Math.exp(-(((key[0] - gate) / 0.2) ** 2));
    power = shown ? Math.max(0, Math.min(1, key[4])) * presence : 0;
    if (still && kind) power *= ease(age / 3) * ease(((kind === 'descent' ? 28 : visitor.tempo[kind]) - age) / 3);
    if (power < 0.002) power = 0;
    // A reflection sheds no light on the road.
    const near = kind === 'ripple' ? 0 : Math.min(1, key[2]) * power;
    if (power) {
      // Large wings beat slowly. It glides between the strokes.
      stroke += dt * (2.9 - 1.75 * Math.min(1, key[2]));
      const beat = Math.sin(stroke);
      pose[0] = time;
      pose[1] = still ? 0.35 : beat * (0.62 + 0.38 * beat * beat) + 0.12;
      pose[2] = key[3];
      pose[3] = still ? 0.4 : Math.sin(age * 0.45 + 0.7) * (1 - 0.7 * glide) + 0.6 * glide * rover.lookAhead;
      guise[0] = Number(kind === 'ripple');
      guise[1] = kind === 'gaze' ? 0.8 : 0;
      figure.setUniform('uPose', pose).setUniform('uGuise', guise);
    }
    figure.setVisible(!!power);
    // Everything else in the frame reads its light from here.
    aura.x = look + (key[0] - look) * ease(power * 4);
    aura.power = Math.min(1, near + (kind === 'gaze' ? 0.16 * alive[1] : 0));
    aura.hush = visitor.hush;
  }
  function draw(left: number, base: number, z: number, { aura, view, time, weight }: Light) {
    const { width: w, height: h } = scene.scale;
    const { kind, age, presence } = visitor;
    const above = kind !== 'ripple';
    body.setVisible(!!power && above);
    const shore = ((view[1] + view[3] - 0.425) * h) / view[1];
    // The rocks of the first coast reach further into the lake.
    const water = shore + 0.055 * h * weight(0, 0.5);
    if (!above || !kind) {
      // The largest piece of open water beside the machine.
      const place = ((rover.x - left) * z) / w;
      let run = 0,
        best = 0,
        start = 1;
      for (let x = 0.96; x > 0.02; x -= 0.04) {
        // The verge stands a little higher than the road.
        const bank = base - (rover.surface(left + (x * w) / z) + 20) * z;
        const room = Math.abs(x - place) < 0.09 ? -1 : Math.min(0.12, (bank - water) / h) - 0.045;
        if (run <= 0) {
          run = 0;
          start = x;
        }
        run += room;
        if (run <= best) continue;
        best = run;
        open[0] = start;
        open[1] = x;
      }
      open[2] = Number(best > 0);
    }
    if (power) {
      const [x, y, size] = key;
      // Wide screens show the whole wing. A tall one lets the tips run past its sides.
      const width = Math.min(w * 1.08, h * 1.75) * size * (w < h ? 1.5 : 1);
      const height = (width * SWALLOW_HEIGHT) / SWALLOW_WIDTH;
      const bank = 0.13 * pose[3] - (kind === 'greeting' ? 0.1 : 0);
      const drift = (visitor.trail * z * 0.1 * Math.min(1, size)) / w;
      body
        .setPosition((x + drift) * w, y * h - pose[1] * height * 0.025)
        .setDisplaySize(width, height)
        .setRotation(bank)
        .setAlpha(power);
      // The bay under it is a mirror. The road covers the near end of it.
      mirror
        .setVisible(!above || (!low && y * h < shore))
        .setBlendMode(above ? Phaser.BlendModes.ADD : Phaser.BlendModes.NORMAL)
        // Seen at a low angle, so the lake flattens it and the road hides little of it.
        .setPosition((x + drift) * w, above ? shore + (shore - y * h) * 0.3 : water + 0.008 * h)
        .setDisplaySize(width * (1 + 0.012 * Math.sin(time * 2.1)), height * (0.46 + 0.02 * Math.sin(time * 3.1)))
        .setRotation(-bank)
        .setAlpha(above ? 0.42 * power * Math.min(1, size * 1.6) : 0.9 * power);
    } else mirror.setVisible(false);

    pool
      .setVisible(aura.power > 0.01)
      .setPosition((rover.x - left) * z, base - (rover.y + 34) * z)
      .setDisplaySize(430 * z, 210 * z)
      .setAlpha(0.3 * aura.power);

    for (const feather of feathers) {
      const fall = kind === 'descent' && time ? age - overhead + 2.4 - feather.delay : -1;
      const u = fall * feather.speed * 1.35;
      feather.image.setVisible(u > 0 && u < 1);
      if (!feather.image.visible) continue;
      const sway = Math.sin(fall * 1.3 + feather.x * 40);
      const size = h * (feather.close ? 0.03 : 0.012 + 0.012 * ((feather.x * 7) % 1));
      feather.image
        .setPosition((feather.x + 0.03 * sway) * w, h * (-0.05 + u * 0.98))
        .setDisplaySize(
          size * (0.72 + 0.28 * Math.abs(Math.cos(fall * 0.9 + feather.x * 9))),
          size * (feather.close ? 2.2 : 2.1)
        )
        // They rock like boats on their way down.
        .setRotation((feather.close ? 1.15 : 0.7) * sway)
        .setAlpha((feather.close ? 0.8 : 0.95) * Math.sin(Math.PI * u) ** 0.6 * presence);
    }
  }
  return { shine, draw };
}
