/// <reference types="bun" />
/** bun scripts/renderWorlds.ts — bake the expedition's spherical terrain and interstellar dust with cwebp. */
import { filmic, ringTransmission } from './planetLighting';
import { getPlanetIntermissionProfile } from '../src/scenes/planetIntermission/planetProfiles';
import { spawnSync } from 'node:child_process';
import { createSeededRandom } from '../src/utils/seededRandom';

const random = createSeededRandom('expedition');
const samples = Float32Array.from({ length: 65536 }, () => random() * 2 - 1);
const clamp = (x: number) => Math.max(0, Math.min(1, x));
const smooth = (x: number) => x * x * (3 - 2 * x);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
function noise(x: number, y: number) {
  const u = Math.floor(x),
    v = Math.floor(y);
  const i = u + v * 256;
  const a = smooth(x - u),
    b = smooth(y - v);
  return mix(
    mix(samples[i & 65535], samples[(i + 1) & 65535], a),
    mix(samples[(i + 256) & 65535], samples[(i + 257) & 65535], a),
    b
  );
}
function field(x: number, y: number, gain = 0.56) {
  let f = 0,
    amplitude = 0.55;
  for (let i = 0; i < 8; i++) {
    f += amplitude * noise(x, y);
    const next = 1.69 * x - 1.17 * y + 18;
    y = 1.17 * x + 1.69 * y + 7;
    x = next;
    amplitude *= gain;
  }
  return f;
}

function bake(name: string, width: number, height: number, shade: (x: number, y: number) => number[]) {
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      rgba.set(shade((2 * x + 1 - width) / width, (2 * y + 1 - height) / height), (x + y * width) * 4);
    }
  const header = Buffer.from(`P7\nWIDTH ${width}\nHEIGHT ${height}\nDEPTH 4\nMAXVAL 255\nTUPLTYPE RGB_ALPHA\nENDHDR\n`);
  const result = spawnSync(
    'cwebp',
    ['-quiet', '-q', name === 'dust' ? '89' : '83', '-o', `public/assets/planets/${name}.webp`, '--', '-'],
    {
      input: Buffer.concat([header, new Uint8Array(rgba.buffer)]),
    }
  );
  if (result.status !== 0) throw new Error(result.stderr.toString());
}

// Dark and light terrain and solar elevation on the camera axis.
const worlds = [
  ['ocean', 0x17402d, 0xc5ac78, 0.12],
  ['ocean', 0x217785, 0x97e2dd, 0.38],
  ['volcanic', 0x241920, 0x8d665a, -0.23],
  ['gas', 0x734339, 0xffe6bc, 0.36],
  ['ocean', 0x69354d, 0xc47767, 0.08],
  ['rock', 0x463d3a, 0xbfb5a4, 0.17],
  ['gas', 0x442d69, 0xdfd4eb, -0.12],
  ['rock', 0x2a2634, 0x9494a9, -0.7],
  ['volcanic', 0x272d24, 0xab9f65, 0.22],
  ['volcanic', 0x181329, 0x776b98, -0.42],
] as const;

// Twist a weather field around a storm eye. The influence falls off smoothly into the jet stream.
function cyclone(x: number, y: number, radius: number, spin: number) {
  const theta = spin * Math.exp(-(x * x + y * y) / (radius * radius));
  return [x * Math.cos(theta) - y * Math.sin(theta), x * Math.sin(theta) + y * Math.cos(theta)];
}

