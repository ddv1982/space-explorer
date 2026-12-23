import Phaser from 'phaser';
import { goes, hangs, looks, nightMoth, rises } from '@/config/wonders/nightMoth';
import { PARTICLE, PARTICLE_ATLAS } from '@/systems/effects/particleTextureFactory';
import type { Rover } from '@/systems/exploration/rover';
import type { Visitor } from '@/systems/exploration/visitor';
import { ease } from '@/systems/flight/passage';
import type { Light } from '../light';

// Lit walls in each painting where it can sit: from the left, from the top, and how far their light reaches.
// The first is the largest window.
const perches = [
  [
    [0.4925, 0.4, 0.07],
    [0.0875, 0.345, 0.07],
    [0.24, 0.29, 0.06],
    [0.31, 0.43, 0.065],
    [0.6185, 0.42, 0.05],
    [0.75, 0.355, 0.06],
    [0.883, 0.345, 0.08],
  ],
  [
    [0.53, 0.295, 0.08],
    [0.1225, 0.445, 0.07],
    [0.2, 0.49, 0.05],
    [0.26, 0.36, 0.05],
    [0.445, 0.365, 0.055],
    [0.618, 0.425, 0.065],
    [0.695, 0.435, 0.05],
    [0.815, 0.5, 0.05],
    [0.883, 0.46, 0.07],
  ],
  [
    [0.5, 0.355, 0.12],
    [0.059, 0.24, 0.075],
    [0.11, 0.465, 0.075],
    [0.2345, 0.33, 0.05],
    [0.316, 0.33, 0.065],
    [0.3515, 0.465, 0.075],
    [0.5935, 0.405, 0.07],
    [0.715, 0.51, 0.05],
    [0.906, 0.395, 0.07],
  ],
];
// The corners of its outline with the wings spread: sideways, up, and how much a stroke lifts them.
const corners = [
  [0.23, 0.57, 0],
  [0.8, 0.57, 0.7],
  [0.98, 0.56, 1],
  [0.98, 0.48, 1],
  [0.9, 0.27, 0.85],
  [0.8, 0.1, 0.7],
  [0.68, -0.3, 0.55],
  [0.5, -0.8, 0.3],
];
// The second of each appearance that Still shows.
const pictures = { ripple: 4.6, gaze: 16, descent: 24, greeting: 8 };
const mix = (a: number, b: number, u: number) => a + (b - a) * u;

