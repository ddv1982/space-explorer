import { execFileSync } from 'node:child_process';
import { surfaces, type Surface } from '../../src/config/surfaces';
import { createSeededRandom } from '../../src/utils/seededRandom';
import { iceEdge, ridge } from './cyclones';
import { field, mix, smooth, writeWebP } from '../worldBake';

// Highest solid silhouette at 20 px intervals on a 360 × 180 proof. Slopes
// occlude the moving sky. Keep open air at the centre of arches and bridges.
type Profile = [number[], number[], number[]];
// prettier-ignore
const skyline: Record<Exclude<Surface['event'], 'shoal'>, Profile> = {
  leviathan: [
    [54,58,57,72,75,73,78,72,61,55,61,54,52,36,26,16,12,8,2],
    [69,70,78,82,86,92,95,96,98,97,96,96,93,85,81,77,73,71,69],
    [0,0,0,0,0,26,41,55,47,38,44,54,44,40,21,0,0,0,0]],
  embers: [
    [70,69,66,74,76,78,76,66,64,70,68,61,68,74,76,79,71,69,70],
    [69,71,77,71,76,73,69,60,52,51,50,59,64,72,72,66,55,75,66],
    [23,31,34,48,53,37,41,45,33,38,39,47,61,75,71,58,48,44,47]],
  clock: [
    [69,73,72,67,75,55,35,23,16,9,13,22,39,63,71,72,71,64,68],
    [36,46,53,62,70,70,52,42,37,8,24,44,61,68,70,60,45,41,43],
    [23,46,62,65,72,68,63,44,36,34,31,45,58,67,73,67,48,41,39]],
  nursery: [
    [0,0,0,0,14,24,18,14,21,32,24,14,9,17,60,48,40,37,32],
    [66,62,70,77,70,76,66,57,47,37,29,30,28,69,71,64,58,44,34],
    [0,0,0,21,55,65,51,43,33,25,24,32,49,60,68,64,44,35,31]],
  beacon: [
    [89,92,84,83,82,78,72,61,56,47,37,32,31,40,73,80,77,84,85],
    [86,91,94,96,95,94,82,73,64,61,63,68,62,55,52,48,44,40,39],
    [61,24,62,66,80,84,80,70,66,36,58,69,83,83,78,68,55,40,30]],
  choir: [
    [41,52,50,42,58,62,77,78,76,69,38,76,85,86,79,62,55,49,38],
    [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],
    [73,63,73,85,84,86,89,87,86,89,85,90,81,80,74,68,73,67,61]],
  windows: [
    [0,0,0,12,26,33,52,56,59,42,57,55,47,31,29,20,7,0,0],
    [24,43,57,69,71,77,76,57,45,40,9,44,64,74,76,65,61,47,36],
    [0,14,24,36,47,57,46,46,33,42,29,51,75,74,68,65,45,50,43]],
  sails: [
    [60,45,19,42,58,54,8,47,53,50,61,45,47,79,78,87,83,78,75],
    [69,60,67,78,58,38,25,30,16,12,5,26,25,40,67,56,67,55,60],
    [0,24,22,41,53,49,53,38,19,30,27,37,45,38,52,78,65,38,31]],
  gravity: [
    [85,86,86,92,89,108,109,91,84,82,86,97,95,110,87,87,76,80,70],
    [51,66,85,93,102,97,100,75,57,10,52,77,87,103,91,93,78,55,60],
    [71,103,107,93,86,85,101,93,101,106,108,104,96,101,98,106,87,85,72]],
  garden: [
    [17,22,40,55,59,69,57,46,36,23,34,41,68,76,71,56,55,66,57],
    [24,33,44,47,62,63,49,40,31,26,42,49,66,65,58,58,40,30,23],
    [26,35,58,60,56,45,35,42,59,71,75,86,86,85,76,72,68,62,61]],
  suns: [
    [68,75,65,68,61,38,12,60,73,80,80,81,85,80,68,58,42,72,81],
    [67,50,65,59,70,74,68,54,39,33,23,52,64,89,91,83,75,67,53],
    [75,73,78,77,74,73,76,62,60,32,64,72,78,78,69,65,77,75,73]],
  migration: [
    [45,58,75,74,47,54,60,66,76,80,95,94,89,83,76,73,66,61,51],
    [85,81,89,93,93,98,84,72,64,47,53,66,85,96,91,93,80,70,66],
    [75,80,75,69,59,51,43,40,39,26,20,38,60,57,74,75,64,57,64]],
  dawn: [
    [14,39,47,61,74,71,61,33,29,68,41,27,57,74,68,60,49,37,19],
    [33,37,52,64,48,56,44,32,22,15,28,49,68,69,69,56,61,31,34],
    [60,77,81,85,86,92,91,84,88,91,81,89,92,87,84,80,70,73,62]],
};

