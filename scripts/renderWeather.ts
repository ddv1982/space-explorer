/// <reference types="bun" />
/** Two planes in one sheet. The first carries diffuse relief, the second is backlit from within. */
import { SECTOR_PATHS, type WeatherProfile } from '../src/config/flightPaths';
import { bake, clamp, field, noise, smooth } from './worldBake';

type Field = WeatherProfile['field'];
const veil = (t: number) => smooth(clamp(t));
const bell = (d: number) => Math.exp(-d * d);
const clear = [0, 0, 0, 0];
const silver = (shade: number, alpha: number) => [shade * 224, shade * 239, shade * 255, clamp(alpha) * 255];
const hot = (v: number, alpha: number) => [255, 160 + 96 * v, 90 + 165 * v, clamp(alpha) * 255];

// A displaced spiral density field, with high-altitude cirrus streaming off the leading arms.
function spiral(x: number, y: number, plasma: boolean) {
  const r = Math.hypot(x, y);
  const a = Math.atan2(y, x) + 5.7 * Math.pow(1 - r, 2) + field(4 * x, 4 * y) * 0.28;
  const u = r * Math.cos(a),
    v = r * Math.sin(a);
  const lanes = Math.sin(6 * a - 5 * r + 3 * field(u * 7, v * 7));
  const rough = field(17 * u, 17 * v, 0.67);
  const wall = bell((r - 0.131) * 21);
  const mass =
    0.63 * wall + 0.4 * bell((r - 0.23) * 3.2) + 0.22 * lanes + 0.7 * rough + 0.28 * field(49 * u, 49 * v, 0.69);
  return clamp(mass) * veil((r - (plasma ? 0.17 : 0.048)) * 28) * veil((1 - r) * 2.1);
}

