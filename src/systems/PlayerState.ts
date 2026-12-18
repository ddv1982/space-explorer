import { readFieldwork, scoreOnly } from './exploration/rewards';
import { readVoyage, storyFlight } from '@/systems/expedition/modes';
import { maxSurveys, EXPEDITION } from '@/config/expedition';
import {
  DIFFICULTIES,
  isGameplayDifficultyTier,
  difficultyRules,
  getGameplayDifficultyTier,
  type GameplayDifficultyTier,
} from '@/config/gameplayDifficulty';
import { normalizeDeathCause } from './PlayerDamage';
import { readBranches, normalizeUpgradeLevel } from '../config/UpgradesConfig';
import { NO_SHIP_SYSTEMS, normalizeShipSystems } from '@/config/shipSystems';
import { isDiscipline, getShipHull, normalizeShipHull, type ShipHullId } from '@/config/shipHulls';
import { normalizeAuthoredLevelNumber } from '../config/levels/selectors';
import { PLAYER_CONFIG } from '../config/playerConfig';
import type { PersistentHelperWingState, PlayerStateData, RunSummaryData } from './playerState/types';

export type * from './playerState/types';

export interface PlayerStateRegistry {
  get(key: string): unknown;
  set(key: string, value: unknown): unknown;
}

const PLAYER_STATE_KEY = 'playerState';
const AUTOSAVE_WARNING_KEY = 'autosaveWarning';
const DEFAULT_REMAINING_LIVES = PLAYER_CONFIG.startingLives;
const RUN_SUMMARY_KEYS = {
  finalScore: 'finalScore',
  levelReached: 'levelReached',
  deathCause: 'deathCause',
} as const;
const DEFAULT_RUN_SUMMARY: RunSummaryData = {
  finalScore: 0,
  levelReached: 1,
  deathCause: null,
};
const MAX_HELPER_WING_SLOTS = 4;
export const MAX_CURRENT_SHIELDS = 8;

/** Changing difficulty or loading a legacy ship never strips banked charges. */
export function collectShield(player: { shields: number }): boolean {
  const tier = getGameplayDifficultyTier();
  if (player.shields >= difficultyRules[tier].pickups) return false;
  player.shields++;
  return true;
}

export function isObjectRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function normalizeFiniteNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function normalizeNonNegativeInteger(value: unknown, fallback: number): number {
  return Math.max(0, Math.floor(normalizeFiniteNumber(value, fallback)));
}

function normalizeBoundedInteger(value: unknown, fallback: number, maximum: number): number {
  return Math.min(maximum, normalizeNonNegativeInteger(value, fallback));
}

function normalizeBoundedNumber(value: unknown, fallback: number, maximum: number): number {
  return Math.min(maximum, Math.max(0, normalizeFiniteNumber(value, fallback)));
}

export function normalizePersistedScore(value: unknown, fallback: number): number {
  return normalizeBoundedInteger(value, fallback, Number.MAX_SAFE_INTEGER);
}

function getMaxHpForHullTier(hullTier: number, hull?: ShipHullId): number {
  return Math.max(1, PLAYER_CONFIG.baseMaxHp + getShipHull(hull).hpDelta + hullTier * PLAYER_CONFIG.hpPerUpgrade);
}

function getDefaultPlayerState(): PlayerStateData {
  return {
    level: 1,
    score: 0,
    creditsSpent: 0,
    runSeed: 0,
    easiestDifficulty: null,
    currentHp: PLAYER_CONFIG.baseMaxHp,
    remainingLives: DEFAULT_REMAINING_LIVES,
    currentShields: 0,
    upgrades: {
      hp: 0,
      damage: 0,
      fireRate: 0,
      shield: 0,
      turrets: 0,
    },
    systems: { ...NO_SHIP_SYSTEMS },
    helperWing: {
      slots: [],
      grantedSlots: 0,
    },
  };
}

