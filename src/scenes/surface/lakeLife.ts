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
  body.addColorStop(0.42, '#a9cfd0');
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

/** The head of a young seal, upright in the water and turned a little to the right. Its eyes are open or shut. */
const seal =
  (open: boolean): Draw =>
  (c) => {
    const fur = c.createRadialGradient(56, 30, 4, 48, 52, 58);
    fur.addColorStop(0, '#a9b7ae');
    fur.addColorStop(0.5, '#5d7576');
    fur.addColorStop(1, '#1d3a42');
    c.fillStyle = fur;
    c.beginPath();
    c.moveTo(10, 96);
    c.bezierCurveTo(12, 70, 17, 58, 20, 44);
    c.bezierCurveTo(23, 16, 40, 7, 54, 8);
    c.bezierCurveTo(74, 10, 84, 26, 83, 42);
    c.bezierCurveTo(82, 60, 80, 74, 88, 96);
    c.fill();
    // Spots on the crown and the neck.
    c.fillStyle = 'rgba(22,44,50,.4)';
    for (const [x, y, r] of [
      [34, 27, 3],
      [42, 18, 2.4],
      [28, 44, 2.6],
      [26, 66, 3.6],
      [36, 78, 3],
      [22, 82, 2.6],
      [64, 80, 2.8],
    ]) {
      c.beginPath();
      c.ellipse(x, y, r * 1.3, r, 0.4, 0, 7);
      c.fill();
    }
    // The pale muzzle, two cushions under a dark nose.
    c.fillStyle = '#b4c0b5';
    c.beginPath();
    c.ellipse(58, 50, 9.5, 8, 0.15, 0, 7);
    c.ellipse(72, 49, 8, 7.6, -0.15, 0, 7);
    c.fill();
    c.fillStyle = '#14232a';
    c.beginPath();
    c.ellipse(66, 42, 5.4, 3.6, 0, 0, 7);
    c.fill();
    c.strokeStyle = '#14232a';
    c.lineWidth = 1.5;
    c.beginPath();
    c.moveTo(66, 45);
    c.lineTo(66, 50);
    c.stroke();
    c.lineWidth = 0.7;
    c.strokeStyle = 'rgba(235,242,236,.75)';
    for (let i = 0; i < 3; i++) {
      c.beginPath();
      c.moveTo(54, 50 + 2 * i);
      c.quadraticCurveTo(42, 50 + 4 * i, 34, 54 + 5 * i);
      c.moveTo(75, 50 + 2 * i);
      c.quadraticCurveTo(84, 50 + 4 * i, 91, 53 + 5 * i);
      c.stroke();
    }
    for (const x of [46, 76]) {
      c.beginPath();
      if (open) {
        c.fillStyle = '#0c171c';
        c.ellipse(x, 33, x < 60 ? 4.6 : 3.8, 4.7, 0, 0, 7);
        c.fill();
        c.fillStyle = '#eefbff';
        c.beginPath();
        c.arc(x + 1.2, 31.4, 1.2, 0, 7);
        c.fill();
      } else {
        c.strokeStyle = '#14232a';
        c.lineWidth = 2;
        c.arc(x, 30, 5, 0.4, 2.7);
        c.stroke();
      }
    }
    // Wet fur catches the sky on the crown, and the water lights it from below.
    c.globalCompositeOperation = 'source-atop';
    const wet = c.createLinearGradient(0, 6, 0, 92);
    wet.addColorStop(0, 'rgba(214,240,240,.5)');
    wet.addColorStop(0.16, 'rgba(214,240,240,0)');
    wet.addColorStop(0.5, 'rgba(60,170,165,0)');
    wet.addColorStop(1, 'rgba(60,170,165,.75)');
    c.fillStyle = wet;
    c.fillRect(0, 0, 100, 100);
    // The lake closes around its neck without an edge.
    c.globalCompositeOperation = 'destination-out';
    const water = c.createLinearGradient(0, 70, 0, 95);
    water.addColorStop(0, 'rgba(0,0,0,0)');
    water.addColorStop(1, 'rgba(0,0,0,1)');
    c.fillStyle = water;
    c.fillRect(0, 70, 100, 30);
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
  const head = add('surface-seal', -3.31).setOrigin(0.5, 0.8);
  let next = 0,
    then = 0,
    before = 0,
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
  function splash(x: number, y: number, size: number) {
    Object.assign(rings[next++ % rings.length], { x, y, size, age: 0 });
  }
  return (left: number, base: number, z: number, light: Light, open: boolean) => {
    const { width: w, height: h } = scene.scale;
    const { time, view, day, dusk } = light;
    const dt = Math.min(0.1, Math.max(0, time - then));
    then = time;
    // Everything here is kept in places on the lake, which slides by behind the road.
    const step = offsetTo(before, left);
    before = left;
    if (Math.abs(step) < 200) shift += step * parallax * z;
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
    const tint = day < 0.18 ? 0x426a88 : dusk > 0.5 ? 0xd8a89c : 0xffffff;

    wait -= dt;
    calm -= dt;
    rest = Math.abs(speed) < 2 ? rest + dt : 0;
    if (time && open && wait <= 0 && !up && Math.abs(speed) > 70) {
      way = Math.sign(speed) || 1;
      const start = place + way * 0.07 * w;
      if (level(start) !== undefined && level(start + way * 0.2 * w) !== undefined) {
        fish = 0;
        from = start + shift;
        wait = 48 + 40 * roll();
        for (const one of school) one.breaks = 0;
      } else wait = 2;
    }
    fish += dt;
    if (fish < 8) light.aura.busy = true;
    for (let i = 0; i < school.length; i++) {
      const one = school[i];
      const t = (fish - one.delay) / leap;
      // A leap, then the same time again under water.
      const beat = Math.floor(t / 1.7);
      const u = t / 1.7 - beat;
      const flying = t > 0 && beat < leaps && u < 0.6;
      const arc = u / 0.6;
      const travel = (beat + (flying ? arc * 0.62 : 0.62)) * 0.115 * w * (w < h ? 1.7 : 1);
      const x = from - shift + way * (travel - i * 0.021 * w);
      const y = level(x);
      const size = 0.034 * h * one.size;
      const lane = (y ?? 0) - 0.007 * h * (i % 3);
      const breaks = t > 0 && beat < leaps ? 2 * beat + (flying ? 1 : 2) : one.breaks;
      if (breaks > one.breaks && y !== undefined) splash(x + shift, lane, size * (flying ? 1.1 : 1.4));
      one.breaks = breaks;
      one.image.setVisible(flying && y !== undefined);
      if (!one.image.visible) continue;
      // It leaves the water nose first and goes back in the same way.
      const rise = 4 * arc * (1 - arc);
      one.image
        .setPosition(x, lane - rise * h * 0.052 * one.size + size * 0.2)
        .setDisplaySize(size, size * (48 / 112))
        .setFlipX(way < 0)
        .setRotation(way * 1.05 * (2 * arc - 1))
        .setTint(tint)
        .setAlpha(Math.min(1, arc * 9, (1 - arc) * 9));
    }

    // It waits until the machine has been quiet for a while, and looks until it moves again.
    if (time && !here && !up && open && calm <= 0 && rest > 3.5 && fish > 8) {
      const side = roll() < 0.5 ? -1 : 1;
      const spot = [side, -side].map((s) => place + s * (w < h ? 0.3 : 0.13) * w).find((x) => level(x) !== undefined);
      if (spot === undefined) calm = 6;
      else {
        here = true;
        seat = spot + shift;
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
    const x = seat - shift;
    const y = up ? level(x) : undefined;
    head.setVisible(y !== undefined);
    if (y !== undefined) {
      light.aura.busy = true;
      const size = 0.05 * h;
      const out = ease(up);
      pulse -= dt;
      if (pulse < 0) {
        pulse = 1.7;
        splash(seat, y, size * 0.8);
      }
      // First it looks at you, then once around the lake, then at you again.
      const away = stay > 3.5 && stay < 5.5;
      const blink = time % 3.7 < 0.16;
      head
        .setTexture(blink ? 'surface-seal-blink' : 'surface-seal')
        .setPosition(x, y + size * (0.7 * (1 - out) + 0.025 * Math.sin(time * 1.5)))
        .setDisplaySize(size, size * (0.35 + 0.65 * out))
        .setFlipX(x > place !== away)
        .setRotation(0.04 * Math.sin(time * 0.9))
        .setTint(tint)
        .setAlpha(Math.min(1, out * 2));
    }

    for (const one of rings) {
      one.age += dt;
      const u = one.age / 1.9;
      const sx = one.x - shift;
      one.image.setVisible(u < 1 && level(sx) !== undefined);
      if (!one.image.visible) continue;
      const size = one.size * (0.7 + 2.6 * ease(u));
      one.image
        .setPosition(sx, one.y)
        .setDisplaySize(size, size * 0.26)
        .setAlpha(0.7 * (1 - u) * (0.45 + 0.55 * day));
    }
  };
}