// Lumen Gate has a blue sky by day, which shows every gap along the ridge. Its towers, spires
// and crystals are traced in a 1000 × 500 proof.
// prettier-ignore
const fjord = [
  [[0,37],[40,38],[49,44],[54,90],[65,87],[95,85],[109,94],[111,106],[132,109],[150,106],[172,105],[197,114],
    [200,150],[206,165],[220,168],[292,172],[295,183],[301,186],[312,194],[316,210],[320,204],[340,207],
    [370,207],[389,201],[407,214],[425,220],[450,224],[460,220],[480,217],[495,218],[515,212],[530,208],
    [540,208],[549,206.5],[555,204],[560.4,200],[564.3,195],[566.6,190],[567.2,172],[569,164],[573,158],
    [576,164],[578,171],[578.3,191],[580.7,201],[584.7,208],[590,215],[596.5,220],[605,226],[625,234],[645,234],
    [670,230],[682,226],[697,234],[740,239],[780,245],[800,238],[845,235],[870,228],[895,229],[900,240],
    [915,243],[960,245],[995,237],[1000,237]],
  [[0,146],[45,152],[80,160],[97,172],[120,169],[145,165],[150,181],[172,189],[185,189],[197,197],[227.2,199.5],
    [228.6,208.5],[236,208],[249,206.5],[259,208.5],[266,208],[269.4,203.7],[277,206.5],[286,203],[288,197],[291,195],[297,195],[340,187],[365,192],[395,196],[410,185],[425,181],
    [435,165],[445,152],[460,146],[495,150],[512,155],[522,142],[535,132],[550,115],[590,119],[615,125],
    [627,131],[660,120],[665,105],[675,91],[707,89],[712,77],[745,75],[772,71],[795,62],[812,70],[816,61],
    [850,57],[897,54],[902,42],[925,36],[928,22],[950,14],[1000,11]],
  [[0,196],[30,192],[45,186],[65,181],[87,192],[110,192],[130,186],[150,187],[185,170],[215,181],[232,183],
    [250,192],[262,192],[265,177],[295,178],[299,161],[320,160],[325,139],[347,135],[350,122],[367,106],
    [382,117],[387,124],[400,111],[425,92],[426,125],[428,142],[432,131],[445,117],[446,127],[460,111],
    [465,122],[475,116],[479,90],[492,80],[498,60],[500,45],[502,60],[507,80],[521,90],[525,116],[530,120],
    [544,114],[550,131],[565,129],[572,150],[582,150],[595,165],[602,182],[609,160],[624,180],[631,176],
    [640,192],[655,205],[665,204],[680,212],[690,220],[710,216],[730,204],[745,197],[760,194],[772,202],
    [776,205],[795,210],[825,207],[850,216],[870,212],[895,211],[915,220],[935,220],[952,217],[980,230],
    [1000,234]],
];

// Parts of the trace that are exact already: the lighthouse, and faint hills whose own edge is
// weaker than the cloud below them.
const exact = [
  [540, 612],
  [226, 295],
  [0, 0],
];

// Major light sources in the same proof coordinates, including both suns.
const lights: Record<Surface['event'], [number[], number[], number[]]> = {
  shoal: [[205], [221], [180]],
  leviathan: [[165], [180], [180]],
  embers: [[181], [177], [182]],
  clock: [[184], [184], [180]],
  nursery: [[159], [202], [188]],
  beacon: [[80], [81], [193]],
  choir: [[195], [195], [190]],
  windows: [[180], [191], [180]],
  sails: [[196], [180], [180, 305]],
  gravity: [[183], [202], [180]],
  garden: [[182], [184], [244]],
  suns: [
    [177, 204],
    [223, 243],
    [148, 212],
  ],
  migration: [[190], [189], [180]],
  dawn: [[180], [181], [180]],
};

