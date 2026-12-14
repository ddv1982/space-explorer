import { radioSetting } from '@/config/story/chapters';
import { getSelectedShipHull, getShipHull, type ShipHullId } from '@/config/shipHulls';
import type Phaser from 'phaser';
import { departure, utcDay, type Mode } from '@/systems/expedition/modes';
import {
  MAX_CURRENT_SHIELDS,
  resetPlayerState,
  resetRunSummary,
  getPlayerMaxHp,
  updatePlayerState,
} from '../../systems/PlayerState';
import { AUTOSAVE_SLOT_ID, deleteSaveSlot } from '../../systems/SaveSlotStorage';
import { createRunSeed } from '../../systems/runVariation';
import { startRegisteredScene } from '../sceneRegistry';

/** Starts a run from sector 1. Without a seed it gets a new one; RETRY passes the lost run's seed. */
export function startFreshRun(scene: Phaser.Scene, runSeed?: number, hull: ShipHullId = getSelectedShipHull()): void {
  // A new run replaces the old one, so its autosave would only offer a run the player left behind.
  deleteSaveSlot(AUTOSAVE_SLOT_ID);
  resetPlayerState(scene.registry, runSeed ?? createRunSeed(), hull);
  resetRunSummary(scene.registry);
  if (runSeed === undefined && radioSetting.get() !== 'off') startRegisteredScene(scene, 'Prologue');
  else startPreparedRun(scene);
}

export function startPreparedRun(scene: Phaser.Scene): void {
  startRegisteredScene(scene, 'Game');
}

/** Bonus flights never replace a campaign autosave. Retry preserves even a previous UTC day's route. */
export function startExpedition(
  scene: Phaser.Scene,
  mode: Mode,
  seed = mode === 'daily' ? utcDay() : createRunSeed(),
  hull: ShipHullId = mode === 'daily' ? 'vanguard' : getSelectedShipHull()
) {
  const effectiveHull = mode === 'daily' ? 'vanguard' : hull;
  resetPlayerState(scene.registry, seed, effectiveHull);
  resetRunSummary(scene.registry);
  const dep = departure(mode, seed);
  const hullShields = getShipHull(effectiveHull).startingShields;
  const state = updatePlayerState(scene.registry, {
    ...dep,
    ...(dep.currentShields !== undefined
      ? { currentShields: Math.min(MAX_CURRENT_SHIELDS, dep.currentShields + hullShields) }
      : {}),
  });
  updatePlayerState(scene.registry, { currentHp: getPlayerMaxHp(state) });
  startPreparedRun(scene);
}
