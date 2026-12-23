import type Phaser from 'phaser';
import type { Rover } from '@/systems/exploration/rover';
import { offsetTo } from '@/systems/exploration/survey';
import { ease } from '@/systems/flight/passage';
import type { Light } from './light';

type Draw = (context: CanvasRenderingContext2D) => void;
function picture(scene: Phaser.Scene, key: string, width: number, height: number, draw: Draw) {
  if (scene.textures.exists(key)) return;
  const canvas = scene.textures.createCanvas(key, width, height);
  if (!canvas) return;
  draw(canvas.context);
  canvas.refresh();
}

/** A char from the cold lake: dark back, silver side, a blush along the belly. It swims to the right. */
const char: Draw = (c) => {
  const body = c.createLinearGradient(0, 8, 0, 40);
  body.addColorStop(0, '#2c5561');
  body.addColorStop(0.26, '#3f6f7a');
  body.addColorStop(0.5, '#9fc6c8');
  body.addColorStop(0.7, '#f2f4ea');
  body.addColorStop(1, '#e8987a');
  c.fillStyle = body;
  c.beginPath();
  c.moveTo(108, 25);
  c.bezierCurveTo(92, 8, 52, 7, 22, 21);
  c.lineTo(4, 8);
  c.quadraticCurveTo(11, 24, 4, 40);
  c.lineTo(22, 27);
  c.bezierCurveTo(52, 42, 92, 40, 108, 25);
  c.fill();
  c.fillStyle = '#35606a';
  c.beginPath();
  c.moveTo(66, 11);
  c.lineTo(52, 2);
  c.lineTo(48, 12);
  c.fill();
  c.fillStyle = '#d98468';
  c.beginPath();
  c.moveTo(76, 35);
  c.lineTo(62, 45);
  c.lineTo(63, 35);
  c.fill();
  c.fillStyle = '#10242b';
  c.beginPath();
  c.arc(96, 21, 2.4, 0, 7);
  c.fill();
};

/** Height of the water in the picture of the seal. */
const neck = 88;
/** The wet head of a young seal, turned a little to the right, in short strokes like the land around it. */
const seal =
  (open: boolean): Draw =>
  (c) => {
    c.beginPath();
    c.moveTo(3, neck);
    c.bezierCurveTo(14, 78, 17, 62, 20, 46);
    c.bezierCurveTo(24, 20, 41, 10, 56, 12);
    c.bezierCurveTo(72, 14, 80, 28, 83, 41);
    c.bezierCurveTo(92, 45, 93, 56, 85, 61);
    c.bezierCurveTo(80, 70, 84, 80, 97, neck);
    c.closePath();
    c.fillStyle = '#263f45';
    c.fill();
    c.save();
    c.clip();
    // Light from the upper left, a cool glow from the water below, and the strokes follow the fur.
    for (let i = 0; i < 620; i++) {
      const x = (i * 61.803) % 100,
        y = 8 + ((i * 38.197) % 82);
      const top = Math.max(0, 1 - Math.hypot(x - 42, (y - 16) * 1.1) / 44);
      const low = Math.max(0, (y - 60) / 30);
      const grain = ((i * 0.754877) % 1) - 0.5;
      const shade = 0.75 + 0.3 * grain + 1.15 * top;
      const [r, g, b] = [52 * shade + 10 * low, 78 * shade + 58 * low, 82 * shade + 60 * low];
      c.strokeStyle = `rgba(${r | 0},${g | 0},${b | 0},.5)`;
      c.lineWidth = 1.6 + 1.4 * ((i * 0.5698) % 1);
      const slope = 0.5 + (x - 50) * 0.012;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + 5 * Math.cos(slope + 0.9), y + 5 * Math.sin(slope + 0.9));
      c.stroke();
    }
    const dab = (x: number, y: number, rx: number, ry: number, colour: string) => {
      c.fillStyle = colour;
      c.beginPath();
      c.ellipse(x, y, rx, ry, 0, 0, 7);
      c.fill();
    };
    // Dark spots, then the muzzle a shade paler than the fur.
    for (const [x, y, r] of [
      [30, 36, 2.6],
      [38, 24, 2],
      [27, 56, 3],
      [33, 72, 3.4],
      [60, 78, 3],
    ])
      dab(x, y, r * 1.4, r, 'rgba(16,30,36,.45)');
    dab(68, 53, 10, 7.5, 'rgba(150,170,160,.35)');
    dab(80, 52, 8, 7, 'rgba(160,180,170,.4)');
    dab(76, 44.5, 5.2, 3.2, '#0d1a1f');
    dab(74.6, 43.4, 1.6, 0.8, 'rgba(210,240,240,.6)');
    if (open) {
      dab(58, 37, 5, 4.6, '#0a1418');
      dab(79, 36, 3.2, 4, '#0a1418');
      dab(56.6, 35.2, 1.3, 1, 'rgba(225,248,250,.85)');
      dab(78.2, 34.5, 0.9, 0.8, 'rgba(225,248,250,.75)');
    } else {
      dab(58, 38, 5, 1, '#0a1418');
      dab(79, 37, 3.2, 0.9, '#0a1418');
    }
    // The wet crown mirrors the sky.
    c.lineCap = 'round';
    c.strokeStyle = 'rgba(206,238,240,.55)';
    c.lineWidth = 2.2;
    c.beginPath();
    c.moveTo(29, 29);
    c.quadraticCurveTo(37, 17, 52, 15.5);
    c.stroke();
    c.lineWidth = 1.2;
    c.beginPath();
    c.moveTo(20, 66);
    c.quadraticCurveTo(23, 54, 24, 46);
    c.stroke();
    c.restore();
  };

