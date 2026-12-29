import Phaser from 'phaser';
import { GROUP, GROUPS, LINKS, returns, rises, riverSerpent } from '@/config/wonders/riverSerpent';
import { PARTICLE, PARTICLE_ATLAS } from '@/systems/effects/particleTextureFactory';
import type { Rover } from '@/systems/exploration/rover';
import type { Visitor } from '@/systems/exploration/visitor';
import { ease } from '@/systems/flight/passage';
import type { Light } from '../light';

// How high the lava stands in each painting, from the top.
const beds = [0.64, 0.497, 0.636];
// The second of each appearance that Still shows.
const pictures = { ripple: 5, gaze: 13, descent: 19.5, greeting: 8 };
/** Where the pilot is in the picture when parked, from the middle. */
const rests = -0.08;
const RADIUS = 0.046;
/** Length of one link, in screen heights when it is right in front of you. */
const LINK = 0.078;
const MIDDLE = ((LINKS - 1) / 2) * 4;

// Time, place from the middle of the screen in screen heights, and size: 1 is close enough to touch.
type Key = [age: number, x: number, y: number, size: number];
const awake: Key[] = [
  [0, 0.05, -1.7, 0.32],
  [rises, 0.1, -0.24, 0.32],
  [8.4, 0.2, 0.04, 0.33],
  [10.8, 0.5, 0.24, 0.38],
  [13, 0.14, 0.38, 0.5],
  [15, -0.42, 0.3, 0.68],
  [16.7, -0.6, 0.12, 0.86],
  [17.9, -0.47, 0.03, 0.96],
  [19.2, -0.22, 0.05, 1],
  [21, -0.04, 0.1, 1],
  [23, 0.18, 0.2, 0.95],
  [25.2, 0.46, 0.27, 0.8],
  [27.4, 0.66, 0.16, 0.7],
  [29.4, 0.73, -0.08, 0.54],
  [31, 0.75, -0.4, 0.46],
  [36, 0.76, -2.4, 0.44],
];
const passing: Key[] = [
  [-6, 2.4, 0.26, 0.2],
  [0, 1.05, 0.3, 0.2],
  [4, 0.5, 0.35, 0.2],
  [8, 0, 0.31, 0.21],
  [12, -0.55, 0.36, 0.19],
  [16, -1.6, 0.34, 0.18],
];
const back: Key[] = [
  // It is long, so it starts far away.
  [-150, 3.18, 0, 0.52],
  [28, -1.45, 0, 0.52],
];

/** A smooth path, measured along its length, so that the body goes exactly where the head went. */
function route(keys: Key[]) {
  const steps = 420,
    first = keys[0][0],
    span = keys[keys.length - 1][0] - first;
  const table = new Float32Array((steps + 1) * 4);
  let i = 0;
  for (let n = 0; n <= steps; n++) {
    const age = first + (span * n) / steps;
    while (i < keys.length - 2 && keys[i + 1][0] <= age) i++;
    const a = keys[i],
      b = keys[i + 1],
      before = keys[Math.max(0, i - 1)],
      after = keys[Math.min(keys.length - 1, i + 2)];
    const gap = b[0] - a[0],
      u = Math.min(1, (age - a[0]) / gap),
      u2 = u * u,
      u3 = u2 * u;
    const o = n * 4;
    for (let k = 1; k < 4; k++) {
      const leave = ((b[k] - before[k]) / (b[0] - before[0])) * gap,
        arrive = ((after[k] - a[k]) / (after[0] - a[0])) * gap;
      table[o + k - 1] =
        (2 * u3 - 3 * u2 + 1) * a[k] + (u3 - 2 * u2 + u) * leave + (3 * u2 - 2 * u3) * b[k] + (u3 - u2) * arrive;
    }
    // Far away the same body covers less of the screen.
    table[o + 3] = n
      ? table[o - 1] + Math.hypot(table[o] - table[o - 4], table[o + 1] - table[o - 3]) / Math.max(0.05, table[o + 2])
      : 0;
  }
  return {
    /** How far the head has come. */
    reach(age: number) {
      const n = Math.max(0, Math.min(steps, ((age - first) / span) * steps)),
        low = Math.min(steps - 1, Math.floor(n)),
        o = low * 4 + 3;
      return table[o] + (table[o + 4] - table[o]) * (n - low);
    },
    /** Place and size at a distance along the way. */
    at(distance: number, out: number[]) {
      let low = 0,
        high = steps;
      while (high - low > 1) {
        const middle = (low + high) >> 1;
        if (table[middle * 4 + 3] <= distance) low = middle;
        else high = middle;
      }
      const o = low * 4,
        gap = table[o + 7] - table[o + 3],
        u = Math.max(0, Math.min(1, gap ? (distance - table[o + 3]) / gap : 0));
      for (let k = 0; k < 3; k++) out[k] = table[o + k] + (table[o + 4 + k] - table[o + k]) * u;
    },
  };
}

