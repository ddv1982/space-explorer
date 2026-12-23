import Phaser from 'phaser';
import { lightSwallow, SWALLOW_HEIGHT, SWALLOW_WIDTH } from '@/config/lightSwallow';
import { getVisualQualityProfile } from '@/config/visualQuality';
import { PARTICLE, PARTICLE_ATLAS } from '@/systems/effects/particleTextureFactory';
import type { Rover } from '@/systems/exploration/rover';
import { overhead, type Visitor } from '@/systems/exploration/visitor';
import { ease } from '@/systems/flight/passage';
import type { Light } from './light';

// Time, place in the frame, width of the wings and how far they have opened.
type Key = [age: number, x: number, y: number, width: number, open: number, power: number];
const arrival: Key[] = [
  [3.5, 0.7, 0.2, 0.05, 0, 0],
  [6.5, 0.69, 0.19, 0.12, 0.25, 0.75],
  [10, 0.6, 0.23, 0.26, 0.8, 0.9],
  [15, 0.5, 0.31, 0.72, 1, 1],
  [19.5, 0.49, 0.29, 1.04, 1, 1],
  [overhead, 0.48, -0.08, 1.9, 1, 0.9],
  [27, 0.47, -0.62, 2.7, 1, 0],
];
const passing: Key[] = [
  [0, 1.08, 0.3, 0.15, 1, 0],
  [3, 0.86, 0.23, 0.17, 1, 0.75],
  [8, 0.5, 0.16, 0.2, 1, 0.9],
  [12, 0.2, 0.19, 0.17, 1, 0.7],
  [15, -0.08, 0.13, 0.13, 1, 0],
];

/** A smooth path through the keys, without a stop at any of them. */
function follow(keys: Key[], age: number): number[] | undefined {
  const last = keys.length - 1;
  if (age <= keys[0][0] || age >= keys[last][0]) return;
  let i = 0;
  while (keys[i + 1][0] < age) i++;
  const at = (n: number) => keys[Math.max(0, Math.min(last, n))];
  const [a, b] = [at(i), at(i + 1)];
  const u = (age - a[0]) / (b[0] - a[0]);
  const slope = (n: number, k: number) => {
    const [before, after] = [at(n - 1), at(n + 1)];
    return ((after[k] - before[k]) / (after[0] - before[0])) * (b[0] - a[0]);
  };
  return [1, 2, 3, 4, 5].map((k) => {
    const u2 = u * u,
      u3 = u2 * u;
    return (
      (2 * u3 - 3 * u2 + 1) * a[k] +
      (u3 - 2 * u2 + u) * slope(i, k) +
      (3 * u2 - 2 * u3) * b[k] +
      (u3 - u2) * slope(i + 1, k)
    );
  });
}

