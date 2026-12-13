/// <reference types="bun" />
/** bun scripts/renderWorlds.ts — bake the expedition's spherical terrain and interstellar dust with cwebp. */
import { HORIZON_DIAMETER, horizonKey } from '../src/systems/flight/passage';
import { SECTOR_PATHS } from '../src/config/flightPaths';
import { filmic, ringTransmission } from './planetLighting';
import { RING, getPlanetIntermissionProfile } from '../src/scenes/planetIntermission/planetProfiles';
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
  const pixels = new Uint8Array(rgba.buffer);
  writeWebP(name, width, height, pixels);
  return pixels;
}

function writeWebP(name: string, width: number, height: number, pixels: Uint8Array, options: string[] = []) {
  const header = Buffer.from(`P7\nWIDTH ${width}\nHEIGHT ${height}\nDEPTH 4\nMAXVAL 255\nTUPLTYPE RGB_ALPHA\nENDHDR\n`);
  const result = spawnSync(
    'cwebp',
    ['-quiet', ...options, '-q', name === 'dust' ? '89' : '83', '-o', `public/assets/planets/${name}.webp`, '--', '-'],
    {
      input: Buffer.concat([header, pixels]),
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
  ['fracture', 0x18272e, 0x9ca5a6, 0.12],
  ['rock', 0x463d3a, 0xbfb5a4, 0.17],
  ['gas', 0x442d69, 0xdfd4eb, -0.12],
  ['rock', 0x2a2634, 0x9494a9, -0.7],
  ['city', 0x1b2533, 0x99805e, -0.15],
  ['volcanic', 0x181329, 0x776b98, -0.42],
  ['fracture', 0x211920, 0xcca274, 0.22],
  ['ocean', 0x3866a2, 0xdfdfff, 0.47],
  ['gas', 0x17224f, 0x64ffe1, -0.08],
  ['cradle', 0x272634, 0xb59574, 0.06],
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

// Distance to a fault between two neighbouring plates, in a warped surface chart.
function fault(x: number, y: number) {
  let first = 8,
    second = 8;
  for (let j = Math.floor(y) - 1; j <= Math.floor(y) + 1; j++)
    for (let i = Math.floor(x) - 1; i <= Math.floor(x) + 1; i++) {
      const n = i + j * 256;
      const d = (x - i - 0.5 - samples[n & 65535] * 0.39) ** 2 + (y - j - 0.5 - samples[(n + 93) & 65535] * 0.39) ** 2;
      if (d < first) {
        second = first;
        first = d;
      } else if (d < second) second = d;
    }
  return Math.sqrt(second) - Math.sqrt(first);
}

// Contiguous industrial districts connected by trunk lines, projected onto the sphere.
function foundries(u: number, v: number, density: number) {
  const block = (x: number) => Math.abs(x - Math.round(x));
  const x = u * 13,
    y = v * 9;
  const rails = Math.min(block(x), block(y), block(0.5 * (x + y)));
  const street = Math.min(block(x * 6), block(y * 8));
  const district = noise(Math.floor(x * 6), Math.floor(y * 8));
  const windows = clamp(0.46 + 0.8 * noise(x * 92, y * 125));
  return (
    Math.exp(-rails * 79) * (0.42 + 0.71 * clamp(0.5 + density)) +
    clamp(0.68 + density) * (0.32 + district) ** 2 * (0.21 + Math.exp(-street * 12) + windows ** 5)
  );
}

// Segmented orbits cut across turbulent photospheric plasma. Stagger the collectors so the
// exposed arcs open wider in some longitudes, with a bright lip on their sunward edge.
function photosphere(u: number, v: number, z: number, basin: number, ridge: number) {
  const longitude = Math.atan2(u, z + 0.001);
  const orbit = Math.floor((v + 0.16) * 3.2);
  const cell = longitude * (13 + (orbit % 3)) + orbit * 1.41;
  const open = noise(Math.floor(cell), orbit + 31);
  const latitude = Math.abs((v + 0.16) * 3.2 - orbit - 0.5);
  const gap = latitude - (0.31 + open * 0.15);
  const edge = Math.abs(Math.sin(Math.PI * cell));
  const plasma = clamp(0.39 + basin * 0.66 + ridge ** 5 * 0.42 + field(37 * u, 57 * v, 0.68) * 0.48);
  const sparks = 0.23 * foundries(longitude, v, basin);
  if (gap > 0 || edge < 0.046 || open < -0.72) return 0.52 + plasma ** 2 * 1.85 + sparks;
  return (0.12 + 0.53 * plasma) * Math.exp(gap * 19) + sparks + 0.31 * Math.exp(-edge * 9);
}

function bakeWorld(i: number, detail: boolean) {
  const [kind, low, high, phase] = worlds[i];
  const gas = kind === 'gas',
    ocean = kind === 'ocean',
    rock = kind === 'rock';
  const size = detail ? HORIZON_DIAMETER : 1024;
  const scale = size / 1024;
  const stars = detail || i >= 10 ? createSeededRandom(`settlements-${i}`) : random;
  const elevation = new Float32Array(size * size);
  const clouds = new Float32Array(size * size);
  const sunX = -Math.cos(0.62) * Math.sqrt(1 - phase * phase),
    sunY = -Math.sin(0.62) * Math.sqrt(1 - phase * phase);
  const sky = getPlanetIntermissionProfile(i + 1).light;
  const transmission = ringTransmission(i + 1, sunX, sunY, phase);
  const tilt = ((i % 3) - 1) * 0.26 + 0.09;
  // A low pass exposes only the sunward half. Evaluate the original height field at 3x density.
  const key = detail ? horizonKey(i + 1) : `planet-${String(i + 1).padStart(2, '0')}`;
  return bake(key, detail ? size / 2 : size, size, (uScreen, y) => {
    const x = detail ? (uScreen - 1) * 0.5 : uScreen;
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
    const glacier = i === 1 || i === 11 ? smooth(clamp((Math.abs(v) + 0.29 * basin + drift * 0.25 - 0.46) * 7)) : 0;
    const seam =
      kind === 'fracture' || glacier > 0
        ? fault((u + 0.06 * basin) * (i === 4 ? 3.1 : 14), (b + 0.04 * drift) * (i === 4 ? 4.1 : 17))
        : 1;
    const core = i === 4 ? Math.hypot(x + 0.29, y + 0.18) + basin * 0.12 : 1;
    const rift =
      i === 10
        ? smooth(clamp((0.07 - seam) * 20))
        : i === 4
          ? smooth(clamp((0.092 - seam + 0.18 * clamp(1 - core * 2.7)) * 14))
          : 0;
    if (i === 10 && seam < 0.023 + 0.013 * basin) return [0, 0, 0, 0];
    const snow = glacier
      ? glacier * (1 - 0.8 * Math.exp(-seam * 28))
      : ocean
        ? clamp((Math.abs(v) + 0.29 * basin - 1.09) * 8)
        : 0;
    const foam = sea * Math.exp(land * 17);
    const water = i === 11 ? 0x085299 : i === 1 ? 0x036083 : 0x012754;
    // Heights are sampled in raster order. Adjacent sunward samples give terrain relief
    // and the cloud layer casts a displaced shadow onto the surface below.
    const pixel = Math.floor(((y + 1) * size) / 2) * size + Math.floor(((x + 1) * size) / 2);
    const terrain =
      -rift * 0.9 +
      glacier * snow * 0.22 +
      (1 - sea) * (mountain ** 4 * 0.22 + land * 0.4) +
      (rock ? craters(a, b) * 12 : 0);
    elevation[pixel] = terrain;
    const slope = (terrain * 2 - (elevation[pixel - size] ?? 0) - (elevation[pixel - 1] ?? 0)) * z * Math.sqrt(scale);
    const cloud = rock || kind === 'fracture' ? 0 : weather(u, v, gas, i) * (i === 1 ? 0.46 : gas || ocean ? 1 : 0.28);
    clouds[pixel] = cloud;
    // The shadow stretches at sunset. Average three depths for a soft cloud penumbra.
    const step = (size * 2 + 3) * scale;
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
    const city = clamp(1 - Math.abs(land - 0.016) * 22) * clamp(0.2 + field(a * 33, b * 33) * 2) * stars() ** 6;
    const fissure = Math.exp(-Math.abs(basin + 0.12 * drift) * 39) * clamp(drift * 2 + 0.45);
    const emission =
      kind === 'cradle'
        ? photosphere(u, v, z, basin, mountain)
        : kind === 'fracture'
          ? (0.037 + 1.65 * rift + 0.52 * Math.exp(-seam * 8)) * (0.57 + 0.6 * mountain) +
            2.1 * clamp((0.21 - core) * 8) * (0.53 + mountain ** 3) +
            fissure * 0.5
          : kind === 'city'
            ? foundries(u, b, basin) * (1.25 - 0.96 * day)
            : gas
              ? 0
              : rock
                ? city * 0.4
                : ocean
                  ? city * (1 - day) * 2.1
                  : fissure * 2.15 + Math.sqrt(fissure) * 0.32;
    const colour = [16, 8, 0].map((shift, k) => {
      const channel = (c: number) => (c >> shift) & 255;
      const ground = mix(channel(low), channel(high), gas ? cloud : surface);
      const albedo = (1 - rift) * mix(mix(ground, channel(water) + foam * channel(0x16a596), sea), 240, snow);
      const lit =
        (albedo * light + glint * 255) * (gas ? 1 : 1 - cloud) +
        (gas ? 0 : cloud * (235 + 20 * (cloud - shadow)) * day);
      const glow =
        channel(
          i === 13
            ? 0xff8c31
            : i === 10
              ? 0xff991f
              : i === 9
                ? 0xa898ff
                : i === 8
                  ? 0xffad39
                  : i === 4
                    ? 0xff3603
                    : ocean
                      ? 0xffb452
                      : 0xff5a12
        ) * emission;
      return [6, 9, 17][k] + albedo * 0.04 + lit + glow + channel(sky) * atmosphere + [255, 104, 40][k] * twilight;
    });
    return [...filmic(colour), 255 * clamp(((1 - r) * size) / 2)];
  });
}
const portraits = worlds.map((_, i) => {
  const portrait = bakeWorld(i, false);
  if (SECTOR_PATHS[i].paths.some((p) => p.track === 'horizon')) bakeWorld(i, true);
  return portrait;
});
// Stack the original pixels vertically so cwebp downsamples the whole chart in one pass.
writeWebP('chart', 1024, 1024 * worlds.length, Buffer.concat(portraits), ['-resize', '96', '0']);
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

// Long-exposure polar light. Sample along the curtain so the rays share a rippling lower edge.
bake('aurora', 1280, 512, (x, y) => {
  const u = x + y * 0.105;
  const crest = 0.28 + 0.18 * Math.sin(u * 4) + 0.32 * field(u * 2, 4, 0.45) + 0.06 * field(u * 9, 13);
  const altitude = crest - y;
  const rays = clamp(0.65 + 0.4 * field(u * 32, y * 0.4) + 0.2 * noise(u * 240, 7));
  const edge = clamp((1 - Math.abs(x)) * 4) * clamp((1 - Math.abs(y)) * 6);
  const light =
    edge * rays * Math.exp(-Math.abs(altitude) * (altitude > 0 ? 3.4 : 20)) * (0.8 + 0.28 * Math.sin(u * 13));
  const violet = light * clamp(altitude * 3);
  return [65 * light + 210 * violet, 255 * light - 78 * violet, 191 * light + 125 * violet, 255];
});

// Accretion disc with a lensed far side and a narrow photon ring. The dark core occludes stars.
bake('singularity', 1920, 1152, (x, v) => {
  const y = v * 0.6,
    r = Math.hypot(x, y),
    angle = Math.atan2(y, x);
  const hole = 0.205;
  const bent = y + 0.34 * Math.exp(-((x / 0.265) ** 2)) * smooth(clamp((0.015 - y) * 32));
  const distance = Math.hypot(x, bent * 5.8);
  const dust = field(distance * 6, Math.sin(angle) * 2) + 0.32 * field(distance * 28, Math.cos(angle) * 4);
  const spiral = distance + 0.016 * dust;
  const bands = 0.63 + noise(spiral * 143, 2) * 0.35 + dust * 0.55 + 0.22 * field(spiral * 84, angle * 2);
  const lens = Math.exp(-Math.abs(r - 0.246) * 25);
  const stars = clamp(noise(650 * r, Math.sin(angle) * 122) - 0.58) ** 2 * lens * 11;
  const gas = clamp((distance - 0.235) * 15) * Math.exp(-Math.abs(distance - 0.34) * 4.9) * bands;
  const ring = Math.exp(-Math.abs(r - hole) * 170) + 0.22 * Math.exp(-Math.abs(r - hole) * 24);
  const shade = clamp((r - hole) * 520);
  const heat =
    (gas * (1 - 0.64 * x) + ring + stars) * shade * clamp((1 - Math.abs(x)) * 7) * clamp((1 - Math.abs(v)) * 6);
  const opacity = 1 - shade + shade * clamp(heat * 4.8);
  const radiance = heat / Math.max(opacity, 0.0001);
  return [radiance * 425, radiance * (165 + heat * 115), radiance * (98 + heat * 140), 255 * opacity];
});

// A neutral dust plume, tinted by the local star. Feather all four sides for close foreground passes.
bake('plume', 1152, 704, (x, y) => {
  const curl = field(x * 3, y * 2, 0.64);
  const wake = field(x * 6 + curl, y * 4 - curl, 0.61);
  const grain = field(x * 13 + 2 * wake, y * 12 + curl, 0.68);
  const ridge = Math.exp(-Math.abs(y - 0.31 * x + curl * 0.33 + wake * 0.15) * 3.1);
  const dust = clamp(0.24 + 0.54 * grain + 0.31 * wake + 0.25 * curl) * ridge;
  const heat = dust * (0.94 + 0.4 * random()) + dust * random() ** 68;
  const fade = smooth(clamp((1 - x * x - y * y) * 1.25));
  return [255 * heat * fade, 246 * heat * fade, 242 * heat * fade, 255];
});

// One quadrant reflected around the planet covers the entire ellipse, including both occlusion
// layers. The large version resolves a 5120px span with just one 2560x720 texture.
for (const density of [1, 2]) {
  const suffix = density === 1 ? '' : '-hd';
  const grain = createSeededRandom('ring-grain');
  const radius = 1280 * density;
  bake('ring-arc' + suffix, radius, radius * RING.aspect, (u, v) => {
    const x = (u + 1) * 0.5,
      y = (v + 1) * 0.5;
    const r = Math.hypot(x, y) * RING.radius;
    const band = RING.bands.find(([inner, outer]) => r >= inner && r <= outer);
    if (!band) return [0, 0, 0, 0];
    const edge = clamp(Math.min(r - band[0], band[1] - r) * 0.65);
    const ripples = noise(r * 0.11, 1) * 0.2 + noise(r * 0.36, 2) * 0.13 + noise(r * 1.72, 3) * 0.17;
    const dust = clamp(0.65 + ripples + 0.13 * noise(r * 3.1, 4) + grain() * 0.13);
    const opacity = edge * clamp((r - 462) / 78) * (r > 680 ? 0.52 : 1) * (0.35 + 0.61 * dust);
    const glint = grain() ** 32 * 0.3;
    const light = dust + glint;
    return [light * (r < 632 ? 255 : 171), light * 223, light * (r < 632 ? 185 : 255), opacity * 255];
  });
  // A grazing view along the ice plane. Split bands cast narrow gaps between dusty wakes.
  bake('ice-plane' + suffix, 1536 * density, 360 * density, (x, y) => {
    const d = y - 0.41 + x * x * 0.88;
    const r = (d + 1) * 430;
    const gap = (a: number, b: number) => clamp(Math.max(a - r, r - b) * 0.5);
    const thickness = clamp(1.05 - Math.abs(d + 0.11) * 2.1) * gap(240, 265) * gap(393, 409) * gap(460, 465);
    const radial = Math.max(0, 0.62 + noise(r * 0.08, 6) * 0.3 + noise(r * 0.8, 7) * 0.4 + noise(r * 3.1, 14) * 0.19);
    const dust = thickness * radial * (0.74 + 0.44 * grain()) * (1 - Math.abs(x) ** 8);
    const fleck = grain() ** 34 * thickness;
    return [
      dust * (d < 0 ? 235 : 151) + fleck * 155,
      dust * 199 + fleck * 190,
      dust * (d < 0 ? 161 : 255) + fleck * 230,
      255,
    ];
  });
}

// Limb eruption seen edge-on. The lower edge is occluded by the planet at runtime.
bake('eruption', 768, 512, (x, y) => {
  const altitude = 0.46 - y;
  const plume = field(x * 6, y * 4, 0.64);
  const filaments = field(x * 21 + plume * 3, y * 9 + plume, 0.66);
  const width = 0.06 + Math.abs(altitude) * 0.43;
  const cone = Math.exp((-Math.abs(x + 0.12 * altitude ** 2 + plume * width * 0.4) / width) * 2.4);
  const cap = Math.exp(-Math.abs(y + 0.38 + x * x * 1.35 + plume * 0.18) * 9);
  const edge = smooth(clamp((1 - x * x - y * y) * 1.9));
  const heat = edge * (cone * (1.9 - altitude * 1.46) + 0.42 * cap) * clamp(0.64 + plume + filaments * 0.6);
  return [heat * 507, heat ** 1.5 * 245, heat ** 2 * 104, 255];
});

// Broad storm illumination with narrow, forking leaders embedded in the cloud deck.
bake('storm', 768, 512, (x, y) => {
  const bank = field(x * 6, y * 5, 0.67);
  const mist = field(x * 11 + bank, y * 15, 0.64);
  const fog = clamp(0.55 + bank + mist * 0.8);
  let charge = 0;
  for (let i = 0; i < 8; i++) {
    const run = x + 0.74 - i * 0.145;
    if (run < 0) continue;
    const fork = i ? run * (i % 2 ? -1 : 1) * (0.5 + i * 0.23) + Math.sqrt(run) * field(run * 12, i) * 0.45 : 0;
    const d = Math.abs(y - fork - 0.38 * field(x * 4, 1, 0.62) - 0.09 * field(x * 19, 3, 0.62));
    charge += (Math.exp(-d * 156) + 0.29 * Math.exp(-d * 32)) * (i ? 0.82 * Math.exp(-run * 4) : 1);
  }
  const fade = smooth(clamp(1 - x * x - y * y));
  const light = fade * (0.6 * fog + 1.6 * charge);
  return [light * 139, light * 172, light * 380, 255];
});

// A stripped star and the tidal stream feeding the accretion disc.
bake('tidal-star', 1024, 512, (x, v) => {
  const y = v / 2,
    r = Math.hypot(x + 0.48, y);
  const grain = field(x * 19, y * 22, 0.69);
  const jet = y - 0.17 * Math.sin((x + 0.48) * 3) + 0.037 * grain;
  const stream = Math.exp(-Math.abs(jet) * 17) * clamp((x + 0.48) * 5) * (0.7 + field(x * 3, jet * 69) * 0.95);
  const corona = Math.exp(-Math.max(0, r - 0.126) * 12) * (1 + grain * 0.65);
  const light = (stream + corona + clamp((0.14 - r) * 140)) * smooth(clamp((1 - x * x - v * v) * 1.45));
  return [light * 489, light * 191, light * 127, 255];
});

// A different emission nebula behind each sector. Colour the hot knots separately from the outer gas.
// Lumen Gate keeps the launch sky, so leaving the menu does not change the view of home.
const nebulae = [
  [0x126599, 0x68fff4, 0.83, 0.22], // Mira Shoal
  [0xa12a1d, 0xffac43, -0.46, 0.68],
  [0x264472, 0xf6b370, 0.19, -0.49],
  [0x135e68, 0xff9653, -0.8, 0.3],
  [0x383c60, 0xc3b7ab, 0.34, 0.34],
  [0x592577, 0xc899ff, -0.29, -0.62],
  [0x202c55, 0x7292be, 0.64, -0.15],
  [0x734127, 0xffb84f, -0.19, 0.39],
  [0x341766, 0x9681f2, 0.42, 0.27],
  [0x683129, 0xffcb77, -0.43, -0.36],
  [0x194d7a, 0xe69dff, 0.31, 0.52],
  [0x432282, 0x62ffe0, -0.27, 0.24],
  [0x742f2a, 0xffda82, 0.45, -0.63],
];
nebulae.forEach(([gas, hot, slope, offset], index) => {
  const dust = createSeededRandom(`nebula-${index}`);
  bake(`nebula-${index + 2}`, 1920, 1280, (x, y) => {
    const u = x * 3 + index * 7,
      v = y * 2;
    const curl = field(u, v),
      turbulence = field(u + curl, v + field(v, u), 0.64);
    const filament = field(4 * u + 2 * turbulence, 4 * v + curl, 0.68);
    const distance = Math.abs(y - x * slope - offset + 0.46 * turbulence + 0.29 * curl);
    const drift = Math.exp(-distance * 2.6);
    const knots = clamp(0.35 + 0.61 * filament + 0.72 * turbulence + 0.42 * curl);
    const density = drift * (0.16 + 1.3 * knots);
    const star = dust() ** 105 * density;
    return [
      ...[16, 8, 0].map((shift) => density * mix((gas >> shift) & 255, (hot >> shift) & 255, knots ** 2) + star * 118),
      255,
    ];
  });
});
