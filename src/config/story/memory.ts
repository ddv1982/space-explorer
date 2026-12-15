import { createStoredPreference, storedRecord } from '@/storage/storedPreference';

export type Ending = 'home' | 'signal' | 'guardian' | 'dawn';

export function isEnding(value: unknown): value is Ending {
  return value === 'home' || value === 'signal' || value === 'guardian' || value === 'dawn';
}

// One previous ending and two encounters. No pilot, slot, score, timestamp or flight trace.
export interface Memory {
  ending: Ending;
  ferry?: 'safe' | 'missing';
  korven: boolean;
}

export function readMemory(value: unknown): Memory | undefined {
  const { ending, ferry, korven } = storedRecord(value);
  if (!isEnding(ending)) return;
  return { ending, korven: korven === true, ...(ferry === 'safe' || ferry === 'missing' ? { ferry } : {}) };
}

export const lastFlight = createStoredPreference('space-explorer.lastFlight.v1', readMemory);