// The hand trace is close, but a blue sky needs the exact edge. In every column, take the row
// where the painting changes most from above to below, without tearing the line apart.
function snap(points: number[][], region: number) {
  const width = 512,
    fine = 2 * width,
    height = 1024,
    span = 26;
  const file = `public/assets/hd/1-${region}.webp`;
  const art = execFileSync(
    'ffmpeg',
    [
      '-v',
      'error',
      '-i',
      file,
      '-vf',
      `scale=${fine}:${height}:flags=area`,
      '-f',
      'rawvideo',
      '-pix_fmt',
      'rgb24',
      '-',
    ],
    { maxBuffer: fine * height * 3 }
  );
  // The shader reads the first and last column at the very edges of the painting.
  const contrast = (column: number, y: number) => {
    const x = Math.min(fine - 1, Math.floor((column / (width - 1)) * fine));
    let sum = 0;
    for (let k = 0; k < 3; k++) {
      let change = 0;
      for (let d = 0; d < 5; d++) {
        const above = Math.max(0, y - 1 - d),
          below = Math.min(height - 1, y + d);
        change += art[(above * fine + x) * 3 + k] - art[(below * fine + x) * 3 + k];
      }
      sum += Math.abs(change) / 5;
    }
    return sum;
  };
  const rows = 2 * span + 1;
  const [start, end] = exact[region].map((x) => (x / 1000) * (width - 1));
  const line = Array.from({ length: width }, (_, x) => Math.round(ridge(points, x / (width - 1)) * height));
  const from: Int16Array[] = [];
  let best = new Float32Array(rows);
  for (let x = 0; x < width; x++) {
    const fixed = x > start && x < end;
    const next = new Float32Array(rows),
      came = new Int16Array(rows);
    for (let j = 0; j < rows; j++) {
      let top = -Infinity;
      for (let i = 0; i < rows; i++) {
        const score = best[i] - 5 * Math.abs(i - j);
        if (score > top) {
          top = score;
          came[j] = i;
        }
      }
      const off = j - span;
      next[j] = fixed && off ? -1e6 : top + contrast(x, Math.max(1, line[x] + off)) - 2.2 * Math.abs(off);
    }
    from.push(came);
    best = next;
  }
  let j = best.indexOf(Math.max(...best));
  for (let x = width - 1; x >= 0; x--) {
    line[x] += j - span;
    j = from[x][j];
  }
  return line.map((y) => Math.max(0, y) / height);
}

function proof(heights: number[], u: number) {
  const column = u * (heights.length - 1);
  const index = Math.min(heights.length - 2, Math.floor(column));
  return mix(heights[index], heights[index + 1], column - index) / 180;
}

// A toroidal field keeps the two independently advected cloud decks seamless.
function periodic(x: number, y: number, frequency: number) {
  const at = (u: number, v: number) => field(u * frequency, v * frequency * 0.5);
  return mix(mix(at(x, y), at(x - 1, y), smooth(x)), mix(at(x, y - 1), at(x - 1, y - 1), smooth(x)), smooth(y));
}

export function atmosphere(shores: Float32Array[]) {
  const random = createSeededRandom('wind');
  const coast = fjord.map(snap);
  const pixels = new Uint8ClampedArray(512 * 298 * 4);
  function put(x: number, y: number, r: number, g: number, b: number) {
    pixels.set([r * 255, g * 255, b * 255, 255], (y * 512 + x) * 4);
  }
  for (let x = 0; x < 512; x++) {
    const u = x / 511;
    for (let y = 0; y < 256; y++) {
      const v = y / 255;
      put(
        x,
        y,
        0.5 + 0.55 * periodic(u, v, 8),
        0.5 + 0.5 * periodic(u, v, 23),
        random() < 0.006 ? 0.4 + 0.6 * random() : 0
      );
    }
    for (const [i, world] of surfaces.entries()) {
      for (let region = 0; region < 3; region++) {
        const row = 3 * i + region;
        const beams = lights[world.event][region].reduce((sum, source) => {
          const dx = (u * 360 - source) / 5;
          return sum + 1 / (1 + dx * dx);
        }, 0);
        const edge =
          world.event === 'shoal'
            ? coast[region][x]
            : world.event === 'leviathan' && region < 2
              ? iceEdge(region, u)
              : proof(skyline[world.event][region], u);
        put(x, 256 + row, edge, shores[row][x], beams);
      }
    }
  }
  writeWebP('atmosphere', 512, 298, new Uint8Array(pixels.buffer), ['-lossless'], 'regions');
}