/** The water around its neck: a broken bright line, and the dark of its body below. */
const collar: Draw = (c) => {
  for (let i = 0; i < 9; i++) {
    const wide = 46 - 3.6 * i;
    c.fillStyle = `rgba(12,34,42,${0.42 - 0.04 * i})`;
    c.fillRect(64 - wide + 5 * Math.sin(i * 2.4), 13 + i * 3, wide * 2, 1.9);
  }
  c.strokeStyle = 'rgba(224,250,246,.75)';
  c.lineWidth = 1.7;
  for (const [from, to] of [
    [0.1, 1.2],
    [1.5, 2.5],
    [2.75, 3.4],
  ]) {
    c.beginPath();
    c.ellipse(64, 9, 55, 5.5, 0, from, to);
    c.stroke();
  }
};

/** One ring on the water, seen from the shore. */
const ring: Draw = (c) => {
  for (let i = 0; i < 6; i++) {
    c.strokeStyle = `rgba(226,250,246,${0.05 + 0.02 * i})`;
    c.lineWidth = 12 - 2 * i;
    // Brighter on the near side, where it leans towards the light.
    c.beginPath();
    c.ellipse(64, 20, 54, 12, 0, 0, 7);
    c.stroke();
    c.beginPath();
    c.ellipse(64, 20, 54, 12, 0, 0.35, 2.4);
    c.stroke();
  }
};

/** The far shore lies at this height in all three paintings, measured from the top. */
const waterline = 0.56;
/** How much slower the lake slides by than the road. */
const parallax = 0.32;
const leap = 0.95,
  leaps = 3;

/**
 * The lake looks back. Now and then a few char leap along with a passing machine, and a young
 * seal comes up to see who has stopped. Nothing points at them, and they leave by themselves.
 */
