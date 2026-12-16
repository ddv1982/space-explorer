import type Phaser from 'phaser';
import type { Surface } from '@/config/surfaces';
import { landscapeShapes } from './landscapeShapes';
import { withCanvasTexture } from '@/utils/generatedTexture';

// One transparent strip per region. Author at 1536 × 768 with the waterline
// at y=430. Pure blue and red mark moving water and magma for the shader.
const width = 1536,
  strip = 480;

export function landforms(scene: Phaser.Scene, world: Surface, detail: boolean) {
  return withCanvasTexture(
    scene,
    'surface-landforms',
    width,
    3 * strip,
    (ctx) => {
      for (let row = 0; row < 3; row++) {
        ctx.save();
        ctx.translate(0, row * strip);
        ctx.beginPath();
        ctx.rect(0, 0, width, strip);
        ctx.clip();
        compose(ctx, world.event, row);
        ctx.restore();
      }
    },
    detail ? 1 : 0.625
  );
}

// Small UI illustrations use the same seeded shapes as flight. The game
// itself lights the materials in the sky shader.
export function preview(world: Surface, row: number) {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 300;
  canvas.setAttribute('aria-hidden', 'true');
  const g = canvas.getContext('2d')!;
  g.scale(0.5, 0.5);
  const color = '#' + world.colour.toString(16).padStart(6, '0');
  const atmosphere = g.createLinearGradient(0, 0, 0, 600);
  atmosphere.addColorStop(0, '#05112a');
  atmosphere.addColorStop(0.64, color);
  atmosphere.addColorStop(1, '#031022');
  g.fillStyle = atmosphere;
  g.fillRect(0, 0, width, 600);
  // The cut-down Atlas preview uses the same skyline over a distant ridge.
  for (let i = 0; i < 2; i++) {
    g.fillStyle = i ? '#1122389c' : '#253c5d66';
    g.beginPath();
    g.moveTo(0, 600);
    for (let x = 0; x <= width; x += 8) {
      const offset = x + row * 97 + i * 168;
      g.lineTo(
        x,
        282 + 53 * i + Math.sin(offset * 0.013) * 55 + Math.sin(offset * 0.063) * 18 + Math.sin(offset * 0.204) * 7
      );
    }
    g.lineTo(width, 600);
    g.fill();
  }
  compose(g, world.event, row, true);
  const mist = g.createLinearGradient(0, 290, 0, 504);
  mist.addColorStop(0, '#07182c00');
  mist.addColorStop(1, '#040c1c');
  g.fillStyle = mist;
  g.fillRect(0, 290, width, 310);
  return canvas;
}