export function livingRiver(scene: Phaser.Scene, rover: Rover, visitor: Visitor) {
  const frame = [1, 720, 0, 0],
    fire = [0, 0, 0, 0],
    head = [1, 0, 1, 0],
    links = new Array<number>(LINKS * 4).fill(0),
    twist = new Array<number>(LINKS).fill(1),
    circles = new Array<number>(GROUPS * 3).fill(0),
    look = [0, 0],
    spot = [0, 0, 0];
  const ways = { descent: route(awake), greeting: route(passing), gaze: route(back) };
  // Built while the ship is still landing, so its program is ready long before it is needed.
  const river = scene.add
    .shader(
      { name: 'RiverSerpent', fragmentSource: riverSerpent, initialUniforms: { uAir: 0, uDome: 1 } },
      -2,
      -2,
      1,
      1,
      ['surface-air', 'surface-sky-light']
    )
    // In front of the sky and its smoke, behind the hills beside the road.
    .setDepth(-1.5);
  const glow = (depth: number, tint: number) =>
    scene.add
      .image(0, 0, PARTICLE_ATLAS, PARTICLE.glow)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(tint)
      .setDepth(depth)
      .setVisible(false);
  const pool = glow(6.9, 0xffa85c);
  // Flakes of glass that it sheds when it comes close. They burn out on their way down.
  const flakes = Array.from({ length: 26 }, (_, i) => ({
    image: glow(i % 3 ? 5.2 : 8.6, i % 4 ? 0xff9a3c : 0x9fd8ff),
    x: (i * 0.618 + 0.13) % 1,
    delay: ((i * 0.377) % 1) * 6,
    speed: 0.1 + 0.08 * ((i * 0.271) % 1),
  }));
  let cold = true,
    roll = 1,
    held: typeof visitor.kind,
    last = 0,
    then = 0;
  function shine(left: number, z: number, sky: Light) {
    const { width: w, height: h } = scene.scale;
    const { kind, age: clock, presence } = visitor;
    const { aura, view, time, weight } = sky;
    const still = !time;
    // Also after a jump in time, as for a picture.
    const fresh = kind !== held || Math.abs(clock - last) > 1;
    held = kind;
    last = clock;
    const age = still && kind ? pictures[kind] : clock;
    const rest = kind ? visitor.tempo[kind] - clock : 0;
    const show = kind ? presence * (still ? ease(clock / 3) * ease(rest / 3) : 1) : 0;
    const dt = Math.min(0.1, Math.max(0, time - then));
    then = time;
    const aspect = w / h;
    const place = (((rover.x - left) * z) / w - 0.5) * aspect;
    let bed = 0;
    for (let i = 0; i < beds.length; i++) bed += beds[i] * weight(i, view[2] + view[0] * 0.5);
    frame[0] = aspect;
    frame[1] = h;
    frame[2] = time;
    frame[3] = 0.5 - (bed - (1 - view[1] - view[3])) / view[1];
    fire.fill(0);
    let power = 0;
    if (kind === 'ripple') {
      // Every river lights up at once, one beat after the other.
      fire[0] = still ? 0 : (0.62 - age / 9) * 1.6 * aspect;
      fire[1] = 1.7 * ease(age / 1.2) * ease((11 - age) / 2);
      fire[2] = 0.4 * ease(age / 2) * ease((11 - age) / 2);
      fire[3] = still ? 0.4 : 0;
    } else if (kind === 'gaze') {
      // It beats like a heart under you, and a long back rolls through the lava.
      const beat = age * 1.15;
      fire[3] =
        (still ? 0.7 : 0.35 + 0.75 * Math.exp(-3.2 * (beat % 1)) + 0.4 * Math.exp(-5 * ((beat + 0.72) % 1))) *
        ease(age / 3) *
        ease((28 - age) / 4);
      power = ease((age - 3) / 2) * ease((27 - age) / 3);
    } else if (kind === 'descent') {
      fire[0] = 0.1;
      fire[3] = 0.86 * visitor.warmth;
      fire[1] = 1.6 * ease((age - 1) / 3) * ease((8 - age) / 3);
      fire[2] = ease((age - 2) / 5) * ease((returns + 5 - age) / 5);
      // From where it lies down the fire runs back through the country in one long wave.
      const again = age - returns;
      if (again > 0) {
        fire[0] = (0.42 - again * 0.22) * aspect;
        fire[1] = 1.8 * ease(again / 1) * ease((5.9 - again) / 1.2);
      }
      power = ease((age - rises + 1.5) / 1.5);
    } else if (kind === 'greeting') {
      power = ease(age / 2) * ease((15 - age) / 2);
      fire[2] = 0.35 * power;
    }
    let close = 0;
    if (power && kind && kind !== 'ripple') {
      const way = ways[kind];
      // On a phone it stays small enough to see whole.
      const narrow = 1 - Math.min(1, aspect / 1.2);
      const wide =
        kind === 'gaze'
          ? Math.max(0.42, Math.min(1.2, aspect / 1.78))
          : Math.min(1.2, aspect / 1.78) * (1 - 0.2 * narrow);
      const scale = Math.min(1 - 0.62 * narrow, aspect * 1.35);
      // It comes down where the pilot is.
      const lean =
        kind === 'descent' && !still
          ? Math.max(-0.15, Math.min(0.15, place - rests)) * wide * ease((age - 13) / 4) * ease((25 - age) / 4)
          : 0;
      const lift = 1 - 0.38 * narrow;
      const reach = way.reach(age);
      for (let i = 0; i < LINKS; i++) {
        const o = i * 4,
          s = i / (LINKS - 1);
        way.at(reach - i * LINK, spot);
        const [x, y, size] = spot;
        const sway = Math.sin(i * 0.52 - (still ? 0 : age * 2.1)) * Math.min(1, i / 7);
        links[o] = x * wide + lean;
        links[o + 1] = y * lift + sway * 0.05 * size;
        links[o + 2] =
          RADIUS *
          size *
          scale *
          (0.72 + 0.5 * Math.sin(Math.PI * Math.min(1, s * 1.6 + 0.12)) - 0.1) *
          Math.min(1, (1 - s) * 3);
        // It never leaves the lava here, however near it is.
        links[o + 3] = kind === 'gaze' ? 0.3 : size;
      }
      // No bend may be tighter than the body is thick, also where a phone squeezes its way together.
      const passes = 6 + Math.round(narrow * 26);
      for (let pass = 0; pass < passes; pass++)
        for (let i = 1; i < LINKS - 1; i++)
          for (let k = i * 4; k < i * 4 + 2; k++) links[k] = 0.5 * links[k] + 0.25 * (links[k - 4] + links[k + 4]);
      if (kind === 'gaze') {
        // Its back rises out of the lava in slow arches, the highest in the middle, and sinks away again.
        const up = ease((age - 3) / 4) * ease((26 - age) / 4);
        const tall = 1 - 0.4 * narrow;
        for (let i = 0; i < LINKS; i++) {
          const o = i * 4,
            body = Math.sin((Math.PI * i) / (LINKS - 1)) ** 2;
          const arch =
            Math.sin((links[o] / tall) * 14 - (still ? 0 : age * 0.22)) + 0.35 * Math.sin(links[o] * 5.3 + 1);
          links[o + 1] = frame[3] + tall * (0.07 * arch * body - 0.01 - 0.1 * (1 - body) - 0.12 * (1 - up));
        }
      }
      // Its back stays on top. Where the way turns over, the body rolls with it over a few links.
      for (let i = 0; i < LINKS; i++) {
        let sum = 0;
        for (let k = -4; k <= 4; k++) {
          const a = Math.max(0, Math.min(LINKS - 2, i + k)) * 4;
          const across = links[a] - links[a + 4];
          sum -= across / (Math.hypot(across, links[a + 1] - links[a + 5]) || 1);
        }
        twist[i] = Math.max(-1, Math.min(1, (sum / 9) * 1.5));
      }
      for (let g = 0; g < GROUPS; g++) {
        const middle = (g * GROUP + GROUP / 2) * 4;
        let far = 0,
          thick = 0;
        for (let i = g * GROUP; i <= (g + 1) * GROUP; i++) {
          far = Math.max(far, Math.hypot(links[i * 4] - links[middle], links[i * 4 + 1] - links[middle + 1]));
          thick = Math.max(thick, links[i * 4 + 2]);
        }
        circles[g * 3] = links[middle];
        circles[g * 3 + 1] = links[middle + 1];
        // Room for the flames and most of the glow.
        circles[g * 3 + 2] = far + 4.6 * thick;
      }
      // In the lava only its back shows.
      if (kind === 'gaze') links[2] = 0;
      const dx = links[0] - links[8],
        dy = links[1] - links[9],
        long = Math.hypot(dx, dy) || 1;
      close = ease((links[3] - 0.45) / 0.5);
      // Close to you it bows its head towards the machine.
      const bow = close * (0.3 + 0.5 * ease((age - 17.5) / 2) * ease((23 - age) / 2) + 0.52 * visitor.gesture(still));
      const fx = dx / long,
        fy = dy / long - bow,
        unit = Math.hypot(fx, fy) || 1;
      head[0] = fx / unit;
      head[1] = fy / unit;
      const side = fx < 0 ? -1 : 1;
      // Never a big step, so that it also turns over in several pictures on a slow device.
      roll = still || fresh ? side : roll + Math.max(-0.25, Math.min(0.25, (side - roll) * (1 - Math.exp(-dt * 10))));
      // Thin for a moment while it turns over, but never without a side.
      head[2] = Math.abs(roll) < 0.06 ? 0.06 * side : roll;
      const px = (still ? rests : place) - links[0],
        py = -0.22 - links[1],
        reachOut = Math.hypot(px, py) || 1;
      look[0] = (px * head[0] + py * head[1]) / reachOut;
      look[1] = ((py * head[0] - px * head[1]) / reachOut) * Math.sign(head[2]);
      const blink = still ? 1 : 1 - Math.exp(-(((age - 19.6) * 5) ** 2));
      head[3] = kind === 'descent' ? ease((age - 12) / 3) * blink : 1;
    }
    const shown = show > 0.002;
    river.setVisible(shown || cold);
    const near = kind === 'descent' ? power * (0.3 + 0.7 * close) * ease((returns + 4 - age) / 5) : 0.2 * power;
    aura.x = power
      ? Math.max(0, Math.min(1, 0.5 + links[kind === 'gaze' ? MIDDLE : 0] / aspect))
      : 0.5 + (kind === 'gaze' ? place : fire[0]) / aspect;
    aura.hush = visitor.hush;
    aura.power = Math.min(1, near + 0.12 * fire[1] + 0.12 * fire[3]) * show;
    if (!shown && !cold) return;
    river
      .setUniform('uView', view)
      .setUniform('uFrame', frame)
      .setUniform('uFire', fire)
      .setUniform('uHead', head)
      .setUniform('uLook', look)
      .setUniform('uAwake', power)
      .setUniform('uShow', show)
      .setUniform('uBody[0]', links)
      .setUniform('uNear[0]', circles)
      .setUniform('uTwist[0]', twist);
  }
  function draw(left: number, base: number, z: number, { aura, time }: Light) {
    const { width: w, height: h } = scene.scale;
    const { kind, age, presence } = visitor;
    if (!cold) river.setPosition(w / 2, h / 2).setScale(w, h);
    cold = false;
    pool
      .setVisible(aura.power > 0.01)
      .setPosition((rover.x - left) * z, base - (rover.y + 34) * z)
      .setDisplaySize(430 * z, 210 * z)
      .setAlpha(0.45 * aura.power);
    for (const { image, x, delay, speed } of flakes) {
      const fall = kind === 'descent' && time ? age - 14 - delay : -1;
      const u = fall * speed;
      image.setVisible(u > 0 && u < 1);
      if (!image.visible) continue;
      const size = h * (0.008 + 0.012 * ((x * 7) % 1));
      image
        .setPosition((x + 0.04 * Math.sin(fall * 1.1 + x * 40)) * w, h * (0.1 + u * 0.75))
        .setDisplaySize(size * (0.5 + 0.5 * Math.abs(Math.cos(fall * 2.3 + x * 9))), size)
        .setAlpha(Math.sin(Math.PI * u) ** 0.6 * presence);
    }
  }
  return { shine, draw };
}
