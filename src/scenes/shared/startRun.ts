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
import { AUTOSAVE_SLOT_ID, deleteSaveSlot, ownAutosave } from '../../systems/SaveSlotStorage';
import { gameAlert } from '@/ui/dom';
import { createRunSeed } from '../../systems/runVariation';
import { prepareScene, startRegisteredScene } from '../sceneRegistry';

/** Starts a run from sector 1. Without a seed it gets a new one; RETRY passes the lost run's seed. */
export async function startFreshRun(scene: Phaser.Scene, runSeed?: number, hull: ShipHullId = getSelectedShipHull()) {
  const key = runSeed === undefined && radioSetting.get() !== 'off' ? 'Prologue' : 'Game';
  if (runSeed === undefined) ownAutosave(scene.registry);
  const ready = await prepareScene(scene, key);
  if (!ready) return ready;
  if (!deleteSaveSlot(AUTOSAVE_SLOT_ID, scene.registry)) {
    gameAlert('save-warning', 'Cannot replace autosave. Check storage and other tabs.');
    return false;
  }
  gameAlert('save-warning', null);
  resetPlayerState(scene.registry, runSeed ?? createRunSeed(), hull);
  resetRunSummary(scene.registry);
  scene.scene.start(key);
  return true;
}

export function startPreparedRun(scene: Phaser.Scene) {
  return startRegisteredScene(scene, 'Game');
}

/** Bonus flights never replace a campaign autosave. Retry preserves even a previous UTC day's route. */
export async function startExpedition(
  scene: Phaser.Scene,
  mode: Mode,
  seed = mode === 'daily' ? utcDay() : createRunSeed(),
  hull: ShipHullId = mode === 'daily' ? 'vanguard' : getSelectedShipHull()
) {
  // Pause can subsequently load a manual campaign without going through the menu.
  ownAutosave(scene.registry);
  const ready = await prepareScene(scene, 'Game');
  if (!ready) return ready;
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
  scene.scene.start('Game');
  return true;
}
