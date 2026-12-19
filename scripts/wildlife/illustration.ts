// Orthographic cutouts. Project each wing bone before painting overlapping vanes,
// then bake the complete wingbeat. No vector or 3D work runs on the player's device.
import { Vector3 } from 'three';
import type { Surface } from '../../src/config/surfaces';
type Species = Surface['event'];
type Coat = [shadow: string, back: string, edge: string, belly: string, signal: string];
const coats: Record<Species, Coat> = {
  shoal: ['#101936', '#267398', '#92eaff', '#f0f8ff', '#7cfff4'],
  leviathan: ['#101d45', '#3671a3', '#63dafa', '#e4fbff', '#a2fffe'],
  embers: ['#180f2b', '#682136', '#ff6529', '#f3ac6b', '#ffca57'],
  clock: ['#111936', '#95522b', '#ffd178', '#ffeecc', '#70f5fb'],
  nursery: ['#161441', '#81358d', '#ff8bb2', '#ffe0c5', '#fff391'],
  beacon: ['#251536', '#ae573d', '#f69e5b', '#ffe5ab', '#ffedac'],
  choir: ['#261443', '#755ac5', '#f09dff', '#ffe8ff', '#9bfff9'],
  windows: ['#120f32', '#46377a', '#9a8fea', '#e2d9ff', '#ffc77c'],
  sails: ['#41242f', '#c07c1d', '#ffdf52', '#ffffd7', '#fffaaf'],
  gravity: ['#140f30', '#5833af', '#bc77ff', '#e1eaff', '#85f4ff'],
  garden: ['#111849', '#24669a', '#ff87cc', '#ffddd8', '#fff3b1'],
  suns: ['#101537', '#2a8bad', '#7ef2dc', '#fff5d5', '#ffbf72'],
  migration: ['#141831', '#325581', '#6ac9c4', '#d6eedf', '#78fff9'],
  dawn: ['#432038', '#c85c34', '#ffe9a4', '#fffff6', '#fff398'],
};
const { sin, cos, PI } = Math;
const axis = new Vector3(1, 0, 0);
export function render({
  event: id,
  speciesFrame: { frameWidth: w, frameHeight: h },
}: Pick<Surface, 'event' | 'speciesFrame'>) {
  const canvas = document.createElement('canvas');
  canvas.width = 4 * w;
  canvas.height = 3 * h;
  const atlas = canvas.getContext('2d')!;
  const tile = document.createElement('canvas');
  tile.width = 1024;
  tile.height = 640;
  const c = tile.getContext('2d')!;
  c.scale(4, 4);
  const [dark, mid, rim, pale, glint] = coats[id];
  const sea = ['leviathan', 'nursery', 'suns'].includes(id);
  const moth = id === 'choir',
    owl = id === 'windows',
    metal = id === 'clock';
  function wash(x: number, y: number, dx: number, dy: number, ...colours: string[]) {
    const g = c.createLinearGradient(x, y, x + dx, y + dy);
    colours.forEach((v, i) => g.addColorStop(i / (colours.length - 1), v));
    return g;
  }
  function shape(path: string, fill: string | CanvasGradient) {
    c.fillStyle = fill;
    c.fill(new Path2D(path));
  }
  function oval(x: number, y: number, w: number, h: number, fill: string | CanvasGradient) {
    c.fillStyle = fill;
    c.beginPath();
    c.ellipse(x, y, w, h, 0, 0, PI * 2);
    c.fill();
  }
  function fire(x: number, y: number, r: number) {
    const g = c.createRadialGradient(x, y, 0, x, y, 4 * r);
    g.addColorStop(0, glint);
    g.addColorStop(1, glint + '00');
    oval(x, y, r * 4, r * 4, g);
    oval(x, y, r, r, '#ffffeb');
  }
  function wing(t: number, near: boolean) {
    // Bend the wrist behind the shoulder; the primaries trail the wrist.
    const beat = cos(t),
      wrist = cos(t - 0.55);
    const tip = new Vector3(-34, 3, 68).applyAxisAngle(axis, 0.2 + beat * 0.88);
    const spread = owl ? 1.06 : id === 'gravity' ? 0.79 : id === 'beacon' ? 0.68 : id === 'sails' ? 0.62 : 1;
    const elbow = -tip.y;
    const dy = -elbow + (near ? 0.3 : -0.3) * tip.z - 4;
    const dx = near ? -20 : 24;
    c.save();
    c.translate(154, 79);
    if (!near) c.globalAlpha = 0.84;
    if (moth) {
      c.scale(1, (near ? 1 : -1) * (0.73 + 0.24 * beat));
      shape(
        'M2 0 Q-16 -57 -86 -68 Q-127 -29 -69 -18 Q-114 2 -101 22 Q-74 35 -57 4Z',
        wash(-96, -55, 64, 70, pale, mid, rim, mid, dark)
      );
      for (const [x, y] of [
        [-77, -40],
        [-78, 6],
      ]) {
        oval(x, y, 16, 14, dark);
        oval(x, y, 12, 10, rim);
        oval(x, y, 9, 8, mid);
        fire(x, y, 4);
      }
      for (let i = 0; i < 8; i++) fire(-92 + i * 8, -52 + i * i * 0.49, 1.4);
      c.restore();
      return;
    }
    const count = metal ? 7 : owl ? 14 : id === 'sails' ? 5 : 10;
    for (let i = 0; i < count; i++) {
      const u = i / (count - 1);
      const long = id === 'garden' || id === 'dawn' || id === 'shoal' || id === 'gravity';
      const span = spread * (1 - 0.94 * u ** 1.45);
      const x = dx * (1 - u) - (long ? 62 + 35 * u : 33 + 58 * u) + (near ? 1 : -1) * tip.z * 0.19;
      const y = dy * span - 10 * wrist * span + (near ? 7 : -6) * u;
      const root = 15 - u * 32;
      const wide = metal ? 8 : owl ? 13 : 10;
      const bend = (near ? -1 : 1) * wrist * 6;
      c.save();
      c.translate(root, 0);
      const angle = Math.atan2(y, x - root);
      c.rotate(angle);
      const l = Math.hypot(x - root, y);
      c.scale(l / 100, ((near ? 1 : -1) * wide) / 10);
      shape(
        'M-3 0 Q20 -16 54 -9 Q80 -4 100 ' + bend + ' Q72 12 32 8 Q8 6 -3 0',
        wash(0, 0, 100, 0, dark, near ? mid : dark, mid, near ? rim : mid, pale)
      );
      shape('M9 -2 Q45 -12 100 ' + bend + ' Q47 -8 9 -2', near ? rim + 'b0' : rim + '50');
      shape('M2 -1 Q36 -13 71 -1 Q42 -4 5 5', wash(0, 0, 71, 0, mid, dark, mid + '25'));
      shape('M17 0 Q63 -3 95 ' + bend + ' Q62 0 17 0', pale + '88');
      if (metal) {
        shape('M30 -8 L34 -8 L34 8 L30 8Z', dark);
        fire(32, 0, 1.9);
      } else if (near) oval(60, 0, 3.8, 1.2, glint + 'cc');
      c.restore();
    }
    if (metal) {
      oval(0, 0, 10, 10, dark);
      oval(0, 0, 8, 8, rim);
      oval(0, 0, 6, 6, mid);
      fire(0, 0, 3);
    }
    c.restore();
  }
  function bird(t: number) {
    const wave = sin(t - 0.5);
    if (!moth)
      for (const side of [-1, 1]) {
        const length = id === 'gravity' || id === 'dawn' || id === 'garden' ? 97 : owl ? 38 : metal ? 60 : 76;
        c.save();
        c.translate(109, 82);
        c.scale(length / 82, side);
        for (let i = 0; i < (owl ? 5 : 3); i++) {
          const end = (owl ? 23 : id === 'garden' ? 37 : id === 'shoal' ? 32 : 18) - i * 6 + wave * 7;
          shape(
            'M6 -3 Q-37 ' + end * 0.1 + ' -91 ' + end + ' Q-45 ' + (end + 2) + ' 9 2Z',
            wash(-88, 0, 91, 0, pale, rim, mid, dark)
          );
        }
        c.restore();
      }
    wing(t, false);
    if (moth) {
      oval(144, 80, 54, 10, wash(0, 69, 0, 20, pale, mid, dark));
      for (let i = 0; i < 7; i++) fire(98 + i * 8, 79, 1.7);
      oval(191, 76, 11, 11, dark);
      fire(196, 74, 4);
      for (const y of [31, 45]) {
        shape('M182 73 Q207 20 231 ' + y + ' Q209 25 182 73', pale);
        fire(231, y, 2);
      }
      wing(t, true);
      return;
    }
    const w = owl ? 30 : id === 'sails' ? 10 : 16;
    oval(142, 81, 56, w, wash(0, 81 - w, 0, 2 * w, rim, mid, dark, mid, pale));
    shape('M84 82 Q120 73 144 81 Q183 89 198 73 Q189 109 141 98 Q109 90 84 82', wash(0, 83, 0, 18, mid, pale, rim));
    const head = owl ? 24 : 14;
    oval(186, 73, head * 1.25, head, wash(0, 73 - head, 0, head * 2, rim, mid, dark));
    if (owl) {
      for (const x of [180, 201]) {
        shape('M' + (x - 10) + ' 68 l-7 -26 l25 17Z', mid);
        oval(x, 71, 12, 16, pale);
        oval(x, 69, 9, 10, dark);
        oval(x, 69, 7, 7, glint);
        oval(x + 1, 69, 5, 6, dark);
        fire(x + 3, 66, 1.4);
      }
      shape('M187 75 L196 75 L191 86Z', rim);
    } else {
      const beak = id === 'beacon' ? 244 : id === 'gravity' ? 237 : 219;
      shape('M191 69 L' + beak + ' 75 L193 79Z', wash(0, 69, 0, 10, pale, id === 'embers' ? rim : '#ca8d54', dark));
      shape('M197 75 Q177 76 156 56 Q174 65 193 62 Q201 65 197 75', dark);
      shape('M194 64 Q175 56 152 58 Q169 62 175 66Z', rim);
      shape('M199 75 Q185 76 164 72 Q183 94 199 75', pale);
      oval(191, 69, 5, 5, dark);
      fire(192, 68, 2.1);
      if (id === 'dawn' || id === 'embers')
        for (let i = 0; i < 5; i++)
          shape('M189 64 Q157 62 ' + (132 + i * 8) + ' ' + (49 - i * 4) + ' Q182 49 189 64', i % 2 ? rim : pale);
    }
    wing(t, true);
  }
  // Nacre's cloud rays ride rising air. Long, swept wings flex at the
  // wrist and two narrow streamers trail the turn, without a swimming tail.
  function glider(t: number) {
    for (const side of [-1, 1]) {
      const end = 81 + side * 13 + 6 * sin(t - 1);
      shape(
        `M130 80 Q95 70 53 ${end} Q29 ${end + 4} 9 ${end - 6} Q46 ${end + 12} 83 ${end - 1} L136 87Z`,
        wash(10, 80, 113, 0, pale, rim, mid, dark)
      );
    }
    function sail(near: boolean) {
      // The far wing is foreshortened. Both wrists rise together.
      const offset = near ? 1 : -1;
      const tip = offset * 37 - 31 * cos(t - 0.65);
      const elbow = offset * 28 - 21 * cos(t);
      const x = near ? -119 : -76;
      c.save();
      c.translate(173, 80);
      shape(
        `M30 0 Q-3 ${elbow * 1.6} ${x} ${tip} C${x + 48} ${tip * 0.9} -74 ${elbow * 0.45} -97 0 Q-33 ${-5 * offset} 30 0`,
        wash(0, 0, x, tip, dark, near ? mid : dark, mid, rim, pale)
      );
      shape(`M30 0 Q-3 ${elbow * 1.6} ${x} ${tip} Q-10 ${elbow * 1.35} 30 0`, pale);
      for (let j = 1; j <= 6; j++) {
        const u = j / 7;
        const y = 2 * (1 - u) * u * elbow * 1.6 + u * u * tip;
        const dx = 30 * (1 - u) ** 2 - 6 * u * (1 - u) + u * u * x;
        shape(`M${dx} ${y} Q${dx - 4} ${y * 0.6} -84 0 Q${dx - 7} ${y * 0.62} ${dx} ${y}`, rim + '8c');
        oval(dx - 2, y * 0.77, 2, 1.1, glint);
      }
      c.restore();
    }
    sail(false);
    shape(
      'M64 82 C115 80 157 55 206 70 L237 78 Q213 79 207 84 Q178 101 132 87Z',
      wash(0, 64, 0, 29, pale, rim, mid, dark, pale)
    );
    shape('M130 78 Q174 67 204 76 L238 66 Q207 82 192 81Z', wash(132, 70, 102, 0, mid, rim, pale));
    sail(true);
    fire(204, 78, 2.1);
  }
  function marine(t: number) {
    const ray = id === 'nursery' || id === 'suns',
      ice = id === 'leviathan';
    const flex = sin(t - 0.6) * 12;
    const fin = (near: boolean) => {
      c.save();
      c.translate(155, 80);
      c.rotate((near ? -1 : 1) * (0.2 + 0.42 * cos(t)));
      c.scale(ray ? 1.27 : 0.93, near ? -1 : 1);
      const wave = sin(t - 0.8) * 11;
      if (ray) shape('M41 0 Q15 -41 -76 -44 Q-23 -16 -81 -7 L-29 7Z', wash(0, 0, 0, -49, dark, mid, rim, pale));
      const n = ice ? 4 : 3;
      for (let i = 0; i < n; i++) {
        const d = wave - 29 + i * 6;
        const x = -43 - i * 6;
        shape(
          'M' + (16 - i * 6) + ' 0 Q-10 ' + d + ' ' + x + ' ' + d + ' Q-38 7 -8 7Z',
          wash(0, 0, x, d, dark, mid, rim, pale)
        );
        shape('M0 0 Q-27 ' + (d + 7) + ' ' + x + ' ' + d + ' Q-24 ' + (d + 3) + ' 0 0', glint + '8a');
      }
      c.restore();
    };
    fin(false);
    c.save();
    c.translate(66, 81 + flex);
    c.rotate(-flex / 45);
    if (id === 'nursery') shape('M11 0 Q-45 26 -58 -4 Q-44 15 11 -4', glint);
    else
      for (const side of [-1, 1]) {
        c.save();
        c.scale(1, side);
        shape('M12 0 C-9 -5 -12 -32 -51 -34 Q-25 -21 -34 -12 Q-20 -2 12 0', wash(0, 0, -47, -30, mid, dark, rim, pale));
        c.restore();
      }
    c.restore();
    if (ice)
      for (let i = 0; i < 8; i++) {
        const x = 89 + i * 11;
        shape(
          'M' + x + ' 68 q-4 -24 -20 ' + (-29 - sin(i * 0.6) * 11) + ' q22 3 35 26Z',
          wash(x, 69, 0, -36, mid, rim, pale)
        );
      }
    const body = new Path2D(
      ray
        ? 'M43 ' +
            (82 + flex) +
            ' Q122 78 149 64 Q184 53 219 76 L236 67 L224 83 L235 91 Q216 84 186 96 Q140 96 43 ' +
            (86 + flex) +
            'Z'
        : 'M47 ' +
            (82 + flex) +
            ' C104 ' +
            (83 + flex) +
            ' 106 48 171 51 C209 49 234 64 234 84 Q232 112 176 114 C114 114 105 ' +
            (82 + flex) +
            ' 47 ' +
            (86 + flex) +
            'Z'
    );
    c.save();
    c.clip(body);
    c.fillStyle = wash(0, 48, 0, 65, pale, rim, mid, dark, dark, mid);
    c.fillRect(0, 0, 256, 160);
    for (let i = 0; i < 59; i++) {
      const x = 95 + ((i * 53) % 140);
      oval(x, 53 + ((i * 47) % 31), i % 4 ? 1 : 3.1, 0.8, glint + '92');
    }
    shape('M62 88 Q105 77 163 94 Q209 102 241 81 V122 H70Z', wash(0, 88, 0, 28, mid, pale, rim));
    for (let i = 0; i < 14; i++) {
      const x = 134 + i * 7;
      shape('M' + x + ' 95 q9 10 2 22 q10 -10 -2 -22', mid + '9f');
    }
    c.restore();
    for (let i = 0; i < 10; i++)
      fire(115 + i * 10, 80 - (ray ? 3 : 8) * cos(i * 0.4 + sin(t) * 0.5), 1 + (i % 3) * 0.38);
    oval(210, 81, 6, 4, dark);
    fire(211, 80, 2.6);
    fin(true);
  }
  for (let frame = 0; frame < 12; frame++) {
    const t = (frame * PI) / 6;
    c.clearRect(0, 0, 256, 160);
    c.save();
    c.translate(128, 80 + sin(t) * 1.6);
    c.scale(0.95, sea ? 0.79 : 0.76);
    c.translate(-128, -80);
    if (id === 'migration') glider(t);
    else if (sea) marine(t);
    else bird(t);
    c.restore();
    atlas.drawImage(tile, (frame % 4) * w, Math.floor(frame / 4) * h, w, h);
  }
  const rgba = atlas.getImageData(0, 0, canvas.width, canvas.height).data;
  for (let y = 0; y < canvas.height; y++)
    for (let x = 0; x < canvas.width; x++) {
      if ((x % w < 2 || x % w > w - 3 || y % h < 2 || y % h > h - 3) && rgba[(y * canvas.width + x) * 4 + 3] > 3)
        throw new Error(id + ' clipped at ' + x + ',' + y);
    }
  return canvas.toDataURL();
}
window.renderSpecies = render;