function normalizeHelperWingState(state: unknown, maxPlayerHp: number): PersistentHelperWingState {
  if (!isObjectRecord(state)) {
    return { slots: [], grantedSlots: 0 };
  }

  const normalizedSlots = Array.isArray(state.slots)
    ? state.slots.slice(0, MAX_HELPER_WING_SLOTS).map((slot) => {
        if (!isObjectRecord(slot)) {
          return { remainingLives: 0, hp: 0 };
        }

        return {
          remainingLives: normalizeBoundedInteger(slot.remainingLives, 0, PLAYER_CONFIG.startingLives),
          hp: normalizeBoundedInteger(slot.hp, 0, maxPlayerHp),
        };
      })
    : [];

  const backwardCompatibleGrantedSlots =
    typeof state.grantedSlots === 'number' && Number.isFinite(state.grantedSlots)
      ? Math.min(MAX_HELPER_WING_SLOTS, Math.max(0, Math.floor(state.grantedSlots)))
      : normalizedSlots.length;

  const grantedSlots = Math.min(
    MAX_HELPER_WING_SLOTS,
    Math.max(backwardCompatibleGrantedSlots, normalizedSlots.length)
  );
  const slots = normalizedSlots.slice(0, grantedSlots);

  while (slots.length < grantedSlots) {
    slots.push({ remainingLives: 0, hp: 0 });
  }

  return {
    slots,
    grantedSlots,
  };
}

export function normalizePersistedPlayerState(value: unknown): PlayerStateData {
  const defaultState = getDefaultPlayerState();
  if (!isObjectRecord(value)) {
    return defaultState;
  }

  const upgradesInput = isObjectRecord(value.upgrades) ? value.upgrades : {};
  const upgrades = {
    hp: normalizeUpgradeLevel('hp', upgradesInput.hp, defaultState.upgrades.hp),
    damage: normalizeUpgradeLevel('damage', upgradesInput.damage, defaultState.upgrades.damage),
    fireRate: normalizeUpgradeLevel('fireRate', upgradesInput.fireRate, defaultState.upgrades.fireRate),
    shield: normalizeUpgradeLevel('shield', upgradesInput.shield, defaultState.upgrades.shield),
    turrets: normalizeUpgradeLevel('turrets', upgradesInput.turrets, defaultState.upgrades.turrets),
  };
  const hull = normalizeShipHull(value.hull);

  const maxShields = upgrades.shield + getShipHull(hull).startingShields;
  const currentShieldsInput = normalizeFiniteNumber(value.currentShields, maxShields);

  const score = normalizePersistedScore(value.score, defaultState.score);
  const voyage = readVoyage(value.voyage);
  const branches = storyFlight(voyage) ? readBranches(value.branches, upgrades) : undefined;
  const maxHp = getPlayerMaxHp({ upgrades, hull, branches });
  const fieldwork = storyFlight(voyage) ? readFieldwork(value.fieldwork, EXPEDITION.length) : undefined;

  return {
    ...(hull !== 'vanguard' ? { hull } : {}),
    ...(voyage ? { voyage } : {}),
    ...(fieldwork ? { fieldwork } : {}),
    ...(branches ? { branches } : {}),
    ...(isDiscipline(value.discipline) ? { discipline: value.discipline } : {}),
    ...(value.hotLaunch === true ? { hotLaunch: true } : {}),
    level: normalizeAuthoredLevelNumber(normalizeFiniteNumber(value.level, defaultState.level), defaultState.level),
    score,
    // Saves from before credits were split from score have spent nothing: their balance is their score.
    creditsSpent: normalizeBoundedInteger(value.creditsSpent, 0, score),
    ...(value.freed ? { freed: normalizeBoundedInteger(value.freed, 0, 7) } : {}),
    ...(value.rescues ? { rescues: normalizeBoundedInteger(value.rescues, 0, 2 ** EXPEDITION.length - 1) } : {}),
    ...(storyFlight(voyage)
      ? {
          ...(value.convoys ? { convoys: normalizeBoundedInteger(value.convoys, 0, 2 ** EXPEDITION.length - 1) } : {}),
          ...(value.wrecks ? { wrecks: normalizeBoundedInteger(value.wrecks, 0, 2 ** EXPEDITION.length - 1) } : {}),
          ...(value.flagships
            ? { flagships: normalizeBoundedInteger(value.flagships, 0, 2 ** EXPEDITION.length - 1) }
            : {}),
          ...(value.halcyonRepaired === true ? { halcyonRepaired: true as const } : {}),
          ...(value.truce === true ? { truce: true } : {}),
          ...(value.pattern === 'edge' ||
          value.pattern === 'weave' ||
          value.pattern === 'rush' ||
          value.pattern === 'range' ||
          value.pattern === 'seekers'
            ? { pattern: value.pattern }
            : {}),
          ...(value.ferry === 'searching' || value.ferry === 'safe' || value.ferry === 'missing'
            ? { ferry: value.ferry }
            : {}),
          ...(value.defector === true ? { defector: true as const } : {}),
          ...(value.korven === 'ally' ||
          value.korven === 'escaped' ||
          value.korven === 'wounded' ||
          value.korven === 'defeated'
            ? { korven: value.korven }
            : {}),
          ...(value.veyra === 'rescued' || value.veyra === 'towed' || value.veyra === 'withdrew'
            ? { veyra: value.veyra }
            : {}),
        }
      : {}),
    ...(value.duels ? { duels: normalizeBoundedInteger(value.duels, 0, 2 ** EXPEDITION.length - 1) } : {}),
    ...(value.passages ? { passages: normalizeBoundedInteger(value.passages, 0, maxSurveys()) } : {}),
    ...(value.surveys ? { surveys: normalizeBoundedInteger(value.surveys, 0, maxSurveys()) } : {}),
    runSeed: normalizeBoundedInteger(value.runSeed, 0, 0xffffffff),
    easiestDifficulty: isGameplayDifficultyTier(value.easiestDifficulty) ? value.easiestDifficulty : null,
    currentHp: normalizeBoundedNumber(value.currentHp, defaultState.currentHp, maxHp),
    currentShields: Math.max(0, Math.min(Math.floor(currentShieldsInput), MAX_CURRENT_SHIELDS)),
    remainingLives: normalizeBoundedInteger(
      value.remainingLives,
      defaultState.remainingLives,
      PLAYER_CONFIG.startingLives
    ),
    upgrades,
    systems: normalizeShipSystems(value.systems),
    helperWing: normalizeHelperWingState(value.helperWing, maxHp),
  };
}

