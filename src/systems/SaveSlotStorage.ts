import { getBrowserStorage } from '@/storage/storedPreference';
import { getLevelConfig, getTotalLevels } from '../config/LevelsConfig';
import { normalizeDeathCause } from './PlayerDamage';
import type { PlayerStateData, RunSummaryData } from './PlayerState';
import {
  isObjectRecord,
  normalizeFiniteNumber,
  normalizePersistedPlayerState,
  normalizePersistedScore,
} from './PlayerState';
import { formatSaveSlotViewModel, getSaveSlotName, type SaveSlotViewModel } from './saveSlots/viewModel';

export { getSaveSlotName, type SaveSlotViewModel };

export const SAVE_SLOT_STORAGE_KEY = 'space-explorer.saveSlots.v1';
export const SAVE_SLOT_ENTRY_STORAGE_KEY_PREFIX = 'space-explorer.saveSlot.v2.';
/** The slots the player saves to from the pause panel. */
const MANUAL_SAVE_SLOT_IDS = ['slot-1', 'slot-2', 'slot-3'] as const;
/** Written on leaving the refit bay and cleared when the run ends, so it never offers a dead run. */
export const AUTOSAVE_SLOT_ID = 'autosave';
/** The board always lists autosave first, followed by manual slot number. */
const SAVE_SLOT_IDS = [AUTOSAVE_SLOT_ID, ...MANUAL_SAVE_SLOT_IDS] as const;

export type SaveSlotId = (typeof SAVE_SLOT_IDS)[number];

export interface SaveSlotLabel {
  level: number;
  levelName: string;
  score: number;
  remainingLives: number;
}

export interface SaveSlotRecordV1 {
  version: 1;
  id: SaveSlotId;
  savedAt: string;
  playerState: PlayerStateData;
  runSummary: RunSummaryData;
  label: SaveSlotLabel;
}

interface SaveSlotEntryV2 {
  version: 2;
  id: SaveSlotId;
  deleted: boolean;
  record?: SaveSlotRecordV1;
}

const SAVE_SLOTS_VERSION = 1 as const;

function isSaveSlotId(value: unknown): value is SaveSlotId {
  return typeof value === 'string' && SAVE_SLOT_IDS.includes(value as SaveSlotId);
}

function normalizePositiveInteger(value: unknown, fallback: number): number {
  return Math.max(1, Math.floor(normalizeFiniteNumber(value, fallback)));
}

function normalizeKnownLevel(value: unknown, fallback: number): number {
  const totalLevels = Math.max(1, Math.floor(normalizeFiniteNumber(getTotalLevels(), 1)));
  return Math.min(totalLevels, normalizePositiveInteger(value, fallback));
}

function getSafeLevelName(level: number): string {
  try {
    const levelName = getLevelConfig(level).name;
    return typeof levelName === 'string' && levelName.length > 0
      ? levelName
      : `Level ${Math.max(1, Math.floor(normalizeFiniteNumber(level, 1)))}`;
  } catch {
    return `Level ${Math.max(1, Math.floor(normalizeFiniteNumber(level, 1)))}`;
  }
}

function normalizePlayerStateData(value: unknown): PlayerStateData | null {
  if (!isObjectRecord(value) || !isObjectRecord(value.upgrades)) {
    return null;
  }

  return normalizePersistedPlayerState({
    ...value,
    level: normalizeKnownLevel(value.level, 1),
  });
}

function normalizeRunSummaryData(value: unknown, fallbackLevel: number, fallbackScore: number): RunSummaryData {
  if (!isObjectRecord(value)) {
    return {
      finalScore: fallbackScore,
      deathCause: null,
      levelReached: normalizeKnownLevel(fallbackLevel, 1),
    };
  }

  return {
    finalScore: normalizePersistedScore(value.finalScore, fallbackScore),
    deathCause: normalizeDeathCause(value.deathCause),
    levelReached: normalizeKnownLevel(value.levelReached, fallbackLevel),
  };
}

function createSaveSlotLabel(playerState: PlayerStateData): SaveSlotLabel {
  const level = playerState.level;

  return {
    level,
    levelName: getSafeLevelName(level),
    score: playerState.score,
    remainingLives: playerState.remainingLives,
  };
}

function normalizeSaveSlotRecord(value: unknown, expectedId: SaveSlotId): SaveSlotRecordV1 | null {
  if (!isObjectRecord(value) || value.version !== SAVE_SLOTS_VERSION || !isSaveSlotId(value.id)) {
    return null;
  }

  if (value.id !== expectedId) {
    return null;
  }

  const playerState = normalizePlayerStateData(value.playerState);
  if (!playerState) {
    return null;
  }

  return {
    version: SAVE_SLOTS_VERSION,
    id: expectedId,
    savedAt: typeof value.savedAt === 'string' ? value.savedAt : new Date(0).toISOString(),
    playerState,
    runSummary: normalizeRunSummaryData(value.runSummary, playerState.level, playerState.score),
    label: createSaveSlotLabel(playerState),
  };
}

