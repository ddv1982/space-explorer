import { setSelectedShipHull, type ShipHullSpec } from '@/config/shipHulls';
import { difficultyNames, getGameplayDifficultyTier, setGameplayDifficultyTier } from '@/config/gameplayDifficulty';
import { getVisualQualityTier, setVisualQualityTier } from '@/config/visualQuality';
import {
  AUTOSAVE_SLOT_ID,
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
  atlas(): void;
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

/** All launch buttons share one latch until the scene closes. */
export function menuActions(deck: Deck, io = browser) {
  let pending = false;
  const start = (run: () => void) => {
    if (pending) return;
    pending = true;
    run();
  };
  function selected(id: SaveSlotId, savedAt: string) {
    deck.click();
    if (!io.available()) {
      deck.status('Save slots unavailable in this browser context.', true);
      return;
    }
    const record = io.read(id);
    if (record?.savedAt === savedAt) return record;
    deck.status('Checkpoint changed. Select it again.', true);
  }
  const handlers: MenuViewHandlers = {
    onSelectHull(hull) {
      if (pending) return false;
      deck.click();
      if (!setSelectedShipHull(hull.id)) return false;
      deck.showHull(hull);
      return true;
    },
    onAtlas: () =>
      start(() => {
        deck.click();
        deck.atlas();
      }),
    onNewRun(savedAt) {
      if ((io.read(AUTOSAVE_SLOT_ID)?.savedAt ?? null) !== savedAt) {
        deck.status('Autosave changed. Select New Run again.', true);
        return;
      }
      start(() => {
        deck.click();
        deck.launch();
      });
    },
    onExpedition: (mode, seed) =>
      start(() => {
        deck.click();
        deck.expedition(mode, seed);
      }),
    onTogglePanel: deck.click,
    onLoadSlot(id, savedAt) {
      const record = selected(id, savedAt);
      if (record) start(() => deck.resume(record));
    },
    onDeleteSlot(id, savedAt) {
      if (!selected(id, savedAt)) return;
      if (io.remove(id)) deck.status(`${getSaveSlotName(id)} cleared.`);
      else deck.status('Delete failed. Check browser storage.', true);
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