// A read returns an independent snapshot. Only explicit writes change the shared registry.
export function getPlayerState(registry: Pick<PlayerStateRegistry, 'get'>): PlayerStateData {
  return normalizePersistedPlayerState(registry.get(PLAYER_STATE_KEY));
}

export function setPlayerState(registry: PlayerStateRegistry, state: PlayerStateData): void {
  registry.set(PLAYER_STATE_KEY, normalizePersistedPlayerState(state));
}

/** Commit related changes together, including when a legacy run is missing newer fields. */
export function updatePlayerState(registry: PlayerStateRegistry, changes: Partial<PlayerStateData>): PlayerStateData {
  const prior = registry.get(PLAYER_STATE_KEY);
  const state = normalizePersistedPlayerState({ ...(isObjectRecord(prior) ? prior : {}), ...changes });
  registry.set(PLAYER_STATE_KEY, state);
  return state;
}

/** Starts a clean run. `runSeed` decides its waves and sky; RETRY passes the lost run's seed back in. */
export function resetPlayerState(registry: PlayerStateRegistry, runSeed = 0, hull: ShipHullId = 'vanguard'): void {
  const normalizedHull = normalizeShipHull(hull);
  const spec = getShipHull(normalizedHull);
  const base = getDefaultPlayerState();
  registry.set(PLAYER_STATE_KEY, {
    ...base,
    ...(normalizedHull !== 'vanguard' ? { hull: normalizedHull } : {}),
    currentHp: getMaxHpForHullTier(0, normalizedHull),
    currentShields: spec.startingShields,
    runSeed,
  });
  registry.set(AUTOSAVE_WARNING_KEY, null);
}

/** Records a one-shot autosave failure notice for the incoming sector, or clears it with null. */
export function setAutosaveWarning(registry: Pick<PlayerStateRegistry, 'set'>, message: string | null): void {
  registry.set(AUTOSAVE_WARNING_KEY, message);
}

