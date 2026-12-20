/// <reference types="bun" />
/** bun scripts/renderWorlds.ts — bake the expedition's spherical terrain and interstellar dust with cwebp. */
import { HORIZON_DIAMETER, horizonKey } from '../src/systems/flight/passage';
import { SECTOR_PATHS } from '../src/config/flightPaths';
import { filmic, ringTransmission } from './planetLighting';
import { RING, getPlanetIntermissionProfile } from '../src/config/planetSelectors';
import { createSeededRandom } from '../src/utils/seededRandom';
import { bake, writeWebP, clamp, smooth, mix, random, noise, field, samples } from './worldBake';

import { worlds } from '../src/config/worlds';
import { signals } from '../src/config/recognition';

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
function fault(x: number, y: number, divide?: number) {
  let first = 8,
    second = 8;
  for (let j = Math.floor(y) - 1; j <= Math.floor(y) + 1; j++)
    for (let i = Math.floor(x) - 1; i <= Math.floor(x) + 1; i++) {
      const n = i + j * 256;
      const d = (x - i - 0.5 - samples[n & 65535] * 0.39) ** 2 + (y - j - 0.5 - samples[(n + 93) & 65535] * 0.39) ** 2;
      // Following the boundary between two rows traces one continuous chain
      // of existing faults, including corners where three plates meet.
      if (divide !== undefined) {
        if (j < divide) first = Math.min(first, d);
        else second = Math.min(second, d);
      } else if (d < first) {
        second = first;
        first = d;
      } else if (d < second) second = d;
    }
  return Math.abs(Math.sqrt(second) - Math.sqrt(first));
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

function bakeWorld(i: number, detail: boolean, chart = false, hd = false) {
  const [kind, low, high, phase] = worlds[i];
  const gas = kind === 'gas',
    ocean = kind === 'ocean',
    rock = kind === 'rock';
  const size = detail ? HORIZON_DIAMETER : hd ? 2048 : 1024;
  const scale = size / 1024;
  const stars = detail || hd || i >= 10 ? createSeededRandom(`settlements-${i}`) : random;
  const elevation = new Float32Array(size * size);
  const sunX = -Math.cos(0.62) * Math.sqrt(1 - phase * phase),
    sunY = -Math.sin(0.62) * Math.sqrt(1 - phase * phase);
  const sky = getPlanetIntermissionProfile(i + 1).light;
  const transmission = ringTransmission(i + 1, sunX, sunY, phase);
  const tilt = ((i % 3) - 1) * 0.26 + 0.09;
  // A low pass exposes only the sunward half. Evaluate the original height field at 3x density.
  const key = detail ? horizonKey(i + 1) : hd ? `portrait-hd-${i + 1}` : `planet-${String(i + 1).padStart(2, '0')}`;
  return bake(chart ? null : key, detail ? size / 2 : size, size, (uScreen, y) => {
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
    const plateX = (u + 0.06 * basin) * (i === 4 ? 3.1 : 14);
    const plateY = (b + 0.04 * drift) * (i === 4 ? 4.1 : 17);
    const seam = kind === 'fracture' || glacier > 0 ? fault(plateX, plateY) : 1;
    const core = i === 4 ? Math.hypot(x + 0.29, y + 0.18) + basin * 0.12 : 1;
    const rift =
      i === 10
        ? smooth(clamp((0.07 - seam) * 20))
        : i === 4
          ? smooth(clamp((0.092 - seam + 0.18 * clamp(1 - core * 2.7)) * 14))
          : 0;
    // Let the evacuation tunnels show through a short stretch of Aurelia's
    // broken shell. Both planet resolutions use the same surface coordinates.
    const garden =
      i === 10 && !chart && Math.abs(plateY + 4) < 1
        ? smooth(clamp((0.31 - Math.abs(x + 0.56)) * 14)) *
          smooth(clamp(0.7 + 1.65 * noise(x * 15 + drift * 0.21, 12))) *
          smooth(clamp(1 - fault(plateX, plateY, -4) / (0.064 + 0.03 * basin)))
        : 0;
    if (i === 10 && garden < 0.1 && seam < 0.023 + 0.013 * basin) return [0, 0, 0, 0];
    const snow = glacier
      ? glacier * (1 - 0.8 * Math.exp(-seam * 28))
      : ocean
        ? clamp((Math.abs(v) + 0.29 * basin - 1.09) * 8)
        : 0;
    const foam = sea * Math.exp(land * 17);
    const water = i === 11 ? 0x085299 : i === 1 ? 0x036083 : 0x012754;
    // Heights are sampled in raster order. Adjacent sunward samples give terrain relief

    const pixel = Math.floor(((y + 1) * size) / 2) * size + Math.floor(((x + 1) * size) / 2);
    const terrain =
      -rift * 0.9 +
      glacier * snow * 0.22 +
      (1 - sea) * (mountain ** 4 * 0.22 + land * 0.4) +
      (rock ? craters(a, b) * 12 : 0);
    elevation[pixel] = terrain;
    const slope = (terrain * 2 - (elevation[pixel - size] ?? 0) - (elevation[pixel - 1] ?? 0)) * z * Math.sqrt(scale);
    // Gas giants have a deep, banded lower deck. All higher weather and
    // displaced shadows are drawn from the animated fields at runtime.
    const latitude = v + 0.024 * drift + 0.008 * basin;
    const band = gas ? clamp(0.55 + noise(latitude * 21, 3) * 0.3 + noise(latitude * 94, 5) * 0.13 + 0.14 * basin) : 0;
    const light = gas ? day : clamp(day + clamp(sun * 8) * slope * sunlight * (rock ? 2.15 : 1.05));
    const surface = clamp(
      (ocean ? 0.05 : 0.35) + 0.62 * land + 0.32 * mountain ** 3 + 0.21 * drift + 0.22 * field(a * 12, b * 9)
    );
    const half = clamp((sun + z) / Math.sqrt(2 + 2 * phase));
    // Break the specular streak into sunward wave facets. Evaluate in
    // spherical coordinates so the glint cannot spill onto the shore.
    const facets = hd && sea ? noise(a * 368, b * 854) : 0;
    const glint = sea * sunlight * (0.35 * half ** 36 + 1.45 * half ** 205) * (1 + 0.73 * facets);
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
      const ground = mix(channel(low), channel(high), gas ? band : surface);
      const albedo = (1 - rift) * mix(mix(ground, channel(water) + foam * channel(0x16a596), sea), 240, snow);
      const lit = albedo * light + glint * 255;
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
      let shell = [6, 9, 17][k] + albedo * 0.04 + lit + glow + channel(sky) * atmosphere + [255, 104, 40][k] * twilight;
      if (hd) {
        // Gearhaven's copper low decks and blue-green penumbra; cold
        // reflected light between the amber furnaces on Hive Lathe.
        if (i === 3) shell += day * (1 - band) * [20, -8, -21][k] + (1 - day) * band * [0, 20, 25][k];
        if (kind === 'city') shell += (1 - day) * (1 - surface) * [1, 13, 28][k];
        if (ocean) shell += (1 - day) * foam * [3, 20, 23][k];
      }
      if (!garden) return shell;
      // Only a narrow daylight reflection escapes the broken roof of the tunnel.
      const reflection = mix(channel(0x377977), channel(signals.garden.hue), 0.37 * mountain);
      return mix(shell, reflection * (0.68 + 0.47 * day), smooth(clamp(garden * 1.32)));
    });
    return [...filmic(colour), 255 * clamp(((1 - r) * size) / 2)];
  });
}
// Optional full spheres have an independent seed stream. Do not disturb
// the chart, 1K fallbacks or 3K half-spheres when building this set.
if (process.argv.includes('--portraits-hd')) {
  const selected = process.argv.slice(process.argv.indexOf('--portraits-hd') + 1).map(Number);
  for (const i of worlds.keys()) {
    if (selected.length && !selected.includes(i + 1)) continue;
    bakeWorld(i, false, false, true);
    console.log(`Rendered HD portrait ${i + 1}/${worlds.length}`);
  }
  process.exit(0);
}
const portraits = worlds.map((_, i) => {
  const portrait = bakeWorld(i, false);
  if (SECTOR_PATHS[i].paths.some((p) => p.track === 'horizon')) bakeWorld(i, true);
  // The Command Deck chart keeps its original miniature, without the discovery.
  return i === 10 ? bakeWorld(i, false, true) : portrait;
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

// The same lens centre and radius bend stars and shots at runtime. Project
// a thin near sheet and its far side behind the silhouette, in square units.
bake('singularity', 1920, 1152, (x, v) => {
  const y = v * 0.6,
    r = Math.hypot(x, y),
    hole = 0.146;
  const core = 1 - smooth(clamp((r - hole + 0.004) / 0.009));
  const edge = smooth(clamp((1 - Math.abs(x)) / 0.48)) * smooth(clamp((1 - Math.abs(v)) / 0.45));
  const cosine = x / Math.max(0.001, r),
    sine = y / Math.max(0.001, r);
  const arc = Math.exp(-((x / 0.235) ** 2));
  const height = y + arc * (0.231 - 0.34 * smooth(clamp(0.5 + y * 15)));
  const u = Math.hypot(x, height * 7.7);
  const curl = field(u * 4, 2 * cosine + sine, 0.48);
  const inner = u + 0.024 * curl;
  const haze = field(8 * r, 3 * cosine + 2 * sine, 0.55);
  const lane = Math.exp(-(((inner - 0.32) / 0.115) ** 2)) + 0.42 * Math.exp(-(((inner - 0.54) / 0.17) ** 2));
  const sheet = (0.32 + 0.25 * curl + 0.06 * haze) * lane * (1 - 0.51 * cosine);
  // Light from the outer gas stretches into short arcs in the lens.
  const orbit = r - hole;
  const wisps = field(85 * orbit, cosine * 3 + sine * 1.6, 0.47);
  const bloom = Math.exp(-Math.abs(orbit) * 10);
  const light = clamp(0.19 + 0.38 * wisps + 0.15 * haze);
  const rim = Math.exp(-Math.abs(orbit - 0.004) * 153) * (0.46 - 0.21 * cosine);
  const mist = edge * bloom * light;
  const heat = Math.max(0, edge * sheet + rim) * (1 - core);
  const opacity = core + (1 - core) * clamp((heat + mist) * 2.1);
  const warm = clamp(-cosine) * heat;
  const colour = (base: number, gas: number, ring: number, blush: number) =>
    (base * core + mist * gas * (1 - core) + heat * ring + warm * blush) / Math.max(0.0001, opacity);
  return [colour(4, 98, 227, 29), colour(5, 79, 207, -6), colour(18, 172, 255, -38), 255 * opacity];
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

// Compose in flight coordinates (+Y down, unmirrored), before any route overscan.
// The gap is a falloff in density. Black paint over an additive texture cannot cast a shadow.
type Cloud = (
  x: number,
  y: number,
  curl: number,
  turbulence: number,
  filament: number
) => [density: number, heat: number, veil?: number];
const falloff = (offset: number, width: number) => Math.exp(-((offset / width) ** 2));
const clouds: Record<number, Cloud> = {
  // Mira. Pale, wind-shorn ice islands flank the open water of the cyclone.
  2(x, y, curl, turbulence, filament) {
    const floe = y + 0.21 + 0.39 * x + 0.3 * curl + 0.18 * turbulence;
    const arch = falloff(floe, 0.43) * smooth(clamp(3.1 * (Math.abs(x + 0.14 * curl) - 0.17)));
    const curlBack = field(6 * x + 1.8 * turbulence, 8 * floe + 1.5 * curl);
    const ridge = falloff(floe - 0.13 + 0.16 * curlBack, 0.068);
    const ice = clamp(0.39 + 0.62 * curlBack + 0.49 * filament + 0.47 * turbulence);
    return [arch * (0.12 + ice * (1.08 + 0.27 * ridge)), ice * (0.46 + ridge * 0.4)];
  },
  // Cinderreach. A rolling ash front, lit underneath. Hot sparks belong to the vent.
  3(x, y, curl, turbulence, filament) {
    const billow = y + 0.42 - 0.26 * Math.cos(5.2 * x + 2.8) + 0.27 * curl + 0.21 * turbulence;
    const soot = field(7 * x - 1.7 * turbulence, 9 * billow + curl, 0.65);
    const rim = falloff(billow + 0.092 * soot, 0.13);
    const ash = falloff(billow + 0.27, 0.48) * clamp(0.46 + 0.47 * filament + 0.38 * turbulence);
    const heat = clamp(0.55 + soot * 0.81 + 0.39 * filament);
    const smoke = falloff(billow - 0.15 + 0.39 * curl, 0.62);
    return [(ash * 0.92 + rim * heat) * (1 - 0.7 * falloff(x, 0.4)), 0.71 * rim * heat, 0.61 * smoke];
  },
  // Gearhaven. A swept arc of brass-coloured gas with gaps at regular angles.
  4(x, y, curl, turbulence, filament) {
    const arc = y + 0.46 - 0.75 * x * x + 0.09 * turbulence;
    const phase = 10 * x - 4.1 * arc + curl * 1.77 + turbulence * 0.96;
    const slots = 0.24 + 0.76 * smooth(clamp((Math.abs(Math.sin(phase)) - 0.16) * 1.55));
    const sweep = field(phase, 4 * arc + curl);
    const brass = clamp(0.48 + 0.4 * sweep + 0.46 * filament + 0.54 * turbulence);
    const vanes = falloff(arc, 0.36) * slots + 0.34 * falloff(arc - 0.22, 0.07);
    return [vanes * (0.17 + brass) * smooth(clamp(4 * Math.abs(x) - 0.48)), brass * slots];
  },
  // Korra. Branches in the distant vapour disperse at the tips. Leave the sharp
  // fracture to the live prism, which can be absent on a migration pass.
  5(x, y, curl, turbulence, filament) {
    const run = x + 0.87;
    const trunk = y + 0.81 * run + 0.12 * curl + 0.1 * turbulence;
    const fork = trunk - Math.max(0, run - 0.14) * 1.22;
    const spur = fork + Math.max(0, run - 0.44) * 0.78;
    const reef = falloff(trunk, 0.16) + 0.76 * falloff(fork, 0.11) + 0.59 * falloff(spur, 0.091);
    const haze = clamp(0.55 + 0.54 * turbulence + 0.57 * filament + 0.27 * curl);
    const scatter = 0.46 * falloff(trunk - 0.28, 0.57);
    const density = (reef + scatter) * (0.17 + haze) * smooth(clamp(1.79 - 1.53 * run));
    const spume = falloff(y + 0.07 + 0.45 * curl - 0.33 * x, 0.45) * falloff(x + 0.13, 0.68);
    return [density / (1 + density * 0.29), haze * 0.88, 0.82 * spume];
  },
  // Bastion. Shear cold, fine ejecta out from the impact. A heavier, silver lip
  // traces one side of the gap. Dust streaks run along the rays.
  6(x, y, curl, turbulence, filament) {
    const spread = 1.26 - x;
    const ray = (y + 0.56 + 0.06 * curl + 0.035 * turbulence) / spread;
    const grain = field(4 * x + turbulence, 39 * ray + 0.4 * filament, 0.63);
    const dust = ray + 0.016 * grain;
    const cold = falloff(dust - 0.71, 0.17) + 0.4 * falloff(dust - 0.6, 0.04);
    const lip = falloff(dust - 0.21, 0.035);
    const silver = falloff(dust - 0.12, 0.16) + 0.72 * lip;
    const knots = clamp(0.52 + grain * 0.43 + turbulence * 0.39 + filament * 0.34);
    const fade = smooth(clamp(spread - 0.29)) * (1 - smooth(clamp((y - 0.29) * 1.6)));
    const density = fade * (0.76 * cold + silver * (1 - 0.49 * falloff(x + 0.05, 0.31))) * (0.12 + 0.79 * knots);
    const wake = falloff(ray - 0.73 + 0.12 * turbulence, 0.25) + 0.74 * falloff(ray, 0.22);
    return [density / (1 + density * 0.55), clamp(knots * (0.19 + lip + silver * 0.13)), wake];
  },
  // Vesper. A single twisted streamer draped into the still violet sky.
  7(x, y, curl, turbulence, filament) {
    const veil = x + 0.6 - 0.17 * y + 0.1 * Math.sin(4 * y) + 0.12 * turbulence;
    const folds = field(veil * 18 + curl, 4 * y + turbulence, 0.61);
    const crest = falloff(veil + 0.04 * folds, 0.072);
    const vapor = clamp(0.52 + 0.52 * folds + 0.46 * filament + 0.31 * curl);
    const tail = falloff(y + 0.28, 0.88);
    const trailing = falloff(veil + 0.23 * curl, 0.54) * falloff(y + 0.25, 0.73);
    return [tail * (0.49 * falloff(veil, 0.38) + crest * 0.6) * vapor, crest * vapor * 0.69, 0.59 * trailing];
  },
  // Umbral Rook. Barely lit high cirrus, no shaped shadow to hide in.
  8(x, y, curl, turbulence, filament) {
    const latitude = y + 0.47 - 0.29 * x + 0.16 * curl + 0.08 * turbulence;
    const mist = field(2 * x + turbulence, 15 * latitude + 0.7 * curl);
    const frost = clamp(0.43 + 0.46 * mist + 0.42 * filament - 0.32 * turbulence);
    const night = 0.71 * falloff(latitude - 0.31 + 0.3 * turbulence, 0.59);
    return [falloff(latitude, 0.39) * (0.21 + 0.71 * frost), frost ** 2, night];
  },
  // Hive Lathe. A thin furnace haze receding through the upper corner.
  9(x, y, curl, turbulence, filament) {
    const depth = 1.24 + x;
    const slit = (y + 0.54 - 0.27 * depth + 0.094 * turbulence) / depth;
    const ribs = field(16 * Math.log(depth) + slit + curl, 5 * slit);
    const smoke = clamp(0.55 + 0.47 * ribs + 0.34 * filament - 0.39 * turbulence);
    const edge = falloff(Math.abs(slit) - 0.14 + 0.045 * ribs, 0.085);
    const foundry = 0.64 * falloff(slit, 0.59) + edge * 0.8;
    return [foundry * smoke * smooth(clamp(1.62 - depth)), smoke * edge];
  },
  // Omega. The lens owns the dark field. Leave only receding traces at its edges.
  10(x, y, curl, turbulence, filament) {
    const edge = Math.abs(y - 0.29 * x + 0.2 * turbulence) - 0.29;
    const mist = clamp(0.47 + 0.38 * curl + 0.44 * filament + 0.31 * turbulence);
    const veil = smooth(clamp(1.8 * (edge + 0.36))) * falloff(edge - 0.1, 0.42);
    return [smooth(clamp(edge * 3.2)) * mist, 0.64 * mist, veil];
  },
  // Aurelia. Broken strata of ochre gas edge-on, with torn sunlit rims.
  11(x, y, curl, turbulence, filament) {
    const fold = y + 0.52 - x * x * 0.46 + 0.16 * curl + 0.074 * turbulence;
    const grain = field(x * 6 + turbulence, fold * 21, 0.63);
    const stratum = fold + grain * 0.037;
    const fissure = smooth(clamp(6 * (Math.abs(x + 0.12 + 0.18 * turbulence) - 0.11)));
    const shelf = falloff(stratum, 0.12) + 0.65 * falloff(stratum + 0.28, 0.19);
    const rim = falloff(stratum - 0.08, 0.025) + 0.8 * falloff(stratum + 0.19, 0.045);
    const dust = clamp(0.42 + 0.53 * turbulence + 0.48 * grain + 0.45 * filament);
    const density = (0.21 + 0.79 * fissure) * (shelf + rim) * (0.13 + 0.96 * dust);
    return [density, dust * (0.18 + 0.74 * rim)];
  },
  // Ilyra. The same rippled light reflected above and below a tilted plane.
  12(x, y, curl, turbulence, filament) {
    const tide = Math.abs(y + 0.22 - 0.26 * x) - 0.17;
    const waves = field(6 * x, tide * 11);
    const split = tide + 0.09 * waves + 0.04 * turbulence;
    const edge = falloff(split, 0.085);
    const frost = clamp(0.46 + 0.59 * waves + 0.35 * filament + 0.27 * curl);
    const fade = smooth(clamp(-x * 1.32 + 0.36));
    const ice = 0.81 * falloff(tide + 0.25 * curl, 0.31) + 0.25 * falloff(tide - 0.22, 0.53);
    return [fade * (0.46 * edge + 0.71 * falloff(split, 0.26)) * (0.12 + frost), frost * edge, ice];
  },
  // Nacre. A wide, quiet strait between two tiers of rolling cloud.
  13(x, y, curl, turbulence, filament) {
    const channel = y + 0.06 + 0.11 * Math.sin(3 * x + 0.7);
    const distance = Math.abs(channel) - 0.48 - 0.14 * curl - 0.09 * turbulence;
    const spray = field(9 * x + turbulence, 13 * distance + curl, 0.66);
    const lip = falloff(distance + 0.06 * spray, 0.13);
    const foam = clamp(0.52 + 0.53 * spray + 0.44 * filament - 0.36 * turbulence);
    const deck = falloff(distance - 0.23, 0.28) * 0.7 + 0.87 * lip;
    return [deck * foam * (0.4 + 0.66 * Math.abs(x)), foam * lip * (channel < 0 ? 0.86 : 0.48)];
  },
  // Solenne. Broad sunlit sheets of gas with narrow seams of darkness.
  14(x, y, curl, turbulence, filament) {
    const run = (x - 0.64) / (1.84 - y) + 0.041 * curl;
    const seam = Math.abs(Math.sin(15.3 * run + 0.44 * turbulence));
    const shadow = 0.12 + 0.88 * smooth(clamp((seam - 0.06) * 3.7));
    const silk = field(17 * run, 2 * y + curl);
    const veil = clamp(0.41 + 0.38 * silk + 0.35 * turbulence + 0.32 * filament);
    const dawn = falloff(y + 0.59 - 0.24 * x - 0.19 * turbulence, 0.39);
    const backlight = falloff(seam - 0.35, 0.22) * 0.46 + 0.71;
    const flare = falloff(y + 0.29 - 0.47 * x + 0.21 * curl, 0.56) * (0.26 + 0.74 * shadow);
    return [dawn * shadow * backlight * (0.11 + 0.76 * veil), veil * backlight, 0.6 * flare];
  },
};

// A different emission nebula behind each sector. Colour the hot knots separately from the outer gas.
// Lumen Gate keeps the launch sky, so leaving the menu does not change the view of home.
const nebulae = [
  [0x135e88, 0x88f8fa],
  [0xaa2d1f, 0xffc267, 0xd73222],
  [0x264472, 0xcd985d],
  [0x114061, 0x64dec6, 0xee935d],
  [0x494489, 0xadc2db, 0x6799ee],
  [0x592577, 0xc899ff, 0x90369e],
  [0x192c6b, 0x73a9c6, 0x565597],
  [0x734127, 0xecad58],
  [0x341766, 0x9681f2, 0x812ebf],
  [0x894637, 0xffcb77],
  [0x154e98, 0xe7beff, 0x9c6cd9],
  [0x432282, 0x62ffe0],
  [0x952425, 0xffdd85, 0xe76635],
];
nebulae.forEach(([gas, hot, distant = 0], index) => {
  const dust = createSeededRandom(`nebula-${index}`);
  const level = index + 2;
  const flipY = level % 3 === 0;
  const cloud = clouds[level];
  bake(`nebula-${level}`, 1920, 1280, (x, y) => {
    const u = x * 3 + index * 7,
      v = y * 2;
    const curl = field(u, v),
      turbulence = field(u + curl, v + field(v, u), 0.64);
    const filament = field(4 * u + 2 * turbulence, 4 * v + curl, 0.68);
    const [density, heat, veil = 0] = cloud(x, flipY ? -y : y, curl, turbulence, filament);
    // Let a second, cooler or warmer bank show through the thin edges of the gas.
    // Break the light up into curled wisps, with no point highlights behind the ship.
    let light = 0;
    if (veil) {
      const drift = field(1.7 * u + 2.4 * curl, 1.7 * v + 1.6 * turbulence, 0.6);
      const tendril = falloff(drift + 0.34 * curl + 0.18 * filament, 0.25);
      const transmission = (1 - 0.44 * clamp(density)) * (1 - 0.56 * falloff(x, 0.29));
      light = veil * transmission * (0.09 + tendril * 0.32 + 0.42 * clamp(0.44 + drift + 0.57 * filament));
    }
    const star = distant ? 0 : dust() ** 105 * density;
    return [
      ...[16, 8, 0].map(
        (shift) =>
          density * mix((gas >> shift) & 255, (hot >> shift) & 255, heat) +
          light * ((distant >> shift) & 255) +
          star * 118
      ),
      255,
    ];
  });
});
