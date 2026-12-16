import type { Surface } from '@/config/surfaces';
import { createSeededRandom } from '@/utils/seededRandom';
type Paint = string | CanvasGradient;
export function landscapeShapes(
  g: CanvasRenderingContext2D,
  event: Surface['event'],
  row: number,
  previewOnly = false
) {
  const random = createSeededRandom(event + '-land-' + row);
  const stone = '#152037',
    shadow = '#090f23',
    sun = '#ffd584',
    ice = '#a8f4ff',
    pearl = '#fff6d5';
  const brass = event === 'clock' || event === 'sails' || event === 'dawn';
  const cold = event === 'leviathan' || event === 'suns' || event === 'choir';
  const steel = brass ? '#ab6441' : cold ? '#4a8cc7' : '#4b5367';
  const trim = cold ? ice : sun;
  function gradient(x: number, y: number, w: number, h: number, ...colors: string[]) {
    const fill = g.createLinearGradient(x, y, x + w, y + h);
    colors.forEach((c, i) => fill.addColorStop(i / (colors.length - 1), c));
    return fill;
  }
  function polygon(fill: Paint, ...points: number[]) {
    g.fillStyle = fill;
    g.beginPath();
    g.moveTo(points[0], points[1]);
    for (let j = 2; j < points.length; j += 2) g.lineTo(points[j], points[j + 1]);
    g.closePath();
    g.fill();
  }
  function rect(fill: Paint, x: number, y: number, w: number, h: number) {
    g.fillStyle = fill;
    g.fillRect(x, y, w, h);
  }
  function disc(fill: Paint, x: number, y: number, r: number, h = r) {
    g.fillStyle = fill;
    g.beginPath();
    g.ellipse(x, y, r, h, 0, 0, Math.PI * 2);
    g.fill();
  }
  function line(fill: Paint, weight: number, x: number, y: number, a: number, b: number) {
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(a, b);
    g.strokeStyle = fill;
    g.lineWidth = weight;
    g.stroke();
  }
  function glow(x: number, y: number, size: number, color = trim) {
    const fill = g.createRadialGradient(x, y, 0, x, y, size);
    fill.addColorStop(0, pearl);
    fill.addColorStop(0.09, color);
    fill.addColorStop(0.33, color + '69');
    fill.addColorStop(1, color + '00');
    disc(fill, x, y, size);
  }
  function tower(x: number, y: number, h: number, w: number, dome = false) {
    const top = y - h;
    const body = gradient(x - w / 2, 0, w, 0, steel, stone, shadow, steel, trim);
    rect(body, x - w / 2, top, w, h);
    if (dome) {
      disc(body, x, top, w * 0.51, w * 0.6);
      for (let k = -2; k <= 2; k++) line(trim, 1, x, top - w * 0.56, x + k * w * 0.19, top);
    } else polygon(body, x - w * 0.48, top, x, top - w * 1.35, x + w * 0.48, top);
    for (let j = 0; j < 3; j++) {
      const a = top + j * h * 0.34;
      rect(stone, x - w * 0.61, a, w * 1.22, 5);
      rect(trim, x - w * 0.61, a, w * 1.22, 1);
    }
    for (let k = 0; k < Math.min(36, h / 3); k++)
      rect(random() < 0.66 ? trim : shadow, x + (random() - 0.5) * w * 0.77, top + h * random(), 1.7, 2 + random() * 4);
    line(steel, 1.4, x, top, x, top - w * 1.62);
    if (w > 16) glow(x, top - w * 1.62, 13);
  }
  function town(x: number, y: number, span: number, h: number, n: number) {
    // Connect neighbouring buildings with a stepped foundation.
    polygon(
      stone,
      x - span * 0.54,
      y + 7,
      x - span * 0.42,
      y - 13,
      x - span * 0.1,
      y - 22,
      x + span * 0.43,
      y - 13,
      x + span * 0.51,
      y + 7
    );
    for (let i = 0; i < n; i++) {
      const d = random() - 0.5;
      tower(
        x + span * d,
        y,
        (0.14 + 0.86 * random()) * h * (1 - Math.abs(d) * 1.47),
        5 + random() * 14,
        brass || event === 'garden'
      );
    }
  }
  function cliff(x: number, y: number, w: number, h: number, moss = false) {
    const cap = event === 'embers' ? '#d65328' : moss ? '#83a761' : cold ? '#b8f5ff' : '#9e7b6e';
    const rock = gradient(0, y, 0, h, steel, stone, shadow);
    polygon(
      rock,
      x - w * 0.52,
      y,
      x + w * 0.52,
      y,
      x + w * 0.39,
      y + h * 0.68,
      x + w * 0.1,
      y + h,
      x - w * 0.42,
      y + h * 0.78
    );
    for (let i = 0; i < w / 3; i++) {
      const d = random() - 0.5,
        u = x + w * d,
        v = y - 6 * random() + 8 * Math.sin(16 * d);
      const length = h * (1.12 - 1.11 * Math.abs(d)) * (0.51 + 0.54 * random());
      const a = 3 + random() * 14;
      polygon(
        random() > 0.5 ? rock : stone,
        u - a,
        v,
        u + a * 0.4,
        v,
        u + 2,
        v + length,
        u - a * 0.33,
        v + length * 0.87
      );
      line(random() > 0.63 ? cap : steel, 1, u - a, v, u - a * 0.37, v + length * 0.66);
      disc(cap, u, v, a, 1 + random() * 4);
      if (moss) disc(random() < 0.6 ? '#254845' : '#527541', u, v - 4, a * 0.54, random() * 12);
    }
  }
  function falls(x: number, y: number, w: number, base = 431, reverse = false) {
    for (let i = 0; i < w; i += 2) {
      const u = x + i - w / 2;
      const a = y - random() * 4;
      rect(previewOnly ? ice : '#0000ff', u, a, 2.8, (base - a) * (1 + random() * 0.06));
      if (i % 8 === 0) rect('#92c7ed', u, a, 0.7, (base - a) * random());
    }
    disc(ice, x, y, w * 0.55, 2);
    if (!reverse) {
      for (let i = 0; i < 7; i++)
        disc(
          '#d2f3ff57',
          x + (random() - 0.5) * w * 1.6,
          base - random() * 6,
          4 + random() * w * 0.45,
          3 + random() * 7
        );
    }
  }
  function ring(x: number, y: number, r: number, clock = false) {
    const fill = gradient(x - r, y - r, r * 2, r * 2, trim, steel, shadow, steel, trim);
    const band = (radius: number, weight: number, c: Paint) => {
      g.beginPath();
      g.arc(x, y, radius, 0, 2 * Math.PI);
      g.lineWidth = weight;
      g.strokeStyle = c;
      g.stroke();
    };
    band(r, r * 0.135, fill);
    band(r * 0.925, 2, trim);
    band(r * 1.07, 1.5, trim);
    for (let i = 0; i < 60; i++) {
      const u = Math.cos((i * Math.PI) / 30),
        v = Math.sin((i * Math.PI) / 30);
      const a = i % 5 === 0 ? 0.85 : 0.96;
      line(
        i % 5 === 0 ? trim : steel,
        i % 5 === 0 ? 3 : 1,
        x + r * u * a,
        y + r * v * a,
        x + r * u * 1.12,
        y + r * v * 1.12
      );
    }
    if (!clock) band(r * 0.81, 1, trim);
  }
  function aqueduct(y: number, start: number, end: number, span: number) {
    rect(stone, start, y, end - start, 13);
    rect(trim, start, y, end - start, 2);
    for (let x = start; x < end; x += span) {
      g.beginPath();
      g.arc(x + span * 0.5, y + span * 0.53, span * 0.48, Math.PI, 2 * Math.PI);
      g.strokeStyle = steel;
      g.lineWidth = 8;
      g.stroke();
      rect(gradient(x - 7, 0, 14, 0, steel, stone, shadow), x - 7, y + 6, 14, 440 - y);
      if (random() > 0.38) glow(x, y - 4, 9);
    }
  }
  function crystal(x: number, y: number, h: number, w: number, tilt: number) {
    const top = y - h,
      b = x + tilt;
    const hue = event === 'choir' ? '#f09aff' : ice;
    polygon(
      gradient(x, top, 0, h, hue, '#6846a7', '#252552'),
      x - w,
      y,
      b - w * 0.58,
      top + h * 0.2,
      b,
      top,
      b + w * 0.48,
      top + h * 0.22,
      x + w,
      y
    );
    polygon(
      gradient(x, top, 0, h, pearl, hue, '#284573'),
      b,
      top,
      b + w * 0.48,
      top + h * 0.22,
      x + w,
      y,
      x + w * 0.18,
      y
    );
    line(hue, 1.6, b, top, x + w * 0.18, y);
    line(pearl, 1, b - w * 0.58, top + h * 0.2, b + w * 0.48, top + h * 0.22);
    glow(b, top, Math.min(32, Math.abs(h) * 0.16), hue);
  }
  function grove(x: number, y: number, h: number) {
    const spring = event === 'nursery';
    function branch(px: number, py: number, a: number, length: number, n: number) {
      const bx = px + Math.sin(a) * length,
        by = py - Math.cos(a) * length;
      line(shadow, length * 0.26, px, py, bx, by);
      line(steel, length * 0.04, px + 2, py, bx + 2, by);
      if (n > 0) {
        branch(bx, by, a - 0.19 - random() * 0.67, length * 0.74, n - 1);
        branch(bx, by, a + 0.19 + random() * 0.67, length * 0.76, n - 1);
        return;
      }
      const size = h * 0.14;
      disc(spring ? '#8f326e' : '#184953', bx, by, size, size * 0.52);
      for (let k = 0; k < 12; k++) {
        const u = (random() - 0.5) * size * 2;
        disc(
          k % 3 === 0 ? pearl : spring ? '#f983ac' : '#8fc870',
          bx + u,
          by - size * random() * 0.65,
          size * 0.19,
          size * 0.14
        );
      }
      if (random() < 0.4) {
        line(trim, 0.7, bx, by, bx, by + size * 1.33);
        glow(bx, by + size * 1.33, size * 0.66);
      }
    }
    branch(x, y, 0, h * 0.32, 5);
  }
  function terraces(right: boolean, tiers: number, frost = false) {
    g.save();
    if (right) {
      g.translate(1536, 0);
      g.scale(-1, 1);
    }
    for (let i = 0; i < tiers; i++) {
      const y = 390 - (tiers - i) * 61;
      const w = 164 + i * 104 + random() * 40;
      cliff(0, y, w * 2, 480 - y, !frost);
      if (frost) crystal(w - 64, y, 73 + random() * 54, 24, -19);
      for (let k = 0; k < 3; k++) falls(w - 25 - k * 47, y, 13 + random() * 25, i === tiers - 1 ? 430 : y + 60);
    }
    g.restore();
  }
  function beacon(x: number, h: number) {
    const y = 430 - h;
    g.beginPath();
    g.moveTo(x - h * 1.6, 436);
    g.bezierCurveTo(x - h * 0.7, 419, x - h * 0.94, y, x, y);
    g.bezierCurveTo(x + h * 0.89, y, x + h * 0.62, 402, x + h * 1.6, 436);
    g.lineTo(x + h * 0.59, 436);
    g.bezierCurveTo(x + h * 0.54, y + h * 0.06, x - h * 0.55, y + h * 0.06, x - h * 0.59, 436);
    g.fillStyle = gradient(x - h, y, h * 2, h, steel, stone, trim, steel, shadow);
    g.fill();
    g.lineWidth = 2;
    g.strokeStyle = trim;
    g.stroke();
    for (const side of [-1, 1]) {
      town(x + side * h, 424, h * 0.64, 76, 11);
      cliff(x + side * h, 399, h * 0.88, 70, true);
    }
    for (let i = -6; i <= 6; i++) {
      const d = i * 0.117;
      line(stone, 1.3, x + h * d, y + h * d * d * 0.8, x + h * d * 0.78, y + h * (0.25 + 0.71 * d * d));
    }
    tower(x, y + 9, 57, 15);
    glow(x, y - 81, 49);
  }
  function volcano(x: number, y: number, span: number) {
    polygon(
      gradient(0, y, 0, 430 - y, '#982916', '#4f1b30', shadow),
      x - span,
      448,
      x - 50,
      y,
      x + 50,
      y,
      x + span,
      448
    );
    for (let i = 0; i < 65; i++) {
      const d = (random() - 0.5) * 2;
      let px = x + d * 48,
        py = y;
      const molten = i % 6 === 0;
      for (let j = 1; j <= 16; j++) {
        const q = j / 16;
        const nx = x + d * (48 + (span - 48) * q) + random() * 20 - 10,
          ny = y + q * (446 - y);
        line(
          molten ? (previewOnly ? '#ff8633' : '#ff0000') : random() > 0.5 ? '#441328' : '#85243b',
          molten ? 3 + q * 7 : 3,
          px,
          py,
          nx,
          ny
        );
        px = nx;
        py = ny;
      }
    }
    disc(previewOnly ? '#ff8b38' : '#ff0000', x, y, 54, 8);
    glow(x, y, 114, '#ff5425');
  }
  return {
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
  };
}
