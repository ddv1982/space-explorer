import { lastFlight, readMemory, type Memory } from '@/config/story/memory';
import { storedRecord } from '@/storage/storedPreference';
import { createSeededRandom } from '@/utils/seededRandom';
import type { PlayerStateData } from '../playerState/types';

export type Mode = 'plus' | 'daily' | 'frontier';
export interface Voyage {
  mode: Mode;
  seed: number;
  leg: number;
  memory?: Memory;
}
export const modeNames = { plus: 'New Game+', daily: 'Daily Expedition', frontier: 'Endless Frontier' };

export function utcDay(now = new Date()) {
  return Number(now.toISOString().slice(0, 10).replace(/-/g, ''));
}
export function dailyStart(day: number) {
  return 5 + Math.floor(createSeededRandom('expedition-' + day)() * 7);
}
export function readVoyage(value: unknown): Voyage | undefined {
  const { mode, seed, leg, memory: previous } = storedRecord(value);
  if (mode !== 'daily' && mode !== 'frontier' && mode !== 'plus') return;
  if (typeof seed !== 'number' || !Number.isInteger(seed) || seed < 1 || seed > 0xffffffff) return;
  if (typeof leg !== 'number' || !Number.isSafeInteger(leg) || leg < 1 || (mode === 'daily' && leg > 3)) return;
  const memory = mode === 'plus' && readMemory(previous);
  return { mode, seed, leg, ...(memory ? { memory } : {}) };
}

export function departure(mode: Mode, seed: number): Partial<PlayerStateData> {
  const voyage = { mode, seed, leg: 1 };
  if (mode === 'plus')
    return {
      voyage: { ...voyage, memory: lastFlight.reload((local, saved, unsaved) => (unsaved ? local : saved)) },
      systems: { support: 'surgeCore', late: null },
    };
  const level = mode === 'daily' ? dailyStart(seed) : 4;
  const upgrades = { hp: 4, damage: 3, fireRate: 3, shield: 2, turrets: 1 };
  return { level, voyage, upgrades, currentShields: 2, systems: { support: 'wingman', late: 'overdrive' } };
}

export function storyFlight(v?: Voyage) {
  return !v || v.mode === 'plus';
}

/** Bonus flights leave the existing campaign autosave alone. */
export function savePolicy(v?: Voyage) {
  return !v ? 'campaign' : v.mode === 'plus' ? 'manual' : 'none';
}
