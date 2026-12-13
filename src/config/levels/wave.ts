import type { ChoreographedWaveConfig, EnemyType, WaveFormation } from './types';

type WaveOptions = Omit<ChoreographedWaveConfig, 'atMs' | 'type' | 'formation' | 'count' | 'lane'>;

/** Times are relative to the section. Special rules stay named at each call site. */
export function wave(
  atMs: number,
  type: EnemyType,
  formation: WaveFormation,
  count: number,
  lane: number,
  options?: WaveOptions
): ChoreographedWaveConfig {
  return { atMs, type, formation, count, lane, ...options };
}