export function livingWindows(scene: Phaser.Scene, rover: Rover, visitor: Visitor) {
  const frame = [1, 720, 0, 0],
    mood = [0, 0, 0, 0],
    home = [0, 0, 0.1, 0],
    body = [0, 0, 1, 0],
    pose = [0, 1, 1, 1],
    wing = [1, 0, 0, 0],
    flap = [0, 0, 0, 0],
    swarm = [0, 0, 0, 0],
    // A shader keeps the array itself, so each layer has one of its own.
    seen = [
      [0, 0, 0, 0],
      [0, 2, 0, 0],
    ];
  // Built while the ship is still landing, so its program is ready long before it is needed.
  const layer = (depth: number) =>
    scene.add
      .shader({ name: 'NightMoth', fragmentSource: nightMoth, initialUniforms: { uAir: 0, uDome: 1 } }, -2, -2, 1, 1, [
        'surface-air',
        'surface-sky-light',
      ])
      .setDepth(depth);
  // Beside you it hangs in front of the hills and behind the rover, so that no hill cuts through it.
  const close = layer(2.7).setVisible(false);
  // In front of the sky, behind the hills beside the road.
  const far = layer(-1.5);
  const parts = [far, close];
  const warmth = scene.add
    .image(0, 0, PARTICLE_ATLAS, PARTICLE.glow)
    .setBlendMode(Phaser.BlendModes.ADD)
    .setTint(0xc9a2ff)
    .setDepth(6.9)
    .setVisible(false);
  let cold = true,
    place = 0,
    // Where it comes beside you, as a part of the width. It does not follow your turns after that.
    berth = 0,
    // Where on the screen it left its window, as a part of the width. From there it flies free of the painting.
    start = 0,
    // The window that it left to come to you.
    from = 0,
    way = 1,
    // Where in which painting it sits. It chooses once.
    perch = perches[0][0],
    region = 0,
    // How far it moved over on that wall to be whole in the picture.
    aside = 0,
    // Where the buttons end, from the middle of the screen.
    roof = 0,
    // The window for which it chose its place.
    shape = '',
    // How much of it is there while it changes places.
    there = 1,
    fresh: typeof visitor.kind;

  /**
   * Beats its wings: where in the beat, how far, how much it leans over, how much it turns aside, and how high it
   * holds its wings.
   */
  function fly(beat: number, reach: number, lean: number, turn = 0.35 * lean, raised = 0) {
    const swing = raised + reach * Math.sin(beat);
    pose[0] = Math.sin(lean);
    pose[1] = Math.cos(lean);
    // It turns a little towards the side it leans to, so one wing looks shorter.
    pose[2] = Math.cos(swing + turn);
    pose[3] = Math.cos(swing - turn);
    flap[0] = 0.28 * Math.sin(swing);
    flap[1] = 0.1 * reach * Math.sin(beat - 1.3);
    flap[3] = -0.35 * lean;
    seen[0][2] = seen[1][2] = 0.32 * turn;
  }

  /**
   * Keeps all of it in the picture and below the buttons, however far its wings go in this beat.
   */
  function keep(aspect: number, roof: number, raised: number, reach: number) {
    const size = body[2],
      strokes = [raised + reach, raised - reach].map((swing) => 0.28 * Math.sin(Math.min(Math.PI / 2, swing)));
    let left = 0,
      right = 0,
      top = 0;
    for (const [wide, high, lift] of corners)
      for (const x of [-wide, wide]) {
        // What is turned to you is nearer, and larger.
        const near = size / (1 - seen[0][2] * x);
        for (const stroke of strokes) {
          const y = high + lift * stroke,
            across = near * (x * pose[1] + y * pose[0]);
          left = Math.max(left, -across);
          right = Math.max(right, across);
          top = Math.max(top, near * (y * pose[1] - x * pose[0]));
        }
      }
    const least = left - 0.5 * aspect,
      most = 0.5 * aspect - right;
    body[0] = least > most ? 0.5 * (least + most) : Math.max(least, Math.min(most, body[0]));
    body[1] = Math.min(body[1], roof - top);
  }
  /** Where a place in the painting is on the screen. */
  function look([x, y, wide]: number[], view: number[], aspect: number) {
    home[0] = ((x - view[2]) / view[0] - 0.5) * aspect;
    home[1] = 0.5 - (y - (1 - view[1] - view[3])) / view[1];
    home[2] = Math.min(wide / view[1], 0.38 * aspect);
  }
  /** How much of it would be out of sight there. */
  function hidden(spot: number[], view: number[], aspect: number) {
    look(spot, view, aspect);
    const size = 1.25 * home[2];
    return (
      Math.max(0, Math.abs(home[0]) + size - 0.5 * aspect) +
      // It can sit a little lower on the same wall.
      0.2 * Math.max(0, home[1] + 0.75 * size - roof) +
      Math.max(0, -0.1 - home[1])
    );
  }
  /** The largest window when you can see all of it, else the lit wall that is best in sight, a little ahead of you. */
  function choose({ view, weight }: Light, aspect: number) {
    let best = Infinity;
    perches.forEach((painting, index) =>
      painting.forEach((spot, i) => {
        const out = hidden(spot, view, aspect);
        const far = Math.abs(home[0] - 0.2 * way * aspect) / aspect;
        const cost = 9 * (1 - weight(index, spot[0])) + 20 * out + far + (i ? 1 : 0);
        if (cost < best) {
          best = cost;
          perch = spot;
          region = index;
        }
      })
    );
    look(perch, view, aspect);
    const size = 1.25 * home[2],
      room = Math.max(0, 0.5 * aspect - 1.05 * size);
    aside = Math.max(-room, Math.min(room, home[0])) - home[0];
  }

  /** Whether a part of it is outside the picture where it sits. */
  function cut(view: number[], aspect: number) {
    look(perch, view, aspect);
    return Math.abs(home[0] + aside) + 1.25 * home[2] > 0.5 * aspect + 0.02 || home[1] < -0.15;
  }
  /** Whether it would sit better elsewhere. */
  function better(sky: Light, aspect: number) {
    const was = [perch, region, aside] as const;
    choose(sky, aspect);
    const other = perch !== was[0] || Math.abs(aside - was[2]) > 0.02;
    [perch, region, aside] = was;
    return other;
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
    // In Still it stays where it came, however you steer.
    const comes = fresh !== kind;
    const begins = comes || frame[0] !== aspect || frame[1] !== h;
    if (!still || begins) place = (((rover.x - left) * z) / w - 0.5) * aspect;
    if (comes || (still && begins) || age < 2) berth = place / aspect;
    if (comes) way = rover.direction;
    // A screen that you turn is another picture. A window that changes a little is not.
    const turned = comes || Math.abs(aspect / frame[0] - 1) > 0.1,
      past = Math.max(0, time - frame[2]);
    // Two rows of buttons where hud.css stacks them, else one. When that changes, it glides to its new place.
    const under = 0.5 - (w <= 840 && h >= 480 ? 136 : 80) / h;
    roof = turned || still ? under : mix(under, roof, Math.exp(-5 * past));
    // When you drag the window, it may not fit in its place any more, or its place may be gone. Then it fades, chooses a new one unseen, and comes back.
    const lost =
      kind === 'gaze' &&
      shape !== `${w} ${h}` &&
      (weight(region, perch[0]) < 0.5 || cut(view, aspect)) &&
      better(sky, aspect);
    const anew = turned || (lost && (still || !there));
    there = turned || still ? 1 : Math.max(0, Math.min(1, there + (lost && !anew ? -2 : 2) * past));
    if (anew) shape = `${w} ${h}`;
    // It keeps to its wall. You first see it fly in second 2, so until then it can still come from another window, when
    // you drove past this one.
    const free = kind === 'descent' ? age < 2 : anew;
    if (comes || (free && (hidden(perch, view, aspect) > 0.02 || weight(region, perch[0]) < 0.5))) choose(sky, aspect);
    fresh = kind;
    frame[0] = aspect;
    frame[1] = h;
    frame[2] = time;
    frame[3] = day;
    look(perch, view, aspect);
    if (comes || (still && begins) || age < 2) start = home[0] / aspect;
    // In Still the painting may move on, but the meeting stays as it is.
    if (!still || begins || kind !== 'descent') from = home[0];
    home[3] = 0;
    mood.fill(0);
    swarm.fill(0);
    swarm[3] = roof;
    body[3] = wing[1] = wing[2] = flap[2] = flap[3] = 0;
    let light = 0,
      nigh = false,
      middle = home[0];
    if (kind === 'ripple') {
      // A shade goes over the city, and one window after the other goes on again behind it.
      middle = mood[1] = way * mix(-0.7, 0.8, age / 10) * aspect;
      mood[2] = ease((age - 0.3) / 1.5) * ease((10 - age) / 2);
      mood[3] = way * 0.9 * mood[2];
      light = 0.1 * mood[2];
    } else if (kind === 'gaze') {
      // The great window is dark, because something sits on it. Then it opens its wings.
      // It goes when its wall goes, where one painting gives way to the next.
      const here = ease((age - 0.5) / 4) * ease((27.5 - age) / 4) * ease(2 * weight(region, perch[0])) * ease(there);
      const open = ease((age - 9.5) / 3.5) * ease((23.5 - age) / 3);
      const breath = still ? 0 : 0.05 * Math.sin(age * 1.5) * open;
      fly(0, 0, 0);
      body[0] = home[0] + aside;
      body[2] = 1.25 * home[2];
      // Closed, it hangs below its shoulders, right over the glass. It can sit a little lower on the same wall.
      body[1] = Math.min(home[1] + 0.3 * home[2] * (1 - open), roof - 0.75 * body[2]);
      body[3] = here;
      wing[0] = open - Math.abs(breath);
      wing[1] = 0.1 * here + 0.85 * open;
      wing[2] = ease((age - 12) / 1.6) * ease((22 - age) / 2);
      wing[3] = 0.05 + 0.08 * day;
      home[3] = here * (1 - 0.4 * open);
      mood[0] = (0.4 - 0.2 * day) * here;
      light = 0.22 * open * here;
    } else if (kind) {
      const near = kind === 'descent';
      if (near) {
        const size = Math.min(0.4, 0.43 * (aspect - 0.02), (roof + 0.2) / 1.87);
        const come = ease((age - 2.5) / (hangs - 2.5)),
          away = ease((age - goes) / 9);
        // The wing that is turned to you reaches further than the other.
        const beside =
          way *
          Math.max(
            0.9 * size - 0.5 * aspect,
            Math.min(0.5 * aspect - 1.4 * size, berth * aspect * way + 0.3 * Math.min(1, aspect))
          );
        const high = roof - 0.87 * size;
        const beat = still ? 0 : age * 3.1;
        // It comes round in a wide bend, as a moth comes to a lamp.
        const bend = Math.sin(Math.PI * come);
        const calm = ease((age - hangs + 1) / 3) * ease((goes + 2 - age) / 2);
        const reach = still ? 0.12 : mix(1.05, 0.3, calm);
        // It never hangs quite straight.
        const drift = still ? 0.8 : Math.sin(age * 0.55);
        fly(
          beat,
          reach,
          way * (0.44 * bend * (1 - come) + 0.96 * away * (1 - away) + 0.05 * come * (1.4 + drift)),
          way * (0.4 * bend * (1 - come) + (0.5 + 0.12 * drift) * come * (1 - 0.6 * away)),
          0.34 * calm
        );
        nigh = come > 0.2;
        body[0] = mix(mix(start * aspect, beside, come) + way * 0.2 * Math.min(1, aspect) * bend, 0.3 * home[0], away);
        // Each stroke lifts it a little.
        body[1] = mix(mix(home[1], high, come) + 0.07 * bend, 0.62, away) + 0.022 * reach * Math.cos(beat);
        body[2] = mix(mix(0.05, size, come ** 1.6), 0.09, away);
        keep(aspect, roof, 0.34 * calm, reach);
        body[3] = ease((age - 2) / 2) * ease((goes + 8 - age) / 2.5);
        wing[0] = 1;
        wing[2] = 0.25 + 0.75 * ease((age - looks) / 2.4);
        wing[3] = 0.3 * (1 - come) + 0.3 * away;
        flap[2] = come * (1 - away);
        mood[0] = ease(age / 5) * ease((37.5 - age) / 6);
        // The small ones come out of the windows and follow it.
        swarm[0] = ease((age - rises) / 3) * ease((37.5 - age) / 3);
        swarm[1] = Math.max(0, age - rises) * 0.085;
        swarm[2] = mix(0.5 * (from + body[0]), body[0], ease((age - rises) / 8));
        // The windows go out while it is with you, and on again when it leaves.
        const back = (age - goes - 1) / 7;
        mood[1] = way * mix(-0.8, 0.9, Math.max(0, back)) * aspect;
        mood[3] = way * 1.1 * ease(back * 6) * ease((1 - back) * 6);
        light = ease((age - hangs) / 4) * ease((goes + 5 - age) / 5);
      } else {
        // Far away it crosses the sky.
        const lean = way * 1.05;
        fly(still ? 0.6 : age * 4.2, 0.75, lean);
        body[0] = way * mix(-0.36, 0.36, age / 16) * aspect;
        body[1] = Math.min(roof - 0.1, 0.3) - 0.05 * Math.sin((age / 16) * Math.PI) + 0.006 * Math.cos(age * 4.2);
        body[2] = Math.min(0.085, 0.16 * aspect);
        body[3] = ease(age / 3) * ease((15.6 - age) / 3);
        wing[0] = 1;
        wing[2] = 1;
        wing[3] = 0.12;
        light = 0.12 * body[3];
      }
      middle = body[0];
    }
    const shown = show > 0.002;
    close.setVisible(shown && nigh);
    far.setVisible(shown || cold);
    aura.x = Math.max(0, Math.min(1, 0.5 + middle / aspect));
    aura.hush = visitor.hush;
    aura.power = Math.min(1, 0.7 * light) * show;
    if (!shown && !cold) return;
    seen[0][0] = seen[1][0] = show;
    seen[0][1] = Number(nigh);
    seen[0][3] = seen[1][3] = Math.max(-1, Math.min(1, 3 * (from - body[0])));
    parts.forEach((part, i) =>
      part
        .setUniform('uView', view)
        .setUniform('uFrame', frame)
        .setUniform('uMood', mood)
        .setUniform('uHome', home)
        .setUniform('uMoth', body)
        .setUniform('uPose', pose)
        .setUniform('uWing', wing)
        .setUniform('uFlap', flap)
        .setUniform('uSwarm', swarm)
        .setUniform('uShow', seen[i])
    );
  }
  function draw(left: number, base: number, z: number, { aura }: Light) {
    const { width: w, height: h } = scene.scale;
    if (!cold) for (const part of parts) part.setPosition(w / 2, h / 2).setScale(w, h);
    cold = false;
    warmth
      .setVisible(aura.power > 0.01)
      .setPosition((rover.x - left) * z, base - (rover.y + 34) * z)
      .setDisplaySize(430 * z, 210 * z)
      .setAlpha(0.4 * aura.power);
  }
  return { shine, draw };
}
