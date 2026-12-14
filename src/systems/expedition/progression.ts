import { getTotalLevels } from '@/config/LevelsConfig';
import { getShipHull } from '@/config/shipHulls';
import { AUTOSAVE_SLOT_ID, createSaveSlotRecord, writeSaveSlot } from '../SaveSlotStorage';
import { savePolicy } from './modes';
import { syncHullUnlocks } from './records';
import {
  MAX_CURRENT_SHIELDS,
  getPlayerState,
  getPlayerMaxHp,
  getRunSummary,
  setAutosaveWarning,
  updatePlayerState,
  setRunSummary,
  type PlayerStateData,
  type PlayerStateRegistry,
} from '../PlayerState';
import { earnedLaunchShield } from './rewards';

export const AUTOSAVE_FAILED_MESSAGE = 'Autosave failed. Browser storage rejected the checkpoint.';

// Daily runs share three adjacent worlds. Frontier loops through boss sectors with a new sky each lap.
function nextLeg(state: PlayerStateData, total: number) {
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

/** The portrait, crossing prompt and actual handoff must agree, especially on a Frontier wrap. */
export function crossingDestination(state: PlayerStateData) {
  const total = getTotalLevels();
  const next = nextLeg(state, total);
  if (next) return { scene: 'Game', planet: next.level, next } as const;
  const last = state.level === total;
  const scene = state.voyage?.mode === 'daily' ? 'Victory' : last ? 'Epilogue' : 'PlanetIntermission';
  return { scene, planet: last ? 1 : state.level + 1 } as const;
}

/** Rewards are earned during the crossing, after the next planet was chosen. */
export function finishCrossing(registry: PlayerStateRegistry, state: PlayerStateData) {
  syncHullUnlocks(state);
  const destination = crossingDestination(state);
  const changes = { score: state.score, passages: state.passages };
  if (destination.scene === 'Game') {
    const hp = getPlayerMaxHp(state);
    const { next } = destination;
    updatePlayerState(registry, {
      ...changes,
      ...next,
      currentShields: Math.min(MAX_CURRENT_SHIELDS, next.currentShields + Number(earnedLaunchShield(state))),
      currentHp: state.voyage?.mode === 'frontier' ? Math.min(hp, state.currentHp + 2) : hp,
    });
  } else {
    updatePlayerState(registry, changes);
    if (destination.scene !== 'PlanetIntermission')
      setRunSummary(registry, { finalScore: state.score, levelReached: state.level });
  }
  return destination.scene;
}

/** The campaign and New Game+ both launch through the refit bay. */
export function advanceToNextLevel(registry: PlayerStateRegistry, hotLaunch = false) {
  const state = getPlayerState(registry);
  const next = updatePlayerState(registry, {
    level: state.level + 1,
    currentHp: getPlayerMaxHp(state) - Number(hotLaunch),
    hotLaunch,
    currentShields: Math.min(
      MAX_CURRENT_SHIELDS,
      state.upgrades.shield + getShipHull(state.hull).startingShields + Number(earnedLaunchShield(state))
    ),
  });
  syncHullUnlocks(next);
  return next;
}

/** Persists the campaign autosave on departure and records a one-shot warning if browser storage rejects it. */
export function persistCampaignAutosave(
  registry: PlayerStateRegistry,
  state: PlayerStateData,
  writeSlot: typeof writeSaveSlot = writeSaveSlot
): boolean {
  if (savePolicy(state.voyage) !== 'campaign') {
    setAutosaveWarning(registry, null);
    return true;
  }
  const saved = writeSlot(createSaveSlotRecord(AUTOSAVE_SLOT_ID, state, getRunSummary(registry)));
  setAutosaveWarning(registry, saved ? null : AUTOSAVE_FAILED_MESSAGE);
  return saved !== null;
}
