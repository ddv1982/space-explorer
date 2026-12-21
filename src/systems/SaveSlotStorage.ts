import { getBrowserStorage } from '@/storage/storedPreference';
import { seedHash } from '@/utils/seededRandom';
import { getLevelConfig, isLastLevel, normalizeAuthoredLevelNumber } from '../config/levels/selectors';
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
/** Older clients only understand a sector start. Keep crossings out of their slot. */
export const AUTOSAVE_SLOT_ID = 'autosave';
const checkpointKey = 'space-explorer.crossing.v1.';
const autoKey = SAVE_SLOT_ENTRY_STORAGE_KEY_PREFIX + AUTOSAVE_SLOT_ID;
export type CrossingStage = 'escape' | 'orbit' | 'refit';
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
  stage?: CrossingStage;
  drive?: boolean;
}

interface SaveSlotEntryV2 {
  version: 2;
  id: SaveSlotId;
  deleted: boolean;
  retired?: number;
  record?: SaveSlotRecordV1;
}

const SAVE_SLOTS_VERSION = 1 as const;

function isSaveSlotId(value: unknown): value is SaveSlotId {
  return typeof value === 'string' && SAVE_SLOT_IDS.includes(value as SaveSlotId);
}

function getSafeLevelName(level: number): string {
  return getLevelConfig(level)?.name || `Level ${level}`;
}