/** Reads and clears any pending autosave failure notice. */
export function consumeAutosaveWarning(registry: PlayerStateRegistry): string | null {
  const value = registry.get(AUTOSAVE_WARNING_KEY);
  if (typeof value !== 'string' || value.length === 0) return null;
  registry.set(AUTOSAVE_WARNING_KEY, null);
  return value;
}

export function getRunSummary(registry: PlayerStateRegistry): RunSummaryData {
  return {
    deathCause: normalizeDeathCause(registry.get(RUN_SUMMARY_KEYS.deathCause)),
    finalScore: normalizePersistedScore(
      registry.get(RUN_SUMMARY_KEYS.finalScore) as unknown,
      DEFAULT_RUN_SUMMARY.finalScore
    ),
    levelReached: normalizeAuthoredLevelNumber(
      normalizeFiniteNumber(registry.get(RUN_SUMMARY_KEYS.levelReached) as unknown, DEFAULT_RUN_SUMMARY.levelReached)
    ),
  };
}

export function setRunSummary(registry: PlayerStateRegistry, summary: Partial<RunSummaryData>): RunSummaryData {
  const currentSummary = getRunSummary(registry);
  const nextSummary: RunSummaryData = {
    deathCause: summary.deathCause === undefined ? currentSummary.deathCause : normalizeDeathCause(summary.deathCause),
    finalScore: normalizePersistedScore(summary.finalScore, currentSummary.finalScore),
    levelReached: normalizeAuthoredLevelNumber(
      normalizeFiniteNumber(summary.levelReached, currentSummary.levelReached)
    ),
  };

  registry.set(RUN_SUMMARY_KEYS.deathCause, nextSummary.deathCause);
  registry.set(RUN_SUMMARY_KEYS.finalScore, nextSummary.finalScore);
  registry.set(RUN_SUMMARY_KEYS.levelReached, nextSummary.levelReached);

  return nextSummary;
}

export function resetRunSummary(registry: PlayerStateRegistry): void {
  registry.set(RUN_SUMMARY_KEYS.deathCause, null);
  registry.set(RUN_SUMMARY_KEYS.finalScore, DEFAULT_RUN_SUMMARY.finalScore);
  registry.set(RUN_SUMMARY_KEYS.levelReached, DEFAULT_RUN_SUMMARY.levelReached);
}

export function getPlayerMaxHp(state: Pick<PlayerStateData, 'hull' | 'upgrades' | 'branches'>): number {
  return (
    getMaxHpForHullTier(normalizeUpgradeLevel('hp', state.upgrades.hp), state.hull) +
    (state.branches?.hp === 'armor' ? 2 : 0)
  );
}

export function getPlayerDamage(state: PlayerStateData): number {
  return 1 + state.upgrades.damage;
}

export function getPlayerFireRate(state: Pick<PlayerStateData, 'upgrades' | 'branches' | 'hotLaunch'>): number {
  return (
    (PLAYER_CONFIG.baseFireRate - state.upgrades.fireRate * 15) *
    (state.hotLaunch ? 0.88 : 1) *
    (state.branches?.fireRate === 'sustain' ? 0.88 : 1)
  );
}

/**
 * Notes the difficulty the run is being played on. A run that was ever on an easier setting stays in
 * that setting's records, so switching up just before the end cannot claim a harder best.
 */
export function noteRunDifficulty(registry: PlayerStateRegistry, tier: GameplayDifficultyTier): PlayerStateData {
  const state = getPlayerState(registry);
  const easiest =
    state.easiestDifficulty === null || DIFFICULTIES.indexOf(tier) < DIFFICULTIES.indexOf(state.easiestDifficulty)
      ? tier
      : state.easiestDifficulty;
  if (easiest === state.easiestDifficulty) return state;
  state.easiestDifficulty = easiest;
  setPlayerState(registry, state);
  return state;
}

/** Credits left to spend on upgrades. */
export function getAvailableCredits(state: Pick<PlayerStateData, 'score' | 'creditsSpent' | 'fieldwork'>): number {
  return Math.max(0, state.score - state.creditsSpent - scoreOnly(state.fieldwork));
}
