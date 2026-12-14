import { setSelectedShipHull, type ShipHullSpec } from '@/config/shipHulls';
import { difficultyNames, getGameplayDifficultyTier, setGameplayDifficultyTier } from '@/config/gameplayDifficulty';
import { getVisualQualityTier, setVisualQualityTier } from '@/config/visualQuality';
import { createArmingAction } from '@/systems/armingAction';
import {
  getSaveSlotName,
  readSaveSlot,
  deleteSaveSlot,
  isSaveStorageAvailable,
  type SaveSlotId,
  type SaveSlotRecordV1,
} from '@/systems/SaveSlotStorage';
import type { MenuViewHandlers } from './menuView';

interface Deck {
  click(): void;
  showHull(hull: ShipHullSpec): void;
  status(message: string, error?: boolean): void;
  launch(): void;
  expedition: MenuViewHandlers['onExpedition'];
  resume(record: SaveSlotRecordV1): void;
}

const browser = {
  difficulty: getGameplayDifficultyTier,
  quality: getVisualQualityTier,
  saveDifficulty: setGameplayDifficultyTier,
  saveQuality: setVisualQualityTier,
  reload: () => window.location.reload(),
  available: isSaveStorageAvailable,
  read: readSaveSlot,
  remove: deleteSaveSlot,
};

/** All launch buttons share one latch until the scene closes. Delete confirmation belongs to this visit. */
export function menuActions(deck: Deck, io = browser) {
  let pending = false;
  const start = (run: () => void) => {
    if (pending) return;
    pending = true;
    run();
  };
  const confirm = createArmingAction<SaveSlotId>((id) => {
    if (io.remove(id)) deck.status(`${getSaveSlotName(id)} cleared.`);
    else deck.status('Failed to delete slot. Check browser storage permissions.', true);
  });
  const available = () => {
    deck.click();
    if (io.available()) return true;
    confirm.cancel();
    deck.status('Save slots unavailable in this browser context.', true);
    return false;
  };
  const handlers: MenuViewHandlers = {
    onSelectHull(hull) {
      if (pending) return false;
      deck.click();
      if (!setSelectedShipHull(hull.id)) return false;
      deck.showHull(hull);
      return true;
    },
    onNewRun: () =>
      start(() => {
        deck.click();
        deck.launch();
      }),
    onExpedition: (mode, seed) =>
      start(() => {
        deck.click();
        deck.expedition(mode, seed);
      }),
    onToggleSettings: deck.click,
    onLoadSlot(id) {
      if (!available()) return;
      const record = io.read(id);
      if (!record) return deck.status(`${getSaveSlotName(id)} is empty.`, true);
      start(() => deck.resume(record));
    },
    onDeleteSlot(id) {
      if (available() && !confirm.trigger(id)) deck.status(`Tap DEL again to confirm ${getSaveSlotName(id)}.`);
    },
    settings: {
      difficulty: io.difficulty(),
      quality: io.quality(),
      onSelectDifficulty(tier) {
        if (tier === io.difficulty()) return false;
        deck.click();
        const saved = io.saveDifficulty(tier);
        deck.status(
          saved
            ? `Difficulty set to ${difficultyNames[tier].toUpperCase()}.`
            : 'Unable to save difficulty in this browser context.',
          !saved
        );
        return saved;
      },
      onSelectQuality(tier) {
        if (tier === io.quality()) return false;
        deck.click();
        if (!io.saveQuality(tier)) {
          deck.status('Unable to save visual quality in this browser context.', true);
          return false;
        }
        io.reload();
        return true;
      },
    },
  };
  return { handlers, start, canRestart: () => !pending };
}
