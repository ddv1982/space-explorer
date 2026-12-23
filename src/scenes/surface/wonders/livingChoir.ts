import Phaser from 'phaser';
import { answers, bows, crystalStag, leaves } from '@/config/wonders/crystalStag';
import { PARTICLE, PARTICLE_ATLAS } from '@/systems/effects/particleTextureFactory';
import type { Rover } from '@/systems/exploration/rover';
import type { Visitor } from '@/systems/exploration/visitor';
import { ease } from '@/systems/flight/passage';
import type { Light } from '../light';

// The second of each appearance that Still shows.
const pictures = { ripple: 3.4, gaze: 17, descent: 25, greeting: 8 };
const mix = (a: number, b: number, u: number) => a + (b - a) * u;
const bump = (u: number) => Math.sin(Math.PI * Math.max(0, Math.min(1, u))) ** 2;
/** How far something has gone that starts and stops gently: 0 to 1, with an even walk between. */
const walk = (u: number) => {
  const k = 0.18,
    x = Math.max(0, Math.min(1, u));
  const far = x < k ? (x * x) / (2 * k) : x > 1 - k ? 1 - k - ((1 - x) * (1 - x)) / (2 * k) : x - k / 2;
  return far / (1 - k);
};
/** How far one hoof reaches, and which part of a step it stands still on the ground. */
const reach = 0.155,
  stand = 0.66;
const stride = (2 * reach) / stand;

/** Poses the four legs; `gone` is how far the animal has walked, `on` whether it walks at all. */
function pace(legs: number[][], gone: number, on: number) {
  for (let i = 0; i < 4; i++) {
    const hind = i % 2,
      far = i > 1 ? 1 : 0;
    const u = (((gone / stride + 0.5 * far + 0.25 * (1 - hind)) % 1) + 1) % 1;
    const swing = u < stand ? 0 : (u - stand) / (1 - stand);
    const step = u < stand ? reach - (2 * reach * u) / stand : mix(-reach, reach, ease(swing));
    const rest = (far ? -0.085 : 0.06) * (hind ? -0.8 : 1);
    const lift = 0.085 * Math.sin(Math.PI * swing) ** 1.4 * on;
    const hx = hind ? -0.2 : 0.23,
      hy = hind ? -0.2 : -0.06;
    const fx = hx + (hind ? -0.06 : 0.01) + mix(rest, step, on),
      fy = -0.68 + lift;
    // Two bones; the front knee bends forward, the hock backward.
    const upper = hind ? 0.255 : 0.33,
      lower = hind ? 0.285 : 0.31;
    const dx = fx - hx,
      dy = fy - hy,
      d = Math.min(Math.hypot(dx, dy), (upper + lower) * 0.998);
    const along = (d * d + upper * upper - lower * lower) / (2 * d),
      out = Math.sqrt(Math.max(0, upper * upper - along * along)) * (hind ? -1 : 1);
    const long = Math.hypot(dx, dy);
    const ex = dx / long,
      ey = dy / long;
    legs[i][0] = hx + ex * along - ey * out;
    legs[i][1] = hy + ey * along + ex * out;
    legs[i][2] = hx + ex * d;
    legs[i][3] = hy + ey * d;
  }
}
const four = () => [0, 1, 2, 3].map(() => [0, 0, 0, 0]);