function compose(g: CanvasRenderingContext2D, event: Surface['event'], row: number, previewOnly = false) {
  const {
    gradient,
    polygon,
    rect,
    disc,
    line,
    glow,
    tower,
    town,
    cliff,
    falls,
    ring,
    aqueduct,
    crystal,
    grove,
    terraces,
    beacon,
    volcano,
    steel,
    trim,
    stone,
    shadow,
    ice,
    random,
  } = landscapeShapes(g, event, row, previewOnly);
  const mid = 768;
  switch (event) {
    case 'shoal':
      if (row === 0) {
        terraces(false, 4);
        beacon(847, 116);
      }
      if (row === 1) {
        terraces(true, 6);
        terraces(false, 2);
        falls(1120, 252, 76);
      }
      if (row === 2) {
        ring(mid, 311, 146);
        tower(mid, 170, 41, 12);
        for (const side of [-1, 1]) {
          for (let i = 0; i < 11; i++)
            crystal(mid + side * (172 + random() * 380), 430, 79 + random() * 193, 20 + random() * 34, side * 46);
          cliff(mid + side * 341, 363, 462, 125, true);
          falls(mid + side * 284, 363, 43);
        }
      }
      break;
    case 'leviathan':
      if (row === 2) ring(mid, 311, 110);
      else terraces(row === 0, row === 0 ? 4 : 2, true);
      for (let i = 0; i < 36; i++) {
        const x = random() * width;
        if (Math.abs(x - mid) > 160)
          crystal(x, 439, 38 + random() * (row === 1 ? 73 : 142), 12 + random() * 37, random() * 36 - 18);
      }
      if (!row) {
        cliff(545, 372, 179, 128);
        tower(545, 370, 64, 27, true);
        g.save();
        g.translate(545, 271);
        g.rotate(-0.53);
        g.beginPath();
        g.arc(0, -39, 64, 0.61, Math.PI - 0.61);
        g.fillStyle = ice;
        g.fill();
        line(steel, 4, 0, -38, 0, 25);
        glow(0, -38, 14);
        g.restore();
      }
      break;
    case 'embers':
      if (row < 2) {
        volcano(row ? 756 : 771, row ? 227 : 289, row ? 604 : 464);
      } else {
        aqueduct(328, 0, width, 128);
        town(mid, 329, 640, 154, 32);
        ring(mid, 321, 89);
        glow(mid, 330, 132, '#ff601e');
      }
      for (let i = 0; i < 10; i++) cliff(random() * width, 409 + random() * 29, 60 + random() * 205, 73);
      break;
    case 'clock':
      if (row === 2) {
        for (const x of [272, 771, 1267]) {
          cliff(x, 225, 314, 117);
          town(x, 220, 218, 122, 17);
        }
        ring(771, 200, 65, true);
      } else {
        aqueduct(327, 0, width, 110);
        if (row === 0) ring(799, 289, 135, true);
        else
          for (const x of [166, 789, 1308]) {
            town(x, 321, 178, 131, 12);
            ring(x, 315, 52, true);
          }
        for (const x of [220, 508, 1100, 1322]) town(x, 329, 166, 156, 15);
      }
      break;
    case 'nursery':
      for (let i = 0; i < 7; i++) {
        const x = 100 + i * 222;
        const y = 365 + random() * 54;
        grove(x, y, row === 0 && i === 3 ? 287 : 56 + random() * 96);
        cliff(x, y, 210, 90, true);
        falls(x + 46, y, 19);
      }
      if (row === 1) beacon(mid, 124);
      if (row === 2) {
        grove(172, 385, 306);
        grove(1357, 385, 278);
        ring(mid, 344, 87);
      }
      break;
    case 'beacon':
      for (let i = 0; i < 17; i++) {
        const x = random() * width;
        if (Math.abs(x - mid) > 265) cliff(x, 240 + random() * 170, 110 + random() * 135, 286);
      }
      if (!row) {
        // The hull is broken at the keel and partly submerged in the dune.
        g.save();
        g.translate(mid, 430);
        g.rotate(-0.16);
        polygon(
          gradient(0, -95, 0, 133, '#ffb566', '#a07755', stone, shadow),
          -486,
          21,
          -181,
          -65,
          30,
          -68,
          97,
          -105,
          300,
          -105,
          386,
          -18,
          291,
          54,
          -332,
          71
        );
        polygon(stone, -144, -60, 35, -148, 203, -162, 94, -63);
        polygon(steel, 161, -94, 239, -205, 272, -205, 283, -90);
        for (let i = 0; i < 34; i++) {
          const x = -230 + 16 * i;
          rect(i % 3 ? shadow : steel, x, -48, 11, 14);
          if (i % 4 === 0) line(steel, 3, x, -24, x + 9, 20);
        }
        for (const x of [251, 312]) {
          disc(steel, x, -35, 39, 47);
          disc(shadow, x, -35, 32, 41);
          glow(x, -35, 26);
        }
        g.restore();
        for (let i = 0; i < 8; i++) {
          const x = mid + random() * 942 - 471;
          disc(i % 2 ? stone : '#7e4c39', x, 431 + random() * 30, 117, 43);
        }
      } else if (row === 1) town(mid, 432, 630, 116, 36);
      else {
        cliff(mid, 337, 326, 211);
        town(mid, 332, 184, 153, 16);
      }
      break;
    case 'choir':
    case 'suns':
      for (let i = 0; i < 45; i++) {
        const x = random() * width;
        const spread = Math.abs(x - mid);
        if (event === 'suns' && spread < 262) continue;
        crystal(x, 441, 38 + random() * 111, 10 + random() * 37, (random() - 0.5) * 64);
      }
      if (event === 'choir') {
        for (let k = -2; k <= 2; k++)
          crystal(mid + 128 * k, 430, (row === 2 ? 136 : 325) - 46 * Math.abs(k), 48, k * 42);
        if (row === 1) for (let k = 0; k < 17; k++) crystal(k * 100, -44, -100 - random() * 90, 41, 25);
      } else if (row === 0) crystal(408, 429, 341, 87, 64);
      else if (row === 1) {
        cliff(mid, 242, 400, 123);
        town(mid, 236, 231, 124, 11);
      } else {
        ring(mid, 371, 125);
        tower(mid, 441, 254, 21);
      }
      break;
    case 'windows':
      town(mid, 434, 1480, 135, 81);
      for (const x of [306, 1200]) {
        tower(x, 434, 205, 45, true);
        for (let i = 0; i < 6; i++) line(steel, 1, x, 213 + i * 4, mid, 339 + i * 2);
      }
      if (row !== 1) aqueduct(311, 0, width, 140);
      for (const x of [125, 339, 1197, 1411]) town(x, 441, 239, 357, 25);
      if (row) {
        town(mid, 435, 543, 310, 49);
        tower(mid, 437, 321, 31);
        ring(mid, 253, 55);
      }
      break;
    case 'sails':
      aqueduct(364, 0, width, 122);
      for (const sign of [-1, 1]) {
        for (let i = 0; i < 5; i++) {
          const x = mid + sign * (147 + i * 116);
          const tip = 125 + row * 34 + 21 * i;
          tower(x, 364, 366 - tip, 14);
          polygon(
            gradient(x, tip, 0, 338 - tip, trim, steel, shadow),
            x,
            355,
            x + sign * 11,
            tip,
            x + sign * 110,
            tip + 84,
            x + sign * 72,
            342
          );
          for (let k = 1; k < 7; k++) line(trim, 1, x + sign * 8, tip + 32 * k, x + sign * 87, tip + 72 + 17 * k);
        }
      }
      if (row === 1) ring(mid, 239, 125);
      else town(mid, 367, 297, 176, 14);
      break;
    case 'dawn':
      if (row === 0) {
        beacon(mid, 180);
        for (const side of [-1, 1]) town(mid + side * 483, 438, 450, 119, 15);
      } else if (row === 1) {
        ring(mid, 238, 175);
        for (const side of [-1, 1]) {
          tower(mid + side * 217, 459, 307, 42, true);
          town(mid + side * 427, 449, 368, 211, 27);
        }
        aqueduct(390, 0, width, 160);
      } else {
        for (let i = 0; i < 11; i++) {
          const x = mid + (i - 5) * 133;
          if (i !== 5) tower(x, 450, 56 + Math.abs(i - 5) * 38, 22, true);
        }
      }
      break;
    case 'gravity':
    case 'migration':
    case 'garden': {
      const green = event !== 'gravity';
      if (event === 'garden' && row === 2) aqueduct(325, 0, width, 132);
      const count = 3 + row * 2;
      for (let i = 0; i < count; i++) {
        const x = (width * (i + 0.5)) / count;
        const y = 237 + random() * 102;
        const size = (width / count) * (0.41 + 0.36 * random());
        cliff(x, y, size, size * 0.46, green);
        if (green) grove(x - size * 0.17, y, size * 0.38);
        if (event === 'garden' || row === 2) town(x + size * 0.095, y, size * 0.55, size * 0.35, 14);
        if (event === 'garden' || row === 2) {
          falls(x + size * 0.25, y, 22, green ? 436 : 28, !green);
          if (green) falls(x - size * 0.27, y, 11);
        }
      }
      break;
    }
  }
}
