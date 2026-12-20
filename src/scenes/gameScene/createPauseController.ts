import { pausedCanvas } from '../shared/pausedCanvas';
import Phaser from 'phaser';
import { PauseStateController, type PauseSaveSlotAdapter, type PauseShipSystemsPort } from './PauseStateController';
import { PauseOverlay } from './PauseOverlay';
import type { ShipHullSpec } from '@/config/shipHulls';
import { audioManager } from '@/systems/AudioManager';
import type { MobileControls } from '@/systems/MobileControls';
import { getPlayerState, setPlayerState, setRunSummary, type PlayerStateData } from '@/systems/PlayerState';
import {
  createSaveSlotRecord,
  deleteSaveSlot,
  isSaveStorageAvailable,
  listSaveSlots,
  readSaveSlot,
  writeSaveSlot,
} from '@/systems/SaveSlotStorage';
import { startRegisteredScene } from '../sceneRegistry';

interface PauseContext {
  scene: Phaser.Scene;
  hull: ShipHullSpec;
  stopPlayerMotion: () => void;
  mobileControls: MobileControls;
  checkpoint: PlayerStateData;
  canSaveCurrentRun: () => boolean;
  shipSystems: PauseShipSystemsPort;
}

function createPauseSaveSlotAdapter(context: PauseContext, wake: () => void): PauseSaveSlotAdapter {
  let gameTransitionQueued = false;

  return {
    isAvailable: () => isSaveStorageAvailable(),
    list: () => listSaveSlots(),
    canSave: () => context.canSaveCurrentRun(),
    save: (slotId) => {
      // Combat replays from the opening wave. Keep the matching score, hull,
      // resources and story decisions. Only preferences can change mid-sector.
      const { easiestDifficulty, systems } = getPlayerState(context.scene.registry);
      const state = { ...context.checkpoint, easiestDifficulty, systems };
      const record = createSaveSlotRecord(slotId, state, {
        finalScore: state.score,
        levelReached: state.level,
        deathCause: null,
      });
      const writtenRecord = writeSaveSlot(record);

      if (!writtenRecord) {
        return { ok: false, message: 'Save failed. Browser storage rejected the checkpoint.' };
      }

      return {
        ok: true,
        message: `Saved start of ${writtenRecord.label.levelName} to slot ${writtenRecord.id.slice(-1)}.`,
      };
    },
    load: (slotId) => {
      const record = readSaveSlot(slotId);
      if (!record) {
        return { ok: false, message: 'No checkpoint stored in that slot.' };
      }

      if (gameTransitionQueued) {
        return { ok: false, message: 'Checkpoint load already in progress.' };
      }

      gameTransitionQueued = true;
      wake();
      context.scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
        setPlayerState(context.scene.registry, record.playerState);
        setRunSummary(context.scene.registry, record.runSummary);
      });
      startRegisteredScene(context.scene, 'Game');
      return { ok: true, message: `Loading ${record.label.levelName} checkpoint...` };
    },
    delete: (slotId) => {
      if (!deleteSaveSlot(slotId)) {
        return { ok: false, message: 'Delete failed. Browser storage rejected the update.' };
      }

      return { ok: true, message: `Slot ${slotId.slice(-1)} checkpoint cleared.` };
    },
  };
}

export function createPauseController(context: PauseContext): PauseStateController {
  const { scene } = context;
  const canvas = pausedCanvas(scene);
  // Phaser stops polling input when the canvas sleeps. Consume only the
  // resume key here so the same keypress cannot pause the next frame.
  function resumeKey(event: KeyboardEvent) {
    if (event.code !== 'Escape' || event.ctrlKey || event.metaKey || event.altKey) return;
    event.stopImmediatePropagation();
    event.preventDefault();
    if (!event.repeat) controller.togglePauseRequest(false);
  }
  function wake() {
    window.removeEventListener('keydown', resumeKey, true);
    scene.input.keyboard?.resetKeys();
    canvas.resume();
  }
  const controller = PauseStateController.create({
    createOverlay: (_, handlers) => new PauseOverlay().create(handlers, context.hull),
    cleanup: canvas.destroy,
    onPauseChange(paused) {
      audioManager.setPaused('gameplay', paused);
      if (!paused) return wake();
      window.addEventListener('keydown', resumeKey, true);
      // A touch event can arrive between frames. Finish hiding the HUD first.
      canvas.pause(true);
    },
    scene: context.scene,
    stopPlayerMotion: context.stopPlayerMotion,
    setMobileControlsBlocked: (blocked) => context.mobileControls.setBlocked(blocked),
    onReturnToMenu: () => {
      wake();
      audioManager.stopMusic();
      context.scene.scene.start('Menu');
    },
    saveSlotAdapter: createPauseSaveSlotAdapter(context, wake),
    shipSystems: context.shipSystems,
  });
  return controller;
}