function weather(u: number, v: number, gas: boolean, index: number) {
  const [east, y] = cyclone(
    u + 0.29 - (index % 3) * 0.15,
    v + 0.08 + (index % 4) * 0.13,
    gas ? 0.17 : 0.115,
    (gas ? 3.5 : 4.7) * (index % 2 ? -1 : 1)
  );
  const x = east + index * 3.7;
  const front = field(x * 5, y * 6);
  const gust = field(x * 19, y * 23);
  const curl = field(8 * x + front, 8 * y + gust, 0.6);
  const cloud = field(14 * x + front * 4 + curl, y * (gas ? 82 : 22) + front * 2 + gust * 0.9, 0.67);
  if (gas) {
    const latitude = y + 0.024 * front + 0.008 * gust;
    return clamp(0.55 + noise(latitude * 21, 3) * 0.3 + noise(latitude * 94, 5) * 0.13 + 0.44 * cloud + 0.13 * curl);
  }
  const bands = field(6 * x + 2 * front, 7 * y + gust);
  return clamp((cloud + 0.67 * bands + 0.28 * curl - 0.015) * 1.6);
}

// Impact bowls and raised rims at three scales on the airless moons.
function craters(u: number, v: number) {
  let height = 0;
  for (const scale of [6, 21, 65]) {
    const x = u * scale,
      y = v * scale;
    const seed = Math.floor(x) + 256 * Math.floor(y);
    const dx = x - Math.floor(x) - 0.5 - samples[seed & 65535] * 0.13;
    const dy = y - Math.floor(y) - 0.5 - samples[(seed + 475) & 65535] * 0.13;
    const radius = 0.2 + samples[(seed + 915) & 65535] * 0.14;
    const r = Math.hypot(dx, dy) / radius;
    height += ((Math.exp(-((r - 1) ** 2) * 60) - clamp(1 - r * r)) * radius) / scale;
  }
  return height;
}

