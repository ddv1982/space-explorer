import Phaser from 'phaser';
import { answers, bows, crystalStag, leaves } from '@/config/wonders/crystalStag';
import { PARTICLE, PARTICLE_ATLAS } from '@/systems/effects/particleTextureFactory';
import type { Rover } from '@/systems/exploration/rover';
import type { Visitor } from '@/systems/exploration/visitor';
import { framed } from '@/systems/exploration/framing';
import { berth as padOffset } from '@/systems/exploration/landing';
import { offsetTo } from '@/systems/exploration/survey';
import { ease } from '@/systems/flight/passage';
import type { Light } from '../light';
import { skyline } from '../terrainMesh';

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
  stand = 0.78;
const stride = (2 * reach) / stand;

/**
 * Poses the four legs. `gone` is how far the animal has walked from the place where it stops: there, and only
 * there, all four hooves are on the ground, so nothing has to slide into place.
 */
function pace(legs: number[][], gone: number) {
  for (let i = 0; i < 4; i++) {
    const hind = i % 2,
      far = i > 1 ? 1 : 0;
    const u = (((gone / stride + 0.015 + 0.5 * far + 0.25 * (1 - hind)) % 1) + 1) % 1;
    const swing = u < stand ? 0 : (u - stand) / (1 - stand);
    const step = u < stand ? reach - (2 * reach * u) / stand : mix(-reach, reach, ease(swing));
    const hx = hind ? -0.2 : 0.23,
      hy = hind ? -0.2 : -0.06;
    const fx = hx + (hind ? -0.06 : 0.01) + step,
      fy = -0.68 + 0.085 * Math.sin(Math.PI * swing) ** 1.4;
    // Two bones; the front knee bends forward, the hock backward.
    const upper = hind ? 0.255 : 0.335,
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
/**
 * The height of the ground that an animal stands on, `ahead` of the rover. It stands behind the lowest road between
 * its hooves, and beside you never higher than the road under the rover. The camera rises with the road, so the ground bobs in the
 * picture while you drive. The animal looks ahead instead: it goes down gently before a dip comes and up gently after
 * it, so it neither bobs nor hangs in the air.
 */
function footing(
  rover: Rover,
  ahead: number,
  size: number,
  slope: number,
  drives: number,
  /** The highest ground that you see at each place along the road. */
  top: (x: number) => number,
  far: boolean,
  /** It may stand higher than you. */
  free: boolean
) {
  // Round its hooves the road counts fully, and what is further away counts little by little.
  const half = 0.44 * size,
    // One far away crosses the picture slowly, so it can follow each slope.
    steep = far ? 0.9 : 0.35,
    under = (off: number) => steep * Math.max(0, Math.abs(off) - half);
  let feet = Infinity,
    crest = -Infinity,
    // How far the bank rises above the road, from all of this ground together: at one single place it can jump.
    bank = 0;
  for (let i = -9; i <= 9; i++) {
    const off = 0.11 * i * size;
    const x = rover.x + ahead + off,
      y = top(x);
    bank += (y - rover.surface(x)) * 0.05 * (1 + Math.cos((Math.PI * i) / 10));
    feet = Math.min(feet, y + under(off));
    crest = Math.max(crest, y - under(off));
  }
  const road = free ? feet : Math.min(rover.surface(rover.x), feet),
    // Its head and neck always show above the road in front of it.
    least = Math.min(feet, crest - 0.85 * size);
  // While you stand still it stands right on the ground.
  if (!drives) return Math.max(least, road);
  const here = framed(rover, rover.x),
    reach = 1500,
    step = 20,
    reaches = half + 400;
  // Always the same places on the road, so nothing jumps when one of them comes near.
  const first = Math.floor((rover.x - reach + Math.min(0, ahead - reaches)) / step),
    last = Math.ceil((rover.x + reach + Math.max(0, ahead + reaches)) / step);
  const heights: number[] = [];
  // Further on the bank is about as high as it is here.
  for (let i = first; i <= last; i++) heights.push(rover.surface(i * step) + bank);
  // The lowest that each place gets from all places round it, in one sweep each way.
  const dips = [...heights];
  for (let i = 1; i < dips.length; i++) dips[i] = Math.min(dips[i], dips[i - 1] + steep * step);
  for (let i = dips.length - 2; i >= 0; i--) dips[i] = Math.min(dips[i], dips[i + 1] + steep * step);
  let ground = road;
  for (let i = 2 * Math.ceil((rover.x - reach) / step / 2); i * step <= rover.x + reach; i += 2) {
    const x = i * step,
      off = Math.abs(x - rover.x);
    let low = free ? Infinity : heights[i - first] - bank;
    const from = Math.floor((x + ahead - half) / step),
      to = Math.ceil((x + ahead + half) / step);
    for (let k = from; k <= to; k++)
      low = Math.min(low, (k === from || k === to ? dips : heights)[k - first] + under(k * step - x - ahead));
    ground = Math.min(ground, low - framed(rover, x) + here + slope * off + 0.4 * Math.max(0, off - reach + 400));
  }
  return Math.max(least, road + (ground - road) * drives);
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
    // Where it comes beside you, as a part of the width. It does not follow your turns after it has set out.
    berth = 0,
    // It walks the way you were driving when it came.
    way = 1,
    level = -0.17,
    foot = 0,
    // The same for the ground under its young.
    nest = -0.17,
    shown = 0,
    poolX = 0,
    poolY = 0,
    poolZ = 1,
    renew = true,
    // Whether you drive (1) or stand still (0). It takes three seconds to change.
    roams = 0,
    begun = true,
    was = 0,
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
    begun ||= begins;
    if (renew) place = (((rover.x - left) * z) / w - 0.5) * aspect;
    if (fresh !== kind || (still && begins) || age < 2.4) berth = place / aspect;
    if (fresh !== kind) {
      // The calf would disappear behind the parked ship. Walk in from the other side.
      const ship = offsetTo(rover.x, rover.landing) - padOffset;
      way = kind === 'descent' && Math.abs(ship) < 510 ? Math.sign(ship) || 1 : rover.direction;
    }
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
    // The antlers stay below the buttons when it bows: two rows where hud.css stacks them, else one.
    const open = 0.67 - (w <= 840 && h >= 480 ? 136 : 80) / h;
    const whole = Math.max(0.05, Math.min(0.365, 0.64 * (aspect - 0.03), open / 1.45));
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
        nod(mix(2, 0.3, wake) + breath * wake);
        stag[2] = size;
        // It stands ahead of you, with its face to you.
        stag[3] = -way;
        stag[0] = way * Math.min(0.3 * aspect, 0.5 * aspect - 0.55 * size);
        foot = -0.01;
        pace(legs, 0);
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
          Math.min(berth * aspect * way - 0.68 * size, 0.5 * aspect - 1.03 * size)
        );
        const from = Math.max(-0.5 * aspect - 0.85 * size, goal - 2.7 * size);
        const come = (goal - from) * walk((age - 2.5) / 13),
          go = 2.4 * size * walk((age - leaves) / 13);
        // Measured from where it stops.
        const gone = (from + come - goal + go) / size;
        pace(legs, gone);
        const bow = ease((age - bows + 1.6) / 2.6) * ease((leaves - 1 - age) / 3);
        const trust = visitor.gesture(still);
        nod(bow * (1 + 0.65 * Math.min(0, trust)) + breath + 0.05 * Math.sin((gone / stride) * Math.PI * 4));
        stag[0] = way * (from + come + go);
        stag[2] = size;
        foot = -0.02;
        mood[0] = ease((age - 0.5) / 5) * ease((39 - age) / 6);
        mood[3] = 1;
        glow[3] = ease((age - 2.5) / 5) * ease((38.6 - age) / 6);
        // Its antlers ring when it bows, once more when its young has sung, and then they go out.
        const ring = ease((age - bows) / 3.2);
        glow[0] =
          (0.22 + 0.85 * ring * (still ? 0.8 : 0.8 + 0.2 * Math.sin(age * 1.9))) *
          glow[3] *
          (1 - 0.75 * ease((age - 31) / 2.5));
        glow[1] = 0.3 + 0.7 * ring;
        glow[2] = ease((age - 13) / 2) * glow[3];
        // The young one comes out of the mist behind it and stands before its legs.
        const out = walk((age - answers + 4) / 4.5) * (1 + 0.23 * trust + 0.52 * Math.min(0, trust));
        const small = 0.5 * size;
        pace(calf, (0.88 * size * (out - 1) + go) / small);
        young[0] = way * (from + come + go + size * mix(-0.9, -0.02, out));
        young[1] = small;
        young[2] = ease((age - answers + 4) / 2);
        young[3] = still ? 1 : 0.55 + 0.45 * ease((age - answers + 0.3) / 0.8) - 0.3 * bump((age - leaves + 3) / 2);
        near = ring * ease((leaves + 6 - age) / 6);
        // The light leaves the antlers and runs through the valley as a last tone.
        mood[1] = 0.8 * bump((age - 32) / 6);
        mood[2] = way * mix(-0.6, 0.6, (age - 32) / 6) * aspect;
      } else {
        // Far away the two of them walk along the ridge.
        const size = Math.min(0.1, 0.15 * aspect);
        const gone = 0.13 * age;
        pace(legs, gone);
        pace(calf, gone / 0.5 + 0.2);
        nod(0.1 + breath);
        stag[0] = way * (0.2 * aspect + size * (gone - 0.5));
        stag[2] = size;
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
      // Where most of the light is: in the antlers, or in the valley.
      const lit = glow[0] * glow[3],
        tone = 1.2 * mood[1];
      middle = (lit * (stag[0] + stag[3] * stag[2] * 0.4) + tone * mood[2]) / (lit + tone + 1e-6);
    }
    shown = show;
    beast.setVisible(show > 0.002 || cold);
    aura.x = Math.max(0, Math.min(1, 0.5 + middle / aspect));
    aura.hush = visitor.hush;
    aura.power = Math.min(1, 0.8 * near) * show;
    if (show <= 0.002 && !cold) return;
    beast
      .setUniform('uView', view)
      .setUniform('uFrame', frame)
      .setUniform('uMood', mood)
      .setUniform('uHead', head)
      .setUniform('uGlow', glow)
      .setUniform('uYoung', young);
    for (let i = 0; i < 4; i++) beast.setUniform(knees[i], legs[i]).setUniform(calves[i], calf[i]);
  }
  function draw(left: number, base: number, z: number, { aura }: Light, deep: boolean) {
    const { width: w, height: h } = scene.scale;
    if (!visitor.kind) begun = true;
    else if (renew) {
      const drives = Math.abs(rover.speed) > 20 ? 1 : 0,
        turn = Math.max(0, frame[2] - was) / 3;
      roams = begun ? drives : Math.max(roams - turn, Math.min(roams + turn, drives));
      begun = false;
      const far = visitor.kind === 'greeting';
      const at = left - rover.x + w / 2 / z;
      const top = deep ? skyline(rover, left, base, z, w, h) : (x: number) => rover.surface(x);
      const height = (x: number, size: number, slope: number, free: boolean) => {
        const ahead = at + (x * h) / z,
          wide = (size * h) / z;
        const ground = footing(rover, ahead, wide, slope, frame[2] ? ease(roams) : 0, top, far, free);
        return 0.5 - (base - ground * z) / h;
      };
      level = height(stag[0], stag[2], far ? 0.15 : 0.08, far);
      // A small one would be lost behind the hills, so it follows the road more closely.
      nest = height(young[0], young[1], far ? 0.15 : 0.3, true);
      poolX = (rover.x - left) * z;
      poolY = base - (rover.y + 30) * z;
      poolZ = z;
    }
    stag[1] = level + foot;
    was = frame[2];
    beast.setUniform('uStag', stag).setUniform('uShow', [shown, nest + foot]);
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
