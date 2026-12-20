import type { gearFrames } from '../../src/config/undercarriage';

// Paint once at export. Each telescoping piece has a separate pivot in Phaser.
export function paintGear(layout: typeof gearFrames) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1536;
  const c = canvas.getContext('2d')!;
  c.scale(6, 6);
  function cell(key: keyof typeof layout) {
    const [x, y] = layout[key];
    c.setTransform(6, 0, 0, 6, x * 6, y * 6);
  }
  type Finish = string | CanvasGradient;
  function path(d: string, fill: Finish, edge?: string) {
    const shape = new Path2D(d);
    c.fillStyle = fill;
    c.fill(shape);
    if (edge) {
      c.lineWidth = 0.85;
      c.strokeStyle = edge;
      c.stroke(shape);
    }
  }
  function metal(top: number, bottom: number, ...colours: string[]) {
    const g = c.createLinearGradient(0, top, 0, bottom);
    colours.forEach((v, i) => g.addColorStop(i / (colours.length - 1), v));
    return g;
  }
  function rect(x: number, y: number, w: number, h: number, fill: Finish) {
    c.fillStyle = fill;
    c.fillRect(x, y, w, h);
  }
  function disc(x: number, y: number, r: number, fill: Finish) {
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fillStyle = fill;
    c.fill();
  }
  const dark = '#080e1a',
    steel = '#334355',
    edge = '#adbdcb',
    amber = '#ffc268';
  const alloy = (a: number, b: number) =>
    metal(a, b, '#08101d', '#54657a', '#f0f8ff', '#718699', '#142030', '#050e1d', '#627689');
  cell('ram');
  rect(2, 4, 103, 16, dark);
  rect(3, 6, 104, 12, alloy(6, 18));
  rect(2, 2, 47, 20, alloy(2, 22));
  rect(69, 2, 38, 20, alloy(2, 22));
  for (const x of [6, 12, 34, 41, 70, 76, 97, 102]) {
    rect(x, 1, 4, 22, metal(1, 23, dark, edge, steel, dark));
    rect(x + 4, 2, 1, 20, dark);
  }
  rect(17, 4, 14, 2, '#ffc471');
  cell('guard');
  path('M1 7L11 1H63L69 8L53 24 13 29 1 21Z', metal(2, 28, '#fff', '#e0e7f2', '#98a9c1', '#233246', dark), dark);
  path('M9 4H63L59 8H5Z', '#fff');
  path('M20 17L65 10 54 20 24 24Z', steel);
  path('M39 16L61 12 57 16 39 19Z', edge);
  for (const x of [12, 16, 20]) rect(x, 9, 2, 4, steel);
  cell('hub');
  disc(15, 15, 14, dark);
  disc(15, 15, 13, alloy(0, 30));
  disc(15, 15, 10.5, '#121b27');
  disc(15, 15, 8, metal(8, 24, '#fff', '#cedbe9', '#798b9d'));
  disc(15, 15, 5, alloy(10, 20));
  for (let i = 0; i < 8; i++) disc(15 + 9.4 * Math.cos(i * 0.785), 15 + 9.4 * Math.sin(i * 0.785), 0.65, edge);
  cell('foot');
  path('M1 17L7 9 23 7 28 1H45L49 8 63 9 71 17 68 21H3Z', metal(2, 20, edge, dark, steel, dark), dark);
  path('M4 17L10 10H61L68 17Z', metal(10, 17, '#8599b3', '#192b40'));
  path('M7 16L12 10H25L21 16Z', edge);
  rect(14, 12, 6, 2, '#e1ffff');
  rect(4, 18, 64, 1, steel);
  cell('cabin');
  path('M1 70V15L15 1H95L109 15V70L100 79H10Z', alloy(0, 80), dark);
  for (let i = 0; i < 4; i++) {
    c.save();
    c.translate(5 + i * 4, 4 + i * 3);
    c.scale(1 - i * 0.1, 1 - i * 0.07);
    path('M0 67V12L12 0H88L100 12V67Z', i === 3 ? '#1f1719' : '#39241b', '#b26c32');
    rect(4, 16, 1, 43, amber);
    rect(95, 16, 1, 43, amber);
    rect(14, 2, 72, 2, '#fff0ad');
    c.restore();
  }
  for (let x = 28; x <= 75; x += 24) {
    rect(x, 24, 20, 35, '#623d24');
    rect(x + 1, 25, 18, 32, '#311f19');
    rect(x + 3, 28, 12, 2, '#855731');
  }
  path('M4 72L26 58H84L106 72Z', metal(58, 72, '#452513', '#eaaa60'));
  for (const x of [16, 54, 92]) {
    const g = c.createRadialGradient(x, 8, 1, x, 8, 40);
    g.addColorStop(0, '#ffb22ccc');
    g.addColorStop(1, '#ff891100');
    rect(2, 3, 106, 65, g);
    rect(x - 9, 6, 18, 3, '#fff8c4');
  }
  for (let i = 0; i < 5; i++) {
    rect(10 + i * 20, 13, 9, 1, amber);
    rect(12 + i * 20, 14, 5, 1, '#fffae1');
  }
  cell('shutter');
  path('M1 70V15L15 1H95L109 15V70L100 79H10Z', metal(1, 79, '#101623', steel, '#526176', dark), dark);
  path('M4 20L54 12 106 20 105 53 94 68 16 68 5 53Z', metal(20, 68, steel, '#192639', '#0c192d'), dark);
  path('M5 42L24 55H86L105 42V53L94 66H16L5 53Z', alloy(42, 72), dark);
  rect(14, 69, 82, 6, dark);
  for (const x of [18, 88]) {
    rect(x, 35, 5, 14, dark);
    rect(x + 1, 36, 3, 7, edge);
  }
  rect(17, 72, 76, 2, amber);
  cell('cheek');
  path('M1 1L119 3 127 17 127 87 28 87 8 68Z', metal(4, 84, '#122031', '#657286', '#0f1926', '#06101e'), dark);
  path('M4 4L110 8 123 20 121 41 82 43 71 57 30 43Z', metal(5, 57, '#fff', '#dce5ed', '#9aabbf', '#424d64'), dark);
  path('M15 22L86 29 75 40 30 35Z', steel);
  path('M36 29L71 32 67 34 38 32Z', '#c5f8ff');
  path('M79 51L89 40 122 39 122 79 105 76Z', alloy(39, 77), dark);
  path('M82 54L92 44H117V64H96Z', dark);
  for (let i = 0; i < 4; i++) rect(96 + 5 * i, 47, 2, 14, steel);
  path('M17 53L46 65 93 71 107 81H34Z', metal(56, 81, steel, dark, steel));
  path('M33 66L73 72 79 75 40 72Z', edge);
  rect(119, 28, 3, 46, amber);
  cell('hinge');
  path('M1 1H80L68 29 35 45 4 41Z', metal(2, 44, edge, '#e9edf7', '#415167', dark), dark);
  path('M11 28L69 13 65 21 18 35Z', steel);
  rect(14, 12, 23, 2, '#e2feff');
  cell('sill');
  path('M1 2H157L173 12 167 20H1Z', metal(1, 20, edge, '#495666', dark, steel), dark);
  for (let i = 1; i < 157; i += 7) path('M' + (i + 3) + ' 3h4l-3 7h-4Z', dark);
  rect(2, 11, 166, 1, edge);
  for (let i = 5; i < 160; i += 22) {
    rect(i, 13, 13, 3, '#e7801a');
    rect(i, 13, 10, 1, '#ffefa9');
  }
  return canvas.toDataURL();
}