worlds.forEach(([kind, low, high, phase], i) => {
  const gas = kind === 'gas',
    ocean = kind === 'ocean',
    rock = kind === 'rock';
  const size = 1024;
  const elevation = new Float32Array(size * size);
  const clouds = new Float32Array(size * size);
  const sunX = -Math.cos(0.62) * Math.sqrt(1 - phase * phase),
    sunY = -Math.sin(0.62) * Math.sqrt(1 - phase * phase);
  const sky = getPlanetIntermissionProfile(i + 1).light;
  const transmission = ringTransmission(i + 1, sunX, sunY, phase);
  const tilt = ((i % 3) - 1) * 0.26 + 0.09;
  bake(`planet-${String(i + 1).padStart(2, '0')}`, size, size, (x, y) => {
    const r = Math.hypot(x, y);
    if (r > 1) return [0, 0, 0, 0];
    const z = Math.sqrt(1 - r * r);
    const sun = sunX * x + sunY * y + phase * z;
    const sunlight = transmission(x, y, z);
    const day = Math.sqrt(clamp(sun + 0.021)) * smooth(clamp((sun + 0.1) * 7)) * sunlight;
    const u = (x * Math.cos(tilt) - y * Math.sin(tilt)) / (0.66 + z);
    const v = Math.asin(y * Math.cos(tilt) + x * Math.sin(tilt));
    const a = u + i * 13,
      b = v * 0.63;
    const drift = field(a * 4, b * 4);
    const basin = field(a * 5 + drift, b * 5 + field(7 * a, 7 * b) * 0.55, 0.59);
    const mountain = 1 - Math.abs(field(a * 23 + basin * 2, b * 23 + drift, 0.68));
    const land = basin + 0.19 * drift - (i === 1 ? 0.27 : i === 4 ? 0.14 : 0.135);
    const sea = ocean ? clamp(-land * 120) : 0;
    const snow = ocean ? clamp((Math.abs(v) + 0.29 * basin - 1.09) * 8) : 0;
    const foam = sea * Math.exp(land * 17);
    const water = i === 4 ? 0x064952 : 0x012754;
    // Heights are sampled in raster order. Adjacent sunward samples give terrain relief
    // and the cloud layer casts a displaced shadow onto the surface below.
    const pixel = Math.floor(((y + 1) * size) / 2) * size + Math.floor(((x + 1) * size) / 2);
    const terrain = (1 - sea) * (mountain ** 4 * 0.22 + land * 0.4) + (rock ? craters(a, b) * 12 : 0);
    elevation[pixel] = terrain;
    const slope = (terrain * 2 - (elevation[pixel - size] ?? 0) - (elevation[pixel - 1] ?? 0)) * z;
    const cloud = rock ? 0 : weather(u, v, gas, i) * (gas || ocean ? 1 : 0.28);
    clouds[pixel] = cloud;
    // The shadow stretches at sunset. Average three depths for a soft cloud penumbra.
    const step = size * 2 + 3;
    const cast = Math.round(1 + 3 * (1 - clamp(sun)));
    const shadow =
      (clouds[Math.max(0, pixel - step * cast)] * 2 +
        clouds[Math.max(0, pixel - step * cast - 1)] +
        clouds[Math.max(0, pixel - step * cast - size)]) /
      4;
    const light = gas
      ? day
      : clamp(day + clamp(sun * 8) * slope * sunlight * (rock ? 2.15 : 1.05)) * (1 - 0.59 * shadow);
    const surface = clamp(
      (ocean ? 0.05 : 0.35) + 0.62 * land + 0.32 * mountain ** 3 + 0.21 * drift + 0.22 * field(a * 12, b * 9)
    );
    const half = clamp((sun + z) / Math.sqrt(2 + 2 * phase));
    const glint = sea * sunlight * (0.35 * half ** 36 + 1.45 * half ** 205) * (1 - 0.65 * shadow);
    const twilight = Math.exp(-Math.abs(sun) * 10) * (1 - z) ** 0.7 * (rock ? 0.04 : 0.36);
    const haze = rock ? 0.01 : ocean ? 0.16 : 0.11;
    const atmosphere =
      (rock ? 0.28 : 1) * clamp(sun * 3 + 0.45) * (haze * (1.9 - z) + 0.6 * (1 - z) ** 3 + 1.65 * (1 - z) ** 18);
    const city = clamp(1 - Math.abs(land - 0.016) * 22) * clamp(0.2 + field(a * 33, b * 33) * 2) * random() ** 6;
    const fissure = Math.exp(-Math.abs(basin + 0.12 * drift) * 39) * clamp(drift * 2 + 0.45);
    const emission = gas
      ? 0
      : rock
        ? city * 0.4
        : ocean
          ? city * (1 - day) * 2.1
          : fissure * 2.15 + Math.sqrt(fissure) * 0.32;
    const colour = [16, 8, 0].map((shift, k) => {
      const channel = (c: number) => (c >> shift) & 255;
      const ground = mix(channel(low), channel(high), gas ? cloud : surface);
      const albedo = mix(mix(ground, channel(water) + foam * channel(0x16a596), sea), 240, snow);
      const lit =
        (albedo * light + glint * 255) * (gas ? 1 : 1 - cloud) +
        (gas ? 0 : cloud * (235 + 20 * (cloud - shadow)) * day);
      const glow = channel(i === 9 ? 0xa898ff : i === 8 ? 0xffc434 : ocean ? 0xffb452 : 0xff5a12) * emission;
      return [6, 9, 17][k] + albedo * 0.04 + lit + glow + channel(sky) * atmosphere + [255, 104, 40][k] * twilight;
    });
    return [...filmic(colour), 255 * clamp((1 - r) * 512)];
  });
});
bake('dust', 1920, 1280, (x, y) => {
  const u = x * 3,
    v = y * 2;
  const a = field(u, v),
    b = field(u + 10, v + 23);
  const t = field(u + a, v + b, 0.65);
  const plume = field(u * 3 + t * 2, v * 3 + a, 0.67);
  const ridge = Math.exp(-Math.abs(y + x * 0.55 + t * 0.44) * 3);
  const gas = clamp(0.42 + t * 0.74 + plume * 0.48) * ridge;
  const spark = Math.pow(random(), 50) * gas;
  return [
    gas * (80 + 200 * clamp(x + t)) + spark * 140,
    gas * (90 + 130 * clamp(-x + b)) + spark * 160,
    gas * 235 + spark * 170,
    255,
  ];
});