/** Everything the pilot sees of the swallow. The painted ribbons it is made of answer in the sky shader. */
export function livingAurora(scene: Phaser.Scene, rover: Rover, visitor: Visitor) {
  const low = getVisualQualityProfile().tier === 'low';
  const detail = low ? 0.5 : 1;
  const pose = [0, 0, 0, 0];
  // Built while the ship is still landing, so its program is ready long before it is needed.
  const figure = scene.add
    .shader(
      { name: 'LightSwallow', fragmentSource: lightSwallow, initialUniforms: { uAir: 0, uPose: pose } },
      0,
      0,
      SWALLOW_WIDTH * detail,
      SWALLOW_HEIGHT * detail,
      ['surface-air']
    )
    .setRenderToTexture('surface-swallow')
    .setVisible(false);
  const light = (depth: number) =>
    scene.add
      .image(0, 0, 'surface-swallow')
      .setBlendMode(Phaser.BlendModes.ADD)
      .setOrigin(0.5, 0.44)
      .setDepth(depth)
      .setVisible(false);
  const body = light(-3.4),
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
  const feathers = Array.from({ length: low ? 12 : 34 }, (_, i) => ({
    image: glow(i % 3 ? 5.2 : 8.6, i % 4 === 0 ? 0xd9c6ff : i % 2 ? 0x8dffd9 : 0xe8fff6),
    x: (i * 0.618) % 1,
    delay: ((i * 0.377) % 1) * 4.5,
    speed: 0.075 + 0.06 * ((i * 0.271) % 1),
  }));
  const alive = [0, 0, 0, 0];
  let stroke = 0,
    then = 0;
  return (left: number, base: number, z: number, sky: Light) => {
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
      attention = 1.5 * ease(age / 3) * ease((7.5 - age) / 3.5);
    }
    const drain = kind === 'descent' ? ease(age / 6.5) * ease((33 - age) / 6) * presence : 0;
    alive[0] = view[2] + view[0] * look;
    alive[1] = Math.max(0, attention) * presence;
    alive[2] = drain;
    alive[3] = visitor.met ? 0.5 + (kind === 'descent' ? ease((age - overhead) / 6) * ease((34 - age) / 4) : 0) : 0;
    sky.awaken(alive);

    const path = kind === 'descent' ? arrival : kind === 'greeting' ? passing : undefined;
    // Still keeps the composition and leaves out the flight.
    const key = path && (still ? follow(path, kind === 'descent' ? 15 : 8) : follow(path, age));
    let power = key ? Math.max(0, Math.min(1, key[4])) * presence : 0;
    if (still && key) power *= ease(age / 3) * ease(((kind === 'descent' ? 28 : 15) - age) / 3);
    const visible = power > 0.002;
    figure.setVisible(visible);
    body.setVisible(visible);
    let near = 0,
      x = look;
    if (key && visible) {
      const y = key[1],
        size = key[2];
      x = key[0];
      // Wide screens show the whole wing. A tall one lets the tips run past its sides.
      const width = Math.min(w * 1.08, h * 1.75) * size * (w < h ? 1.5 : 1);
      near = Math.min(1, size) * power;
      // Large wings beat slowly. It glides between the strokes.
      stroke += dt * (2.9 - 1.75 * Math.min(1, size));
      const beat = Math.sin(stroke);
      pose[0] = time;
      pose[1] = still ? 0.35 : beat * (0.62 + 0.38 * beat * beat) + 0.12;
      pose[2] = key[3];
      pose[3] = Math.min(1, size);
      figure.setUniform('uPose', pose);
      const height = (width * SWALLOW_HEIGHT) / SWALLOW_WIDTH;
      const bank = kind === 'greeting' ? -0.12 : 0.05 * Math.sin(age * 0.5);
      const drift = (visitor.trail * z * 0.1 * near) / w;
      body
        .setPosition((x + drift) * w, y * h - pose[1] * height * 0.025)
        .setDisplaySize(width, height)
        .setRotation(bank)
        .setAlpha(power);
      // The bay under it is a mirror. The road covers the near end of it.
      const shore = ((view[1] + view[3] - 0.425) * h) / view[1];
      mirror
        .setVisible(!low && y * h < shore)
        .setPosition((x + drift) * w, shore + (shore - y * h) * 0.62)
        .setDisplaySize(width * (1 + 0.012 * Math.sin(time * 2.1)), height * (0.6 + 0.02 * Math.sin(time * 3.1)))
        .setRotation(-bank)
        .setAlpha(0.42 * power * Math.min(1, size * 1.6));
    } else mirror.setVisible(false);

    // Everything else in the frame reads its light from here.
    aura.x = x;
    aura.gaze = alive[1] > 0.05 || visible;
    aura.power = Math.min(1, near + 0.16 * alive[1] * Number(kind === 'gaze'));
    aura.hush = visitor.hush;
    pool
      .setVisible(aura.power > 0.01)
      .setPosition(place * w, base - (rover.y + 34) * z)
      .setDisplaySize(430 * z, 210 * z)
      .setAlpha(0.3 * aura.power);

    for (const feather of feathers) {
      const fall = kind === 'descent' && !still ? age - overhead + 2.4 - feather.delay : -1;
      const u = fall * feather.speed * 1.35;
      feather.image.setVisible(u > 0 && u < 1);
      if (!feather.image.visible) continue;
      const sway = Math.sin(fall * 1.3 + feather.x * 40);
      const size = h * (0.012 + 0.016 * ((feather.x * 7) % 1));
      feather.image
        .setPosition((feather.x + 0.03 * sway) * w, h * (-0.05 + u * 0.98))
        .setDisplaySize(size * (0.6 + 0.4 * Math.abs(sway)), size * 2.1)
        .setRotation(0.7 * sway)
        .setAlpha(0.95 * Math.sin(Math.PI * u) ** 0.6 * presence);
    }
  };
}
