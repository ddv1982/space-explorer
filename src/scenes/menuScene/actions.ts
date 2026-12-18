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
import type { Mode } from '@/systems/expedition/modes';
import type { MenuViewHandlers } from './menuView';

type Launch = Promise<boolean | undefined>;

interface Deck {
  click(confirm?: boolean): void;
  showHull(hull: ShipHullSpec): void;
  status(message: string, error?: boolean): void;
  launch(): Launch;
  atlas(): Launch;
  expedition(mode: Mode, seed?: number): Launch;
  resume(record: SaveSlotRecordV1): Launch;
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

/** All launch buttons share one latch until the scene closes or the download fails. */
export function menuActions(deck: Deck, io = browser) {
  let pending = false;
  const start = async (run: () => Launch) => {
    if (pending) return;
    pending = true;
    if ((await run()) === false) pending = false;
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
        deck.click(true);
        return deck.atlas();
      }),
    onNewRun(savedAt) {
      if ((io.read(AUTOSAVE_SLOT_ID)?.savedAt ?? null) !== savedAt) {
        deck.status('Autosave changed. Select New Run again.', true);
        return;
      }
      start(() => {
        deck.click(true);
        return deck.launch();
      });
    },
    onExpedition: (mode, seed) =>
      start(() => {
        deck.click(true);
        return deck.expedition(mode, seed);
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
