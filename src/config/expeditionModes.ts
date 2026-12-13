import { createStoredPreference, storedRecord } from './storedPreference';
import { getGameplayDifficultyTier } from './gameplayDifficulty';
import type { PlayerStateData } from '@/systems/playerState/types';
import type { BossConfig, LevelConfig } from './LevelsConfig';
import { createSeededRandom } from '@/utils/seededRandom';

export type Mode = 'plus' | 'daily' | 'frontier';
export interface Voyage {
  mode: Mode;
  seed: number;
  leg: number;
}
export const modeNames = { plus: 'New Game+', daily: 'Daily Expedition', frontier: 'Endless Frontier' };
export const campaignCleared = createStoredPreference('space-explorer.homecoming.v1', (value) => value === true);

export function utcDay(now = new Date()) {
  return Number(now.toISOString().slice(0, 10).replace(/-/g, ''));
}
export function dailyStart(day: number) {
  return 5 + Math.floor(createSeededRandom('expedition-' + day)() * 7);
}
export function readVoyage(value: unknown): Voyage | undefined {
  const { mode, seed, leg } = storedRecord(value);
  if (mode !== 'daily' && mode !== 'frontier' && mode !== 'plus') return;
  if (typeof seed !== 'number' || !Number.isInteger(seed) || seed < 1 || seed > 0xffffffff) return;
  if (typeof leg !== 'number' || !Number.isSafeInteger(leg) || leg < 1 || (mode === 'daily' && leg > 3)) return;
  return { mode, seed, leg };
}

export function departure(mode: Mode, seed: number): Partial<PlayerStateData> {
  const voyage = { mode, seed, leg: 1 };
  if (mode === 'plus') return { voyage, systems: { support: 'surgeCore', late: null } };
  const level = mode === 'daily' ? dailyStart(seed) : 4;
  const upgrades = { hp: 4, damage: 3, fireRate: 3, shield: 2, turrets: 1 };
  return { level, voyage, upgrades, currentShields: 2, systems: { support: 'wingman', late: 'overdrive' } };
}

// Daily runs share three adjacent worlds. Frontier loops through boss sectors with a new sky each lap.
export function nextLeg(state: PlayerStateData, total: number): Partial<PlayerStateData> | null {
  const v = state.voyage;
  if (!v || v.mode === 'plus' || (v.mode === 'daily' && v.leg === 3)) return null;
  const wrap = state.level === total;
  return {
    level: wrap ? 3 : state.level + 1,
    voyage: { ...v, leg: v.leg + 1 },
    ...(wrap
      ? {
          runSeed: (Math.imul(state.runSeed, 1664525) + 1013904223) >>> 0 || 1,
          surveys: 0,
          passages: 0,
          rescues: 0,
          duels: 0,
          freed: 0,
        }
      : {}),
    currentShields: v.mode === 'daily' ? 2 : state.currentShields + Number(state.currentShields < 2),
  };
}

// Keep the opening warning and the choreography inside each attack. Never mutate the shared campaign.
function remix(boss: BossConfig, pressure: number): BossConfig {
  const phases = boss.phases.map((phase) => {
    const attacks = phase.attacks.map((a) => {
      const cooldownMs = Math.max(550, Math.round(a.cooldownMs * (1 - pressure)));
      const solo = a.volley.length === 1 && a.volley[0].kind === 'spiral' && !a.volley[0].mirrored;
      if (!solo || pressure < 0.08) return { ...a, cooldownMs };
      // A narrow answer follows a slow spiral. Both use the same visible wind-up.
      return {
        ...a,
        cooldownMs,
        volley: [...a.volley, { kind: 'aimedBurst' as const, shots: 2, intervalMs: 185, speed: 0.92, originY: 24 }],
      };
    });
    if (attacks.length > 2) attacks.push(...attacks.splice(1, 1));
    return { ...phase, attacks };
  });
  return { ...boss, phases, ...(boss.twin ? { twin: remix(boss.twin, pressure) } : {}) };
}
export function expeditionLevel(config: LevelConfig, v?: Voyage): LevelConfig {
  if (!v || v.mode === 'daily') return config;
  const pressure = v.mode === 'plus' ? 0.09 : Math.min(0.18, 0.012 * v.leg);
  const sections = config.sections.map((section) => ({
    ...section,
    waves: section.waves?.map((w) => {
      if (w.count < 3 || w.type === 'swarm' || w.type === 'courier') return w;
      return { ...w, lane: 6 - (w.lane ?? 3), aceCount: Math.max(w.aceCount ?? 0, 1) };
    }),
  }));
  const tuned = { sections, spawnRateMultiplier: config.spawnRateMultiplier * (1 + pressure) };
  if (!config.boss) return { ...config, ...tuned };
  return { ...config, ...tuned, boss: remix(config.boss, pressure) };
}

// Keep one entry per mode and tier. Reading other tabs' records must not erase a local
// improvement when this tab's storage write failed.
const bests: Record<string, { seed: number; score: number }> = {};
const records = createStoredPreference('space-explorer.expeditionBests.v1', (value) => {
  for (const [key, item] of Object.entries(storedRecord(value))) {
    if (!/^(daily|frontier|plus)-(low|normal|high)$/.test(key)) continue;
    const { seed, score } = storedRecord(item);
    if (typeof seed !== 'number' || typeof score !== 'number' || !Number.isFinite(score) || score < 0) continue;
    const prior = bests[key];
    const differentDay = prior && key.startsWith('daily-') && seed !== prior.seed;
    if (!prior || (differentDay ? seed > prior.seed : score > prior.score)) bests[key] = { seed, score };
  }
  return bests;
});

export function expeditionBest(v: Voyage, score = 0, tier = getGameplayDifficultyTier()) {
  const book = records.reload();
  const key = v.mode + '-' + tier;
  const entry = book[key];
  const differentDay = entry && v.mode === 'daily' && entry.seed !== v.seed;
  const previous = differentDay ? 0 : (entry?.score ?? 0);
  if (score > previous && (!differentDay || entry.seed < v.seed)) {
    book[key] = { seed: v.seed, score };
    records.set(book);
  }
  return { best: Math.max(score, previous), isNewBest: score > 0 && score >= previous };
}