export function lakeLife(scene: Phaser.Scene, rover: Rover, roll: () => number = Math.random) {
  picture(scene, 'surface-char', 112, 48, char);
  picture(scene, 'surface-seal', 100, 100, seal(true));
  picture(scene, 'surface-seal-blink', 100, 100, seal(false));
  picture(scene, 'surface-seal-water', 128, 42, collar);
  picture(scene, 'surface-ring', 128, 40, ring);
  // Behind the bank, in front of the painted lake.
  const add = (key: string, depth: number) => scene.add.image(0, 0, key).setDepth(depth).setVisible(false);
  const rings = Array.from({ length: 12 }, () => ({ image: add('surface-ring', -3.32), x: 0, y: 0, age: 9, size: 0 }));
  const school = Array.from({ length: 4 }, (_, i) => ({
    image: add('surface-char', -3.3).setOrigin(0.5, 0.5),
    delay: i * 0.31 + 0.12 * ((i * 0.618) % 1),
    size: 0.9 + 0.35 * ((i * 0.37) % 1),
    /** How often it broke the surface: once on the way out and once on the way back, for each leap. */
    breaks: 0,
  }));
  const head = add('surface-seal', -3.31).setOrigin(0.5, neck / 100),
    water = add('surface-seal-water', -3.305).setOrigin(0.5, 9 / 42);
  head.once('destroy', () => {
    for (const key of ['char', 'seal', 'seal-blink', 'seal-water', 'ring']) scene.textures.remove('surface-' + key);
  });
  let next = 0,
    veil = 0,
    then = 0,
    before = 0,
    drove = rover.x,
    wide = 0,
    high = 0,
    shift = 0;
  let fish = 99,
    wait = 16,
    from = 0,
    way = 1;
  let rest = 0,
    calm = 20,
    up = 0,
    here = false,
    seat = 0,
    stay = 0,
    pulse = 0;
  /** A place on the lake in widths of the screen, how far it lies above the waterline, and its size in heights. */
  function splash(x: number, y: number, size: number) {
    Object.assign(rings[next++ % rings.length], { x, y, size, age: 0 });
  }
  function clear() {
    fish = 99;
    here = false;
    up = 0;
    calm = Math.max(calm, 20);
    for (const one of rings) one.age = 9;
  }
  return (left: number, base: number, z: number, light: Light, open: boolean) => {
    const { width: w, height: h } = scene.scale;
    const { time, view, day, dusk } = light;
    const dt = Math.min(0.1, Math.max(0, time - then));
    then = time;
    // Everything here is kept in places on the lake, in widths of the screen. It slides by behind the road.
    const step = offsetTo(before, left);
    before = left;
    // Another place has another lake. A window that changes only shows another part of the same one.
    const moved = offsetTo(drove, rover.x);
    drove = rover.x;
    const turned = w !== wide || h !== high;
    wide = w;
    high = h;
    if (Math.abs(moved) >= 200) clear();
    else if (!turned) shift += (step * parallax * z) / w;
    // Under a roof, on the way home or behind something bigger, all of it fades out.
    veil = Math.max(0, Math.min(1, veil + (open ? dt : -dt) * 2.5));
    if (!time || (!veil && !open)) clear();
    const { speed } = rover;
    const place = (rover.x - left) * z;
    const shore = ((waterline - 1 + view[1] + view[3]) / view[1]) * h;
    /** The waterline of something at this place on the screen, or nothing where the bank hides the lake. */
    const level = (x: number) => {
      const bank = base - rover.surface(left + x / z) * z - 62 * z;
      const y = Math.min(shore + 0.085 * h, bank);
      return x > 0 && x < w && y > shore + 0.03 * h ? y : undefined;
    };
    // By night they are only shapes with a little of the sky on them.
    const night = day < 0.18;
    const tint = night ? 0x5c8ca4 : dusk > 0.5 ? 0xd8a89c : 0xffffff;

    wait -= dt;
    calm -= dt;
    rest = Math.abs(speed) < 2 ? rest + dt : 0;
    if (time && open && wait <= 0 && !up && Math.abs(speed) > 70) {
      way = Math.sign(speed) || 1;
      const start = place + way * 0.07 * w;
      if (level(start) !== undefined && level(start + way * 0.2 * w) !== undefined) {
        fish = 0;
        from = start / w + shift;
        wait = 48 + 40 * roll();
        for (const one of school) one.breaks = 0;
      } else wait = 2;
    }
    fish += dt;
    for (let i = 0; i < school.length; i++) {
      const one = school[i];
      const t = (fish - one.delay) / leap;
      // A leap, then the same time again under water.
      const beat = Math.floor(t / 1.7);
      const u = t / 1.7 - beat;
      const flying = t > 0 && beat < leaps && u < 0.6;
      const arc = u / 0.6;
      const travel = (beat + (flying ? arc * 0.62 : 0.62)) * 0.115 * w * (w < h ? 1.7 : 1);
      const x = (from - shift) * w + way * (travel - i * 0.021 * w);
      const y = level(x);
      // Something bigger waits for them, but only as long as they can still be seen.
      if (open && beat < leaps && y !== undefined) light.aura.busy = true;
      const size = 0.034 * h * one.size;
      const lane = (y ?? 0) - 0.005 * h * (i % 3);
      const breaks = t > 0 && beat < leaps ? 2 * beat + (flying ? 1 : 2) : one.breaks;
      if (breaks > one.breaks && y !== undefined)
        splash(x / w + shift, 0.005 * (i % 3), 0.034 * one.size * (flying ? 1.1 : 1.4));
      one.breaks = breaks;
      one.image.setVisible(flying && y !== undefined);
      if (!one.image.visible) continue;
      // It leaves the water nose first and goes back in the same way.
      const rise = 4 * arc * (1 - arc);
      one.image
        .setPosition(x, lane - rise * h * 0.03 * one.size + size * 0.2)
        .setDisplaySize(size, size * (48 / 112))
        .setFlipX(way < 0)
        .setRotation(way * 1.05 * (2 * arc - 1))
        .setTint(tint)
        .setAlpha(veil * Math.min(1, arc * 9, (1 - arc) * 9));
    }

    // It waits until the machine has been quiet for a while, and looks until it moves again.
    if (time && !here && !up && open && calm <= 0 && rest > 3.5 && fish > 8) {
      const side = roll() < 0.5 ? -1 : 1;
      const spot = [side, -side].map((s) => place + s * (w < h ? 0.3 : 0.13) * w).find((x) => level(x) !== undefined);
      if (spot === undefined) calm = 6;
      else {
        here = true;
        seat = spot / w + shift;
        stay = 9 + 6 * roll();
        pulse = 0;
      }
    }
    if (here) {
      stay -= dt;
      if (stay < 0 || Math.abs(speed) > 25 || !open) {
        here = false;
        calm = 50 + 40 * roll();
      }
    }
    up = Math.max(0, Math.min(1, up + (here ? dt / 1.4 : -dt / 0.8)));
    const x = (seat - shift) * w;
    const y = up ? level(x) : undefined;
    head.setVisible(y !== undefined);
    water.setVisible(y !== undefined);
    if (y !== undefined) {
      if (open) light.aura.busy = true;
      const size = 0.036 * h;
      const out = ease(up);
      pulse -= dt;
      if (pulse < 0) {
        pulse = 1.7;
        splash(seat, 0, 0.043);
      }
      // First it looks at you, then once around the lake, then at you again.
      const away = stay > 3.5 && stay < 5.5;
      const blink = time % 3.7 < 0.16;
      // It comes straight up. What is still under water is cut off at the surface.
      const bob = 0.02 * Math.sin(time * 1.5) - 0.02;
      const sunk = Math.max(0, 0.86 * (1 - out) - bob);
      head
        .setTexture(blink ? 'surface-seal-blink' : 'surface-seal')
        .setCrop(0, 0, 100, neck - sunk * 100)
        .setPosition(x, y + size * sunk)
        .setDisplaySize(size, size)
        .setFlipX(x > place !== away)
        // Its fur is dark. Against the night water it is a shape with a bright line around it.
        .setTint(night ? 0x2a3c56 : tint)
        .setAlpha(veil);
      water
        .setPosition(x, y)
        .setDisplaySize(size * 1.45 * (0.6 + 0.4 * out), size * 0.46)
        .setTint(night ? 0xa4d4e0 : tint)
        .setAlpha(veil * Math.min(1, out * 3));
    }

    for (const one of rings) {
      one.age += dt;
      const u = one.age / 1.9;
      const sx = (one.x - shift) * w;
      const sy = u < 1 ? level(sx) : undefined;
      one.image.setVisible(sy !== undefined);
      if (sy === undefined) continue;
      const size = one.size * h * (0.7 + 2.6 * ease(u));
      one.image
        .setPosition(sx, sy - one.y * h)
        .setDisplaySize(size, size * 0.26)
        .setAlpha(veil * 0.7 * (1 - u) * (0.45 + 0.55 * day));
    }
  };
}
