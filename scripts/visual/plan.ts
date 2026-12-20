import { parseArgs } from 'node:util';
import { resolve } from 'node:path';
import { bankRate } from '../../src/config/cyclones';
import { getTotalLevels } from '../../src/config/LevelsConfig';
import { qualityNames } from '../../src/config/visualQuality';
import { hours } from '../../src/systems/exploration/fieldTrip';
import { landings } from '../../src/systems/exploration/survey';

const scopes = ['menu', 'landing', 'surface', 'storm', 'travel', 'cave', 'orbit', 'play', 'combat', 'perf'];
const cinematic = ['ferry', 'cyclone', 'crossing'];
const phases = hours.map((h) => h.toLowerCase());
const worlds = Array.from({ length: getTotalLevels() }, (_, i) => String(i + 1));
const regions = landings.map((_, i) => String(i));

export const ferryShots = [
  ['midnight', 0, 12],
  ['twilight-0302', 3 + 2 / 60, 12],
  ['sunrise', 6, 12],
  ['sunset', 18, 12],
  ['far-shore', 18, 38],
] as const;
export const eyeHour = 12 + 31 / 60;

// Sample a full revolution of the slowest bank, including the arrival pose.
export function turnTimes(storm: number) {
  const period = (2 * Math.PI) / bankRate(storm);
  return Array.from({ length: 17 }, (_, i) => (period * i) / 16);
}

function choose(value: string | undefined, choices: string[], fallback: string[]) {
  const selected = value === 'all' ? choices : (value?.split(',') ?? fallback);
  if (!selected.every((v) => choices.includes(v))) throw Error(`Choose from ${choices.join(',')} or all, got ${value}`);
  return [...new Set(selected)];
}

export function plan(args: string[]) {
  const { values: v, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      scope: { type: 'string' },
      levels: { type: 'string' },
      regions: { type: 'string' },
      phases: { type: 'string' },
      size: { type: 'string' },
      dpr: { type: 'string' },
      quality: { type: 'string' },
      out: { type: 'string' },
      baseline: { type: 'string' },
      tolerance: { type: 'string' },
      frames: { type: 'string' },
      metal: { type: 'boolean' },
      list: { type: 'boolean' },
      hd: { type: 'boolean' },
    },
  });
  const dpr = Number(v.dpr ?? 1);
  if (!(dpr >= 1 && dpr <= 4)) throw Error('Expected DPR between 1 and 4');
  const mode = positionals[0] ?? 'smoke';
  if (positionals.length > 1 || !['smoke', 'matrix', 'cinematic'].includes(mode))
    throw Error('Expected smoke, matrix or cinematic');
  const review = mode === 'cinematic';
  if (review && (v.levels || v.regions || v.phases))
    throw Error('Cinematic locations and times are fixed; use --scope');
  const matrix = mode === 'matrix';
  const sizes = [...new Set((v.size ?? '1280x720').split(','))].map((size) => {
    if (!/^[1-9]\d{2,3}x[1-9]\d{2,3}$/.test(size)) throw Error('Expected WIDTHxHEIGHT');
    const [width, height] = size.split('x').map(Number);
    return { width, height };
  });
  const tolerance = Number(v.tolerance ?? 0.05),
    frames = Number(v.frames ?? 120);
  if (!(tolerance >= 0 && tolerance <= 1 && Number.isInteger(frames) && frames > 0))
    throw Error('Invalid tolerance or frame count');
  const out = resolve(v.out ?? `output/spectra/${mode}`),
    baseline = v.baseline && resolve(v.baseline);
  if (out === baseline) throw Error('Use separate output and baseline directories');
  const selected = review
    ? choose(v.scope, cinematic, cinematic)
    : choose(v.scope, scopes, matrix ? ['surface'] : ['menu', 'landing', 'surface', 'play', 'combat']);
  const coast = selected.includes('ferry'),
    eye = selected.includes('cyclone'),
    crossing = selected.includes('crossing');
  return {
    mode,
    dpr,
    scopes: selected,
    levels: review
      ? [1, 2].filter((level) => (level === 1 ? coast : eye || crossing))
      : choose(v.levels, worlds, matrix ? worlds : ['1']).map(Number),
    regions: review
      ? [0, 1].filter((region) => (region === 0 ? coast || crossing : eye || crossing))
      : choose(v.regions, regions, matrix ? regions : ['0']).map(Number),
    phases: review
      ? []
      : choose(v.phases, phases, matrix ? phases : ['day']).map((name) => ({ name, index: phases.indexOf(name) })),
    qualities: choose(v.quality, Object.keys(qualityNames), ['auto']),
    sizes,
    frames,
    tolerance,
    out,
    baseline,
    metal: !!v.metal,
    list: !!v.list,
    hd: !!v.hd,
  };
}