function pixel(kind: Field, x: number, y: number, light: boolean) {
  const r = Math.hypot(x, y);
  if (r >= 1) return clear;
  const fade = veil((1 - r) * 3.2);
  if (kind === 'cyclone' || kind === 'vortex') {
    const plasma = kind === 'vortex';
    const f = spiral(x, y, plasma);
    if (light) {
      const cell = bell((x + 0.19) * 6) * bell((y - 0.17) * 7) + bell((x - 0.22) * 7) * bell((y + 0.08) * 7);
      return silver(0.86 + f * 0.42, plasma ? f ** 2 : cell * (0.27 + f));
    }
    const relief = f - spiral(x - 0.009, y - 0.013, plasma);
    return plasma ? hot(f, f * 0.94) : silver(0.44 + f * 0.66 + relief * 0.65, f * 0.99);
  }
  const u = x + field(x * 5, y * 4) * 0.037;
  const bend = y - 0.45 * x * x;
  const curl = field(3 * u, 4 * bend, 0.61);
  const v = bend + 0.14 * curl;
  const fine = field(u * 25, v * 41, 0.68);
  const cloud = clamp(0.42 + curl * 0.52 + fine * 0.8);
  if (kind === 'curtain' || kind === 'current' || kind === 'ice') {
    const ribbon = kind === 'current';
    const frost = kind === 'ice';
    const h =
      bend -
      0.17 * Math.sin(u * 6 + curl * 2) -
      0.08 * Math.sin(u * 15) +
      0.15 * noise(x * 5, 7) +
      (light ? 0.17 : -0.09);
    const rays = clamp(0.56 + 0.8 * field(x * 44, y * 2, 0.64) + 0.22 * noise(x * 240, 7));
    const glow = bell(h * (h < 0 ? 3.5 : 17));
    const edge = bell(h * 42);
    const spark = noise(x * 310, y * 280);
    const dust = frost || ribbon ? clamp((spark - 0.63) * 5) : 0;
    const lace = bell((v + (light ? 0.11 : -0.09) + 0.09 * fine) * 16);
    return silver(
      1,
      fade *
        (ribbon
          ? 0.75 * lace * cloud + 0.19 * glow + dust * 0.5
          : frost
            ? 0.61 * cloud * glow + 0.72 * dust + 0.27 * lace
            : 0.68 * glow * rays + 0.4 * edge)
    );
  }
  if (kind === 'solar') {
    // A fan of open magnetic arches. Their feet dissolve into the photosphere.
    const distance = y + 0.48 - 2.8 * (u + 0.19 * y) ** 2 + 0.09 * curl + 0.028 * fine;
    const filaments = field(8 * u, 48 * distance, 0.62);
    const strands = bell(distance * 5) * clamp(0.56 + filaments) + bell((distance - 0.19 - 0.18 * u) * 16) * cloud;
    const heat = clamp(0.15 * bell(distance * 4) + strands * (1.15 + 0.66 * fine));
    return hot(heat, fade * heat * veil((0.45 - y) * 2.1) * (light ? 0.65 : 1));
  }
  if (kind === 'rift') {
    const d = Math.abs(v + 0.25 * noise(4 * x, 7) + 0.043 * fine);
    const heat = clamp(bell(d * 37) * (0.83 + fine) + 0.54 * bell(d * 5) * cloud);
    if (light) return hot(heat, fade * (heat + 0.4 * bell(d * 5)));
    return [54 + heat * 201, 42 + heat * 137, 58 + heat * 48, fade * clamp(0.53 * cloud + heat) * 255];
  }
  const lines = field(6 * u, 23 * v, 0.65);
  if (kind === 'shadow')
    return light ? silver(0.9, fade * bell((v + 0.3) * 19) * cloud) : [5, 9, 24, fade * veil(0.5 + v * 2) * 219];
  if (kind === 'dust')
    return silver(0.84, fade * clamp(0.32 + lines + fine * 0.56) * bell((v + (light ? 0.1 : -0.1)) * 2.6));
  if (kind === 'foundry') {
    const embers = noise(x * 185, y * 265);
    return light ? hot(cloud, fade * clamp((embers - 0.49) * 4) * cloud) : silver(0.47, fade * cloud * bell(v * 2));
  }
  // Ammonia bands and a chain of buried lightning cells.
  const roll = clamp(0.45 + lines + 0.31 * curl + 0.39 * fine);
  if (light) return silver(1, fade * bell((v - 0.13) * 5) * (0.4 + roll * 0.65) * (0.6 + 0.4 * Math.cos(x * 13)));
  return silver(0.5 + roll * 0.75, fade * roll * 0.92);
}
for (const kind of new Set(SECTOR_PATHS.map((p) => p.weather.field))) {
  const n = kind === 'cyclone' || kind === 'bands' ? 1024 : 768;
  bake('weather-' + kind, n * 2, n, (u, y) => pixel(kind, 2 * u + (u < 0 ? 1 : -1), y, u > 0));
  console.log(kind);
}

// Seamless spherical wind coordinates. Red is turbulent cloud density, green drives
// shear and blue carries narrow ridges from which a discharge can branch.
function tile(u: number, v: number, scale: number, offset: number, gain: number) {
  const x = u * scale + offset,
    y = v * scale - offset;
  const a = smooth(u),
    b = smooth(v);
  return (
    (1 - b) * ((1 - a) * field(x, y, gain) + a * field(x - scale, y, gain)) +
    b * ((1 - a) * field(x, y - scale, gain) + a * field(x - scale, y - scale, gain))
  );
}

bake('atmosphere', 1024, 1024, (x, y) => {
  const u = (x + 1) * 0.5,
    v = (y + 1) * 0.5;
  const shear = tile(u, v, 6, 71, 0.56);
  const density = tile(u, v, 17, 112, 0.68);
  const ridge = tile(u, v, 28, 21, 0.58);
  return [128 + density * 160, 128 + shear * 162, 128 + ridge * 151, 255];
});