export function livingChoir(scene: Phaser.Scene, rover: Rover, visitor: Visitor) {
  const frame = [1, 720, 0, 0],
    mood = [0, 0, 0, 0],
    stag = [0, 0, 1, 1],
    head = [0.46, 0.38, 1, 0],
    glow = [0, 0, 0, 0],
    young = [0, 1, 0, 1],
    legs = four(),
    calf = four();
  // Built while the ship is still landing, so its program is ready long before it is needed.
  const beast = scene.add
    .shader(
      { name: 'CrystalStag', fragmentSource: crystalStag, initialUniforms: { uAir: 0, uDome: 1 } },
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
    .setTint(0xc79bff)
    .setDepth(6.9)
    .setVisible(false);
  let cold = true,
    place = 0,
    // Where it comes beside you. It does not follow your turns after that.
    berth = 0,
    // It walks the way you were driving when it came.
    way = 1,
    level = -0.17,
    foot = 0,
    poolX = 0,
    poolY = 0,
    poolZ = 1,
    renew = true,
    fresh: typeof visitor.kind;

  /** Holds the head up (0), bows to you (1), or grazes (2). */
  function nod(u: number) {
    const low = Math.min(1, u),
      deep = Math.max(0, u - 1);
    head[0] = mix(mix(0.42, 0.54, low), 0.55, deep);
    head[1] = mix(mix(0.37, 0.19, low), -0.2, deep);
    const angle = mix(mix(-0.12, -0.84, low), -1.1, deep);
    head[2] = Math.cos(angle);
    head[3] = Math.sin(angle);
  }

  function shine(left: number, z: number, sky: Light) {
    const { width: w, height: h } = scene.scale;
    const { kind, age: clock, presence } = visitor;
    const { aura, view, time, day } = sky;
    const still = !time;
    const age = still && kind ? pictures[kind] : clock;
    const rest = kind ? visitor.tempo[kind] - clock : 0;
    const show = kind ? presence * (still ? ease(clock / 3) * ease(rest / 3) : 1) : 0;
    const aspect = w / h;
    // In Still it stays where it came, however you steer.
    const begins = fresh !== kind || frame[0] !== aspect || frame[1] !== h;
    renew = !still || begins;
    if (renew) place = (((rover.x - left) * z) / w - 0.5) * aspect;
    if (begins || age < 3) berth = place;
    if (fresh !== kind) way = rover.direction;
    fresh = kind;
    frame[0] = aspect;
    frame[1] = h;
    frame[2] = time;
    frame[3] = day;
    mood.fill(0);
    glow.fill(0);
    young[2] = 0;
    foot = 0;
    let near = 0,
      middle = 0;
    const breath = still ? 0 : 0.012 * Math.sin(age * 0.9);
    const whole = Math.min(0.365, 0.66 * (aspect - 0.03));
    if (kind === 'ripple') {
      // You drive, and a tone runs away through the crystals. A moment later it comes back.
      const back = age > 5.2;
      const u = back ? (age - 5.6) / 4.4 : (age - 0.8) / 4.2;
      mood[1] = (back ? 1.1 : 0.8) * bump(u);
      mood[2] = way * mix(-0.62, 0.62, back ? 1 - u : u) * aspect;
      middle = mood[2];
      near = 0.12 * mood[1];
    } else if (kind) {
      stag[3] = way;
      if (kind === 'gaze') {
        // Some of the crystals in the mist are not crystals. It lifts its head and looks.
        const size = 0.62 * whole;
        const wake = ease((age - 9.5) / 3.5) * (1 - 0.55 * ease((age - 21) / 4));
        nod(2 * (1 - wake) + breath * wake);
        stag[2] = size;
        // It stands ahead of you, with its face to you.
        stag[3] = -way;
        stag[0] = way * Math.min(0.3 * aspect, 0.5 * aspect - 0.55 * size);
        foot = 0.05;
        pace(legs, 0, 0);
        glow[0] = (0.3 + 0.6 * wake) * ease((age - 1) / 5) * ease((27 - age) / 5);
        glow[1] = 0.35 + 0.65 * wake;
        glow[2] = ease((age - 12) / 1.5) * ease((25 - age) / 2);
        glow[3] = 0.9 * ease((age - 1.5) / 6) * ease((27.5 - age) / 5);
        mood[0] = 0.3 * ease(age / 5) * ease((28 - age) / 5);
        mood[3] = 1.15;
        near = 0.2 * glow[0];
      } else if (kind === 'descent') {
        const size = whole;
        const goal = Math.max(
          0.5 * size - 0.5 * aspect,
          Math.min(berth * way - 0.68 * size, 0.5 * aspect - 0.9 * size)
        );
        const from = Math.max(-0.5 * aspect - 0.85 * size, goal - 3.6 * size);
        const come = (goal - from) * walk((age - 2.5) / 13),
          go = 3.1 * size * walk((age - leaves) / 13);
        const on = ease((age - 2.5) / 1.6) * ease((15.5 - age) / 1.6) + ease((age - leaves) / 1.6);
        const gone = (come + go) / size;
        pace(legs, gone, on);
        const bow = ease((age - bows + 1.6) / 2.6) * ease((leaves - 1 - age) / 3);
        nod(bow + breath + 0.05 * on * Math.sin((gone / stride) * Math.PI * 4));
        stag[0] = way * (from + come + go);
        stag[2] = size;
        foot = -0.02 + (still ? 0 : 0.006 * on * size * Math.sin((gone / stride) * Math.PI * 4));
        mood[0] = ease((age - 0.5) / 5) * ease((39 - age) / 6);
        mood[3] = 1;
        glow[3] = ease((age - 2.5) / 5) * ease((38.6 - age) / 6);
        // Its antlers ring when it bows, once more when its young has sung, and then they go out.
        const ring = ease((age - bows) / 3.2);
        glow[0] = (0.22 + 0.85 * ring * (still ? 0.8 : 0.8 + 0.2 * Math.sin(age * 1.9))) * glow[3];
        glow[1] = 0.3 + 0.7 * ring;
        glow[2] = ease((age - 13) / 2) * glow[3];
        // The young one comes out of the mist behind it and stands before its legs.
        const out = walk((age - answers + 4) / 4.5);
        const small = 0.5 * size;
        pace(
          calf,
          (0.88 * size * out + go) / small,
          Math.max(ease((age - answers + 4) / 0.8) * ease((answers + 0.5 - age) / 0.8), ease((age - leaves) / 1.2))
        );
        young[0] = way * (from + come + go + size * mix(-1, -0.12, out));
        young[1] = small;
        young[2] = ease((age - answers + 4) / 2);
        young[3] = still ? 1 : 0.55 + 0.45 * ease((age - answers + 0.3) / 0.8) - 0.3 * bump((age - leaves + 3) / 2);
        near = ring * ease((leaves + 6 - age) / 6);
        // A last tone runs through the valley when they have gone.
        mood[1] = 0.8 * bump((age - 32) / 6);
        mood[2] = way * mix(-0.6, 0.6, (age - 32) / 6) * aspect;
      } else {
        // Far away the two of them walk along the ridge.
        const size = Math.min(0.1, 0.15 * aspect);
        const gone = 0.13 * age;
        pace(legs, gone, 1);
        pace(calf, gone / 0.5 + 0.2, 1);
        nod(0.1 + breath);
        stag[0] = way * (0.1 * aspect + size * (gone - 0.5));
        stag[2] = size;
        foot = 0.1;
        glow[3] = 0.85 * ease(age / 4) * ease((16.6 - age) / 4);
        glow[0] = (0.35 + 0.5 * bump((age - 6) / 5)) * glow[3];
        glow[1] = 1;
        mood[3] = 1;
        young[0] = way * (way * stag[0] - 0.95 * size);
        young[1] = 0.5 * size;
        young[2] = 1;
        young[3] = 1;
        near = 0.12 * glow[0];
      }
      middle = stag[0] + stag[3] * stag[2] * 0.4;
    }
    const shown = show > 0.002;
    beast.setVisible(shown || cold);
    aura.x = Math.max(0, Math.min(1, 0.5 + middle / aspect));
    aura.hush = visitor.hush;
    aura.power = Math.min(1, 0.8 * near) * show;
    if (!shown && !cold) return;
    beast
      .setUniform('uView', view)
      .setUniform('uFrame', frame)
      .setUniform('uMood', mood)
      .setUniform('uHead', head)
      .setUniform('uGlow', glow)
      .setUniform('uYoung', young)
      .setUniform('uShow', show);
    for (let i = 0; i < 4; i++) beast.setUniform(knees[i], legs[i]).setUniform(calves[i], calf[i]);
  }
  function draw(left: number, base: number, z: number, { aura }: Light) {
    const { width: w, height: h } = scene.scale;
    // The road under the rover.
    if (renew) {
      level = 0.5 - (base - rover.surface(rover.x) * z) / h;
      poolX = (rover.x - left) * z;
      poolY = base - (rover.y + 30) * z;
      poolZ = z;
    }
    stag[1] = level + foot;
    beast.setUniform('uStag', stag);
    if (!cold) beast.setPosition(w / 2, h / 2).setScale(w, h);
    cold = false;
    warmth
      .setVisible(aura.power > 0.01)
      .setPosition(poolX, poolY)
      .setDisplaySize(440 * poolZ, 210 * poolZ)
      .setAlpha(0.45 * aura.power);
  }
  return { shine, draw };
}
const knees = ['uKneeA', 'uKneeB', 'uKneeC', 'uKneeD'] as const;
const calves = ['uCalfA', 'uCalfB', 'uCalfC', 'uCalfD'] as const;
