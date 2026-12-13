import type { ProceduralMusicLayerConfig } from '@/config/LevelsConfig';

type Timbre = NonNullable<ProceduralMusicLayerConfig['timbre']>;

// Relative harmonic amplitudes. Keep the low harmonics of Dawn's soft lead and drifting pads.
const partials: Record<Timbre, number[]> = {
  signal: [0, 1, 0.19, 0.06, 0.016],
  bell: [0, 1, 0.25, 0.085, 0.01, 0.047, 0, 0.022],
  reed: [0, 1, 0.24, 0.33, 0.09, 0.11, 0.047, 0.035],
  mist: [0, 1, 0.22, 0.134, 0.046, 0.05, 0.024, 0.012],
};
const cache = new WeakMap<BaseAudioContext, Map<Timbre, PeriodicWave>>();

export function instrument(ctx: BaseAudioContext, timbre: Timbre): PeriodicWave {
  let bank = cache.get(ctx);
  if (!bank) cache.set(ctx, (bank = new Map()));
  let wave = bank.get(timbre);
  if (!wave) {
    const amplitudes = Float32Array.from(partials[timbre]);
    wave = ctx.createPeriodicWave(new Float32Array(amplitudes.length), amplitudes);
    bank.set(timbre, wave);
  }
  return wave;
}