function readLegacySlots(storage: Storage): Record<string, unknown> {
  try {
    const raw = storage.getItem(SAVE_SLOT_STORAGE_KEY);
    const value: unknown = raw && JSON.parse(raw);
    if (isObjectRecord(value) && value.version === SAVE_SLOTS_VERSION && isObjectRecord(value.slots))
      return value.slots;
  } catch {
    // A corrupt legacy envelope must not hide valid per-slot entries.
  }
  return {};
}

/** One read operation shares the legacy envelope. A v2 deletion is final, even if v1 still has data. */
function slotReader() {
  const storage = getBrowserStorage();
  let legacy: Record<string, unknown> | undefined;
  return (id: SaveSlotId) => {
    if (!storage) return null;
    const entry = readSlotEntry(storage, id);
    if (entry !== undefined) return entry;
    legacy ??= readLegacySlots(storage);
    try {
      return normalizeSaveSlotRecord(legacy[id], id);
    } catch {
      return null;
    }
  };
}

function readSlotEntry(storage: Storage, id: SaveSlotId): SaveSlotRecordV1 | null | undefined {
  try {
    const rawValue = storage.getItem(`${SAVE_SLOT_ENTRY_STORAGE_KEY_PREFIX}${id}`);
    if (!rawValue) return undefined;

    const value: unknown = JSON.parse(rawValue);
    if (!isObjectRecord(value) || value.version !== 2 || value.id !== id || typeof value.deleted !== 'boolean') {
      return undefined;
    }
    if (value.deleted) return null;
    return normalizeSaveSlotRecord(value.record, id) ?? undefined;
  } catch {
    return undefined;
  }
}

function writeSlotEntry(entry: SaveSlotEntryV2): boolean {
  const storage = getBrowserStorage();
  if (!storage) return false;

  try {
    storage.setItem(`${SAVE_SLOT_ENTRY_STORAGE_KEY_PREFIX}${entry.id}`, JSON.stringify(entry));
    return true;
  } catch {
    return false;
  }
}

function clonePlayerState(playerState: PlayerStateData): PlayerStateData {
  return {
    ...playerState,
    upgrades: { ...playerState.upgrades },
    helperWing: {
      grantedSlots: playerState.helperWing.grantedSlots,
      slots: playerState.helperWing.slots.map((slot) => ({ ...slot })),
    },
  };
}

export function isSaveStorageAvailable(): boolean {
  // Storage can be full and still contain readable flights. Only real writes test quota.
  const storage = getBrowserStorage();
  if (!storage) return false;
  try {
    storage.getItem(SAVE_SLOT_STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}

export function listSaveSlots(): SaveSlotViewModel[] {
  const read = slotReader();
  const today = new Date();
  return SAVE_SLOT_IDS.map((id) => formatSaveSlotViewModel(id, read(id), today));
}

export function readSaveSlot(id: SaveSlotId): SaveSlotRecordV1 | null {
  return slotReader()(id);
}

export function writeSaveSlot(record: SaveSlotRecordV1): SaveSlotRecordV1 | null {
  const normalizedRecord = normalizeSaveSlotRecord(record, record.id);
  if (!normalizedRecord) {
    return null;
  }

  if (
    !writeSlotEntry({
      version: 2,
      id: normalizedRecord.id,
      deleted: false,
      record: normalizedRecord,
    })
  ) {
    return null;
  }

  return normalizedRecord;
}

export function deleteSaveSlot(id: SaveSlotId): boolean {
  if (!readSaveSlot(id)) {
    return true;
  }

  return writeSlotEntry({ version: 2, id, deleted: true });
}

export function createSaveSlotRecord(
  id: SaveSlotId,
  playerState: PlayerStateData,
  runSummary: RunSummaryData,
  savedAt: Date = new Date()
): SaveSlotRecordV1 {
  const normalizedPlayerState = normalizePlayerStateData(playerState) ?? playerState;

  return {
    version: SAVE_SLOTS_VERSION,
    id,
    savedAt: savedAt.toISOString(),
    playerState: clonePlayerState(normalizedPlayerState),
    runSummary: normalizeRunSummaryData(runSummary, normalizedPlayerState.level, normalizedPlayerState.score),
    label: createSaveSlotLabel(normalizedPlayerState),
  };
}