function normalizeRunSummaryData(value: unknown, fallbackLevel: number, fallbackScore: number): RunSummaryData {
  if (!isObjectRecord(value)) {
    return {
      finalScore: fallbackScore,
      deathCause: null,
      levelReached: fallbackLevel,
    };
  }

  return {
    finalScore: normalizePersistedScore(value.finalScore, fallbackScore),
    deathCause: normalizeDeathCause(value.deathCause),
    levelReached: normalizeAuthoredLevelNumber(normalizeFiniteNumber(value.levelReached, fallbackLevel)),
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

  if (!isObjectRecord(value.playerState) || !isObjectRecord(value.playerState.upgrades)) {
    return null;
  }
  const playerState = normalizePersistedPlayerState(value.playerState);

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
  const raw = storage.getItem(SAVE_SLOT_STORAGE_KEY);
  try {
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
    if (!storage) return;
    try {
      const raw = storage.getItem(SAVE_SLOT_ENTRY_STORAGE_KEY_PREFIX + id);
      let entry = readSlotEntry(raw, id);
      const deleted = entry === null;
      if (entry === undefined) {
        legacy ??= readLegacySlots(storage);
        entry = normalizeSaveSlotRecord(legacy[id], id);
      }
      const base = seedHash(raw ?? JSON.stringify(legacy?.[id] ?? null));
      const slot = { base, revision: base, deleted, record: entry, next: 0, readable: true };
      if (id === AUTOSAVE_SLOT_ID) readCrossings(storage, slot);
      return slot;
    } catch {
      return;
    }
  };
}

function readSlotEntry(rawValue: string | null, id: SaveSlotId): SaveSlotRecordV1 | null | undefined {
  try {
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

// Alternate two copies so a corrupt or interrupted write never replaces the
// last valid crossing. A different sector start or tombstone retires both.
interface SlotSnapshot {
  base: number;
  revision: number;
  record: SaveSlotRecordV1 | null;
  next: number;
  readable: boolean;
}

function readCrossings(storage: Storage, slot: SlotSnapshot) {
  for (const index of [0, 1]) {
    let raw: string | null;
    try {
      raw = storage.getItem(checkpointKey + index);
    } catch {
      slot.readable = false;
      continue;
    }
    if (!raw) continue;
    try {
      const { check, ...value } = JSON.parse(raw);
      // Check the bytes as written, not the current field order or generated labels.
      if (value.base !== slot.base || check !== seedHash(JSON.stringify(value))) continue;
      const { stage, drive } = value;
      const saved = normalizeSaveSlotRecord(value.record, AUTOSAVE_SLOT_ID);
      if (!saved || saved.playerState.voyage || !saved.playerState.remainingLives || !saved.playerState.currentHp)
        continue;
      const last = isLastLevel(saved.playerState.level);
      if (stage !== 'orbit' && stage !== (last ? 'escape' : 'refit')) continue;
      if (drive !== undefined && (stage !== 'refit' || typeof drive !== 'boolean')) continue;
      if (!Number.isFinite(Date.parse(saved.savedAt))) continue;
      if (slot.record?.stage && Date.parse(slot.record.savedAt) >= Date.parse(saved.savedAt)) continue;
      slot.record = { ...saved, stage, drive };
      slot.revision = check;
      slot.next = 1 - index;
    } catch {
      // The other copy and the sector start remain independently readable.
    }
  }
}

function writeVerified(key: string, value: unknown): boolean {
  const storage = getBrowserStorage();
  if (!storage) return false;

  try {
    const bytes = JSON.stringify(value);
    const prior = storage.getItem(key);
    storage.setItem(key, bytes);
    const result = storage.getItem(key);
    if (result === bytes) return true;
    if (result !== prior && key === autoKey && readSlotEntry(result, AUTOSAVE_SLOT_ID) === undefined) {
      if (prior === null) storage.removeItem(key);
      else storage.setItem(key, prior);
    }
    return false;
  } catch {
    return false;
  }
}

function writeSlotEntry(entry: SaveSlotEntryV2) {
  return writeVerified(SAVE_SLOT_ENTRY_STORAGE_KEY_PREFIX + entry.id, entry);
}

const owners = new WeakMap<object, number | undefined>();

export function ownAutosave(registry: object) {
  owners.set(registry, slotReader()(AUTOSAVE_SLOT_ID)?.revision);
}

export function ownsAutosave(registry: object, slot = slotReader()(AUTOSAVE_SLOT_ID)) {
  return !owners.has(registry) || owners.get(registry) === slot?.revision;
}

export function saveCampaign(
  registry: object,
  state: PlayerStateData,
  summary: RunSummaryData,
  stage?: CrossingStage,
  drive?: boolean
) {
  const slot = slotReader()(AUTOSAVE_SLOT_ID);
  if (!slot?.readable || state.voyage) return false;
  if (!ownsAutosave(registry, slot)) return 'changed';
  const previous = Date.parse(slot.record?.savedAt ?? '');
  const time = Math.max(Date.now(), (previous || 0) + 1);
  if (time > 8.64e15) return false;
  const record = createSaveSlotRecord(AUTOSAVE_SLOT_ID, state, summary, new Date(time));
  if (stage) {
    // Older builds reuse the same deletion marker. Give a new run its own
    // base so an old tab deleting a later sector cannot revive this crossing.
    const marker =
      slot.deleted && !slot.record ? { version: 2, id: AUTOSAVE_SLOT_ID, deleted: true, retired: Math.random() } : null;
    const base = marker ? seedHash(JSON.stringify(marker)) : slot.base;
    const value = { base, stage, drive, record };
    const check = seedHash(JSON.stringify(value));
    if (!writeVerified(checkpointKey + slot.next, { ...value, check })) return false;
    if (marker && !writeVerified(autoKey, marker)) return false;
  } else if (!writeSaveSlot(record)) return false;
  const current = slotReader()(AUTOSAVE_SLOT_ID);
  if (current?.record?.savedAt !== record.savedAt || current.record.stage !== stage) return false;
  owners.set(registry, current.revision);
  return true;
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
  return SAVE_SLOT_IDS.map((id) => formatSaveSlotViewModel(id, read(id)?.record ?? null, today));
}

export function readSaveSlot(id: SaveSlotId): SaveSlotRecordV1 | null {
  return slotReader()(id)?.record ?? null;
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

export function deleteSaveSlot(id: SaveSlotId, registry?: object): boolean {
  const slot = slotReader()(id);
  if (registry && !ownsAutosave(registry, slot)) return false;
  if (!slot) return !isSaveStorageAvailable();
  if (!slot.readable) return false;
  if (!slot.record) return true;
  // A clock reading can repeat. Retire the revision, including its previous base, instead.
  const retired = id === AUTOSAVE_SLOT_ID ? slot.revision : undefined;
  if (!writeSlotEntry({ version: 2, id, deleted: true, retired })) return false;
  const after = slotReader()(id);
  if (!after?.readable || after.record) return false;
  if (registry) owners.set(registry, after.revision);
  return true;
}

export function createSaveSlotRecord(
  id: SaveSlotId,
  playerState: PlayerStateData,
  runSummary: RunSummaryData,
  savedAt: Date = new Date()
): SaveSlotRecordV1 {
  const normalizedPlayerState = normalizePersistedPlayerState(playerState);

  return {
    version: SAVE_SLOTS_VERSION,
    id,
    savedAt: savedAt.toISOString(),
    playerState: normalizedPlayerState,
    runSummary: normalizeRunSummaryData(runSummary, normalizedPlayerState.level, normalizedPlayerState.score),
    label: createSaveSlotLabel(normalizedPlayerState),
  };
}
