import { beforeEach, describe, expect, setSystemTime, test } from 'bun:test';

import { latestFlight } from '../src/systems/saveSlots/viewModel';
import { getLevelConfig, getTotalLevels } from '../src/config/LevelsConfig';
import {
  consumeAutosaveWarning,
  getPlayerState,
  resetPlayerState,
  setPlayerState,
  type PlayerStateRegistry,
} from '../src/systems/PlayerState';
import {
  advanceToNextLevel,
  AUTOSAVE_FAILED_MESSAGE,
  finishCrossing,
  persistCampaignAutosave,
} from '../src/systems/expedition/progression';
import { collectContact } from '../src/systems/expedition/rewards';
import { finishRun } from '../src/systems/expedition/records';
import { claim } from '../src/systems/exploration/rewards';
import { mastery } from '../src/config/mastery';
import { site } from '../src/config/discoveries';
import { seedHash } from '../src/utils/seededRandom';
import {
  AUTOSAVE_SLOT_ID,
  SAVE_SLOT_ENTRY_STORAGE_KEY_PREFIX,
  SAVE_SLOT_STORAGE_KEY,
  ownAutosave,
  createSaveSlotRecord,
  deleteSaveSlot,
  isSaveStorageAvailable,
  listSaveSlots,
  readSaveSlot,
  writeSaveSlot,
  type SaveSlotId,
  type SaveSlotRecordV1,
  type SaveSlotViewModel,
} from '../src/systems/SaveSlotStorage';

class MemoryStorage implements Storage {
  private values = new Map<string, string>();

  get length(): number {
    return this.values.size;
  }

  clear(): void {
    this.values.clear();
  }

  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }

  key(index: number): string | null {
    return Array.from(this.values.keys())[index] ?? null;
  }

  removeItem(key: string): void {
    this.values.delete(key);
  }

  setItem(key: string, value: string): void {
    this.values.set(key, value);
  }
}

class ThrowingStorage extends MemoryStorage {
  override setItem(): void {
    throw new Error('storage disabled');
  }
}

function installWindow(localStorage: Storage): void {
  const globalScope = globalThis as unknown as { window?: { localStorage: Storage } };
  globalScope.window = { localStorage };
}

function uninstallWindow(): void {
  const globalScope = globalThis as unknown as { window?: unknown };
  delete globalScope.window;
}

type PlayerStateInput = Parameters<typeof createSaveSlotRecord>[1];
type RunSummaryInput = Parameters<typeof createSaveSlotRecord>[2];

const SAVED_AT = new Date('2026-04-27T10:30:00.000Z');

function playerState(overrides: Partial<PlayerStateInput> = {}): PlayerStateInput {
  return {
    level: 1,
    score: 100,
    creditsSpent: 0,
    runSeed: 0,
    easiestDifficulty: null,
    currentHp: 5,
    currentShields: 0,
    remainingLives: 3,
    upgrades: { hp: 0, damage: 0, fireRate: 0, shield: 0, turrets: 0 },
    systems: { support: null, late: null },
    helperWing: { grantedSlots: 0, slots: [] },
    ...overrides,
  };
}

function record(
  state: Partial<PlayerStateInput> = {},
  summary: Partial<RunSummaryInput> = {},
  slotId: Parameters<typeof createSaveSlotRecord>[0] = 'slot-1'
): SaveSlotRecordV1 {
  const full = playerState(state);
  return createSaveSlotRecord(
    slotId,
    full,
    { finalScore: full.score, levelReached: full.level, deathCause: null, ...summary },
    SAVED_AT
  );
}

function slotView(id: SaveSlotId): SaveSlotViewModel {
  const slot = listSaveSlots().find((entry) => entry.id === id);
  if (!slot) throw new Error(`${id} is missing from the slot list`);
  return slot;
}

/** Installs fresh storage holding the raw (possibly corrupt) slot payloads, bypassing write normalization. */
function storeRaw(slots: Record<string, unknown>): MemoryStorage {
  const storage = new MemoryStorage();
  storage.setItem(SAVE_SLOT_STORAGE_KEY, JSON.stringify({ version: 1, slots }));
  installWindow(storage);
  return storage;
}

describe('SaveSlotStorage', () => {
  beforeEach(() => {
    uninstallWindow();
  });

  const auto = SAVE_SLOT_ENTRY_STORAGE_KEY_PREFIX + AUTOSAVE_SLOT_ID;
  const copy = 'space-explorer.crossing.v1.';
  const load = () => readSaveSlot(AUTOSAVE_SLOT_ID);

  test('retiring a crossing twice at the same clock reading cannot resurrect it', () => {
    storeRaw({});
    const registry = new Map();
    setSystemTime(SAVED_AT);
    try {
      for (let i = 0; i < 3; i++) {
        expect(persistCampaignAutosave(registry, playerState(), 'orbit')).toBe(true);
        expect(load()?.stage).toBe('orbit');
        expect(deleteSaveSlot(AUTOSAVE_SLOT_ID, registry)).toBe(true);
        expect(load()).toBeNull();
      }
    } finally {
      setSystemTime();
    }
  });

  test('an older client deleting sector 2 cannot bring back the previous sector 1 refit', () => {
    const storage = storeRaw({});
    // v42.4.2 writes identical bytes on every deletion.
    const deleted = JSON.stringify({ version: 2, id: AUTOSAVE_SLOT_ID, deleted: true });
    storage.setItem(auto, deleted);
    const run = new Map();
    ownAutosave(run);
    expect(deleteSaveSlot(AUTOSAVE_SLOT_ID, run)).toBe(true);
    expect(persistCampaignAutosave(run, playerState(), 'orbit')).toBe(true);
    expect(persistCampaignAutosave(run, playerState(), 'refit')).toBe(true);
    expect(load()?.stage).toBe('refit');
    expect(persistCampaignAutosave(run, playerState({ level: 2 }))).toBe(true);
    storage.setItem(auto, deleted);
    expect(load()).toBeNull();
    expect(persistCampaignAutosave(run, playerState({ level: 2 }), 'orbit')).toBe(false);
  });

  test('seedless legacy flights resume after combat without changing the rollback or manual record', () => {
    const start = record({ level: 2 }, {}, 'autosave');
    const manual = record({ level: 5 });
    const storage = storeRaw({ autosave: start, 'slot-1': manual });
    const legacy = storage.getItem(SAVE_SLOT_STORAGE_KEY);
    const state = playerState({
      level: 2,
      score: 12400,
      currentHp: 3.25,
      remainingLives: 1,
      helperWing: { grantedSlots: 1, slots: [{ remainingLives: 2, hp: 4 }] },
    });
    const run = new Map();
    ownAutosave(run);
    expect(persistCampaignAutosave(run, state, 'orbit')).toBe(true);
    expect(load()).toMatchObject({
      stage: 'orbit',
      playerState: state,
      runSummary: { finalScore: 12400, levelReached: 2 },
    });
    expect(storage.getItem(auto)).toBeNull();
    expect(storage.getItem(SAVE_SLOT_STORAGE_KEY)).toBe(legacy);
    expect(readSaveSlot('slot-1')).toEqual(manual);
    for (const mode of ['plus', 'daily', 'frontier'] as const) {
      const other = { ...state, voyage: { mode, seed: 1, leg: 1 } };
      expect(persistCampaignAutosave(run, other, 'refit')).toBe(true);
      finishRun(other, 100, false, run);
      expect(load()?.stage).toBe('orbit');
    }
    // A previous client saves a different run, even using the same wall clock.
    writeSaveSlot(record({ level: 4 }, {}, 'autosave'));
    expect(load()).toEqual(record({ level: 4 }, {}, 'autosave'));
    expect(persistCampaignAutosave(run, state, 'refit')).toBe(false);
    finishRun(state, state.score, false, run);
    expect(load()?.playerState.level).toBe(4);
    expect(deleteSaveSlot('autosave')).toBe(true);
    expect(load()).toBeNull();
    expect(readSaveSlot('slot-1')).toEqual(manual);
  });

  test('claims, mastery, purchases and launch bonuses settle only once across repeated Continue', () => {
    storeRaw({});
    const run = new Map();
    const state = playerState({ level: 3, score: 8000, runSeed: 41 });
    setPlayerState(run, state);
    expect(collectContact(run, state, 0)).toBe(350);
    expect(collectContact(run, state, 1)).toBe(350);
    expect(collectContact(run, state, 2)).toBe(750);
    const find = claim(state, site.relay)!;
    expect(find.points).toBe(150);
    find.fieldwork.kit = { sector: 4, item: 'Barrier' };
    expect(persistCampaignAutosave(run, { ...state, score: find.score, fieldwork: find.fieldwork }, 'orbit')).toBe(
      true
    );
    for (let i = 0; i < 2; i++) {
      const restored = load()!.playerState;
      setPlayerState(run, restored);
      expect(collectContact(run, restored, 2)).toBe(0);
      expect(claim(restored, site.relay)).toBeUndefined();
      expect(finishCrossing(run, restored)).toBe('PlanetIntermission');
      expect(mastery('vanguard').count).toBe(1);
      expect(restored.score).toBe(9600);
    }
    const purchased = getPlayerState(run);
    purchased.creditsSpent = 800;
    purchased.upgrades.damage = 1;
    purchased.systems.support = 'surgeCore';
    expect(persistCampaignAutosave(run, purchased, 'refit', true)).toBe(true);
    for (let i = 0; i < 2; i++) {
      const refit = load()!;
      expect(refit).toMatchObject({ stage: 'refit', drive: true, playerState: purchased });
      setPlayerState(run, refit.playerState);
      expect(advanceToNextLevel(run, refit.drive)).toMatchObject({
        level: 4,
        score: 9600,
        creditsSpent: 800,
        currentHp: 4,
        currentShields: 2,
        hotLaunch: true,
      });
    }
    expect(persistCampaignAutosave(run, getPlayerState(run))).toBe(true);
    expect(load()?.stage).toBeUndefined();
    expect(load()?.playerState.level).toBe(4);
    finishRun(getPlayerState(run), 9600, false, run);
    expect(load()).toBeNull();
  });

  test('only live campaign stages for the correct leg can supersede an intact copy', () => {
    const storage = storeRaw({});
    const run = new Map();
    const state = playerState({ level: getTotalLevels() });
    expect(persistCampaignAutosave(run, state, 'escape')).toBe(true);
    const escape = load();
    expect(persistCampaignAutosave(run, { ...state, score: 600 }, 'orbit')).toBe(true);
    const raw = JSON.parse(storage.getItem(copy + 1)!);
    expect(load()?.stage).toBe('orbit');
    for (const changes of [
      { stage: 'refit' },
      { stage: 'unknown' },
      { drive: true },
      { record: { ...raw.record, playerState: { ...state, remainingLives: 0 } } },
      { record: { ...raw.record, playerState: { ...state, voyage: { mode: 'daily', seed: 3, leg: 1 } } } },
    ]) {
      const value = { ...raw, ...changes };
      delete value.check;
      storage.setItem(copy + 1, JSON.stringify({ ...value, check: seedHash(JSON.stringify(value)) }));
      expect(load()).toEqual(escape);
    }
    storage.setItem(copy + 1, JSON.stringify({ ...raw, stage: 'escape' }));
    expect(load()).toEqual(escape);
    storage.setItem(copy + 1, '{');
    expect(load()).toEqual(escape);
    expect(deleteSaveSlot('autosave')).toBe(true);
    expect(load()).toBeNull();
    expect(persistCampaignAutosave(run, state, 'escape')).toBe(false);
    expect(load()).toBeNull();
  });

  test('rejected, silent and truncated replacements preserve the previous crossing and warn', () => {
    const storage = storeRaw({});
    const run = new Map();
    const state = playerState({ level: 2 });
    expect(persistCampaignAutosave(run, state)).toBe(true);
    expect(persistCampaignAutosave(run, state, 'orbit')).toBe(true);
    expect(persistCampaignAutosave(run, state, 'refit')).toBe(true);
    const refit = load();
    const write = storage.setItem.bind(storage);
    for (const failure of ['quota', 'ignore', 'truncate', 'empty']) {
      for (const departure of [false, true]) {
        storage.setItem = (key, value) => {
          storage.setItem = write;
          if (failure === 'quota') throw new Error('full');
          if (failure !== 'ignore') write(key, failure === 'empty' ? '' : value.slice(0, -1));
        };
        expect(
          departure
            ? persistCampaignAutosave(run, playerState({ level: 3 }))
            : persistCampaignAutosave(run, state, 'refit', true)
        ).toBe(false);
        expect(consumeAutosaveWarning(run)).toBe(AUTOSAVE_FAILED_MESSAGE);
        expect(load()).toEqual(refit);
      }
    }
    const read = storage.getItem.bind(storage);
    storage.getItem = (key) => {
      if (key === copy + 0) throw new Error('blocked');
      return read(key);
    };
    expect(load()).toEqual(refit);
    expect(persistCampaignAutosave(run, state, 'refit')).toBe(false);
    storage.getItem = read;
    expect(persistCampaignAutosave(run, state, 'refit', false)).toBe(true);
    expect(load()?.drive).toBe(false);
    expect(consumeAutosaveWarning(run)).toBeNull();
  });

  test('a malformed timestamp cannot throw in the combat exit', () => {
    storeRaw({ autosave: { ...record({}, {}, 'autosave'), savedAt: new Date(8.64e15).toISOString() } });
    const run = new Map();
    expect(persistCampaignAutosave(run, playerState(), 'orbit')).toBe(false);
    expect(consumeAutosaveWarning(run)).toBe(AUTOSAVE_FAILED_MESSAGE);
  });

  test('returns empty slots and unavailable status when localStorage is missing', () => {
    expect(isSaveStorageAvailable()).toBe(false);
    expect(readSaveSlot('slot-1')).toBeNull();
    expect(listSaveSlots().map((slot) => slot.occupied)).toEqual([false, false, false, false]);
  });

  test('a full store still offers the existing flight even when a replacement fails', () => {
    const storage = storeRaw({ 'slot-1': record({ level: 4 }) });
    storage.setItem = () => {
      throw new Error('quota exceeded');
    };
    expect(isSaveStorageAvailable()).toBe(true);
    expect(writeSaveSlot(record({ level: 8 }))).toBeNull();
    expect(latestFlight(listSaveSlots())?.level).toBe(4);
    expect(readSaveSlot('slot-1')?.playerState.level).toBe(4);
  });

  test('Continue follows the newest flight even when a manual checkpoint is newer than autosave', () => {
    storeRaw({
      autosave: record({ level: 4 }, {}, 'autosave'),
      'slot-2': { ...record({ level: 5, hull: 'tempest' }, {}, 'slot-2'), savedAt: '2026-04-28T11:00:00Z' },
    });
    expect(latestFlight(listSaveSlots())).toMatchObject({ id: 'slot-2', hull: 'TEMPEST', level: 5 });
    deleteSaveSlot('slot-2');
    expect(latestFlight(listSaveSlots())?.id).toBe('autosave');
  });

  test('writes, reads, lists, and deletes save slots using localStorage', () => {
    installWindow(new MemoryStorage());
    const saved = record({
      level: 3,
      score: 12400,
      creditsSpent: 0,
      runSeed: 0,
      easiestDifficulty: null,
      currentHp: 5.25,
      currentShields: 1,
      remainingLives: 2,
      upgrades: { hp: 1, damage: 2, fireRate: 1, shield: 2, turrets: 1 },
      systems: { support: null, late: null },
      helperWing: { grantedSlots: 1, slots: [{ remainingLives: 2, hp: 5 }] },
    });

    expect(writeSaveSlot(saved)?.id).toBe('slot-1');
    expect(readSaveSlot('slot-1')?.playerState.currentShields).toBe(1);

    const slot = slotView('slot-1');
    expect(slot).toMatchObject({
      occupied: true,
      id: 'slot-1',
      level: 3,
      systemsLabel: '',
      savedAt: SAVED_AT.toISOString(),
    });
    expect(slotView('slot-2').occupied).toBe(false);

    expect(deleteSaveSlot('slot-1')).toBe(true);
    expect(readSaveSlot('slot-1')).toBeNull();
  });

  test('restores picked ship systems and names them on the slot', () => {
    installWindow(new MemoryStorage());
    const systems = { support: 'surgeCore', late: 'overdrive' } as const;

    expect(writeSaveSlot(record({ level: 9, systems }, {}, 'slot-2'))).not.toBeNull();

    expect(readSaveSlot('slot-2')?.playerState.systems).toEqual(systems);
    expect(slotView('slot-2')).toMatchObject({ systemsLabel: 'SYSTEMS: SURGE CORE · INTERCEPTOR' });
  });

  test('keeps the autosave apart from the manual slots until the run ends', () => {
    installWindow(new MemoryStorage());
    expect(writeSaveSlot(record({ level: 3, score: 900 }, {}, 'slot-1'))).not.toBeNull();

    expect(writeSaveSlot(record({ level: 6, score: 4200 }, {}, AUTOSAVE_SLOT_ID))).not.toBeNull();
    expect(readSaveSlot(AUTOSAVE_SLOT_ID)?.playerState.score).toBe(4200);
    expect(readSaveSlot('slot-1')?.playerState.score).toBe(900);
    expect(slotView(AUTOSAVE_SLOT_ID)).toMatchObject({ levelName: getLevelConfig(6).name });

    expect(deleteSaveSlot(AUTOSAVE_SLOT_ID)).toBe(true);
    expect(readSaveSlot(AUTOSAVE_SLOT_ID)).toBeNull();
    expect(slotView(AUTOSAVE_SLOT_ID).occupied).toBe(false);
    expect(readSaveSlot('slot-1')?.playerState.score).toBe(900);
  });

  test('round-trips a valid v1 save record unchanged', () => {
    installWindow(new MemoryStorage());
    const saved = record(
      {
        level: 3,
        score: 12400,
        creditsSpent: 0,
        runSeed: 0,
        easiestDifficulty: null,
        currentHp: 5.25,
        currentShields: 1,
        remainingLives: 2,
        upgrades: { hp: 1, damage: 2, fireRate: 1, shield: 2, turrets: 1 },
        systems: { support: null, late: null },
        helperWing: { grantedSlots: 1, slots: [{ remainingLives: 2, hp: 5 }] },
      },
      { deathCause: 'beam' }
    );

    expect(writeSaveSlot(saved)).toEqual(saved);
    expect(readSaveSlot('slot-1')).toEqual(saved);
    expect(readSaveSlot('slot-1')?.playerState.currentHp).toBe(5.25);
  });

  test('gracefully falls back to empty state for corrupt JSON payloads', () => {
    const storage = new MemoryStorage();
    storage.setItem(SAVE_SLOT_STORAGE_KEY, '{not valid json');
    installWindow(storage);

    expect(readSaveSlot('slot-1')).toBeNull();
    expect(listSaveSlots().every((slot) => !slot.occupied)).toBe(true);
  });

  test('keeps valid slots visible when another stored slot is invalid', () => {
    storeRaw({
      'slot-1': { version: 1, id: 'slot-1', playerState: { level: 3 } },
      'slot-2': record({ level: 2, score: 500 }, {}, 'slot-2'),
    });

    expect(listSaveSlots().map((slot) => slot.occupied)).toEqual([false, false, true, false]);
    expect(readSaveSlot('slot-2')?.playerState.score).toBe(500);
  });

  test('normalizes invalid level values instead of throwing during writes', () => {
    installWindow(new MemoryStorage());

    expect(writeSaveSlot(record({ level: Number.NaN }, { levelReached: 1 }))?.playerState.level).toBe(1);
    expect(slotView('slot-1')).toMatchObject({ level: 1 });
  });

  test('clamps corrupt saved levels to the configured campaign range before loading', () => {
    const totalLevels = getTotalLevels();
    const corrupt = record();
    const level = totalLevels + 99;
    storeRaw({
      'slot-1': {
        ...corrupt,
        playerState: { ...corrupt.playerState, level },
        runSummary: { ...corrupt.runSummary, levelReached: level },
        label: { ...corrupt.label, level, levelName: '' },
      },
    });

    const loadedRecord = readSaveSlot('slot-1');
    expect(loadedRecord?.playerState.level).toBe(totalLevels);
    expect(loadedRecord?.runSummary.levelReached).toBe(totalLevels);
    expect(loadedRecord?.label.level).toBe(totalLevels);
    expect(loadedRecord?.label.levelName).toBe(getLevelConfig(totalLevels).name);
    expect(slotView('slot-1')).toMatchObject({ levelName: getLevelConfig(totalLevels).name });
    expect(slotView('slot-1')).toMatchObject({ level: totalLevels });
  });

  test('replaces stale saved label metadata with canonical player state values', () => {
    const saved = record({ level: 2 });
    storeRaw({
      'slot-1': {
        ...saved,
        label: { ...saved.label, level: 3, levelName: 'Wrong Sector', score: 999_999, remainingLives: 99 },
      },
    });

    expect(readSaveSlot('slot-1')?.label.level).toBe(2);
    expect(readSaveSlot('slot-1')?.label.levelName).toBe(getLevelConfig(2).name);
    expect(readSaveSlot('slot-1')?.label.score).toBe(100);
    expect(readSaveSlot('slot-1')?.label.remainingLives).toBe(3);
    expect(slotView('slot-1')).toMatchObject({ levelName: getLevelConfig(2).name });
    expect(slotView('slot-1')).toMatchObject({ score: 100, remainingLives: 3 });
  });

  test('renders legacy save labels that are missing level names', () => {
    storeRaw({ 'slot-1': { ...record({ level: 2 }), label: { level: 2, score: 100, remainingLives: 3 } } });

    expect(slotView('slot-1')).toMatchObject({ levelName: getLevelConfig(2).name });
  });

  test('normalizes corrupt saved levels below the first mission to level one', () => {
    installWindow(new MemoryStorage());

    expect(writeSaveSlot(record({ level: -5 }))?.playerState.level).toBe(1);
    expect(readSaveSlot('slot-1')?.runSummary.levelReached).toBe(1);
    expect(slotView('slot-1')).toMatchObject({ level: 1 });
  });

  test('caps corrupt helper-wing granted slots during slot normalization', () => {
    const saved = record();
    storeRaw({
      'slot-1': {
        ...saved,
        playerState: {
          ...saved.playerState,
          helperWing: {
            grantedSlots: 1_000_000,
            slots: Array.from({ length: 10 }, () => ({ remainingLives: 1, hp: 1 })),
          },
        },
      },
    });

    const helperWing = readSaveSlot('slot-1')?.playerState.helperWing;
    expect(helperWing?.grantedSlots).toBe(4);
    expect(helperWing?.slots).toHaveLength(4);
  });

  test('normalizes legacy records without shields or a terminal cause', () => {
    storeRaw({
      'slot-1': {
        version: 1,
        id: 'slot-1',
        savedAt: '2026-04-27T10:30:00.000Z',
        playerState: {
          level: 4,
          score: 900,
          creditsSpent: 0,
          runSeed: 0,
          easiestDifficulty: null,
          currentHp: 5,
          remainingLives: 2,
          upgrades: { hp: 0, damage: 0, fireRate: 0, shield: 3 },
          systems: { support: null, late: null },
          helperWing: { grantedSlots: 0, slots: [] },
        },
        runSummary: { finalScore: 900, levelReached: 4 },
        label: { level: 4, levelName: 'Legacy', score: 900, remainingLives: 2 },
      },
    });

    expect(readSaveSlot('slot-1')?.playerState.currentShields).toBe(3);
    expect(readSaveSlot('slot-1')?.playerState.upgrades.turrets).toBe(0);
    expect(readSaveSlot('slot-1')?.runSummary.deathCause).toBeNull();
  });

  test('normalizes corrupt saved turret tiers during slot reads', () => {
    const saved = record({ level: 5 });
    storeRaw({
      'slot-1': {
        ...saved,
        playerState: { ...saved.playerState, upgrades: { hp: 0, damage: 0, fireRate: 0, shield: 0, turrets: 1.9 } },
      },
    });

    expect(readSaveSlot('slot-1')?.playerState.upgrades.turrets).toBe(1);
  });

  test('bounds extreme saved upgrades, resources, score, and helper slots', () => {
    const saved = record({ level: 5 });
    const max = Number.MAX_VALUE;
    storeRaw({
      'slot-1': {
        ...saved,
        runSummary: { finalScore: max, levelReached: 5, deathCause: null },
        playerState: {
          ...saved.playerState,
          score: max,
          creditsSpent: 0,
          runSeed: 0,
          easiestDifficulty: null,
          currentHp: max,
          currentShields: max,
          remainingLives: max,
          upgrades: { hp: max, damage: max, fireRate: max, shield: max, turrets: max },
          systems: { support: null, late: null },
          helperWing: { grantedSlots: 1, slots: [{ remainingLives: max, hp: max }] },
        },
      },
    });

    expect(readSaveSlot('slot-1')?.playerState).toEqual({
      level: 5,
      score: Number.MAX_SAFE_INTEGER,
      creditsSpent: 0,
      runSeed: 0,
      easiestDifficulty: null,
      currentHp: 10,
      currentShields: 8,
      remainingLives: 3,
      upgrades: { hp: 5, damage: 4, fireRate: 4, shield: 3, turrets: 2 },
      systems: { support: null, late: null },
      helperWing: { grantedSlots: 1, slots: [{ remainingLives: 3, hp: 10 }] },
    });
    expect(readSaveSlot('slot-1')?.runSummary.finalScore).toBe(Number.MAX_SAFE_INTEGER);
  });

  test('normalizes non-finite helper resources without NaN or Infinity', () => {
    const saved = record({ level: 2 });
    storeRaw({
      'slot-1': {
        ...saved,
        playerState: {
          ...saved.playerState,
          helperWing: {
            grantedSlots: 2,
            slots: [
              { remainingLives: Number.POSITIVE_INFINITY, hp: Number.NaN },
              { remainingLives: Number.NaN, hp: Number.NEGATIVE_INFINITY },
            ],
          },
        },
      },
    });

    expect(readSaveSlot('slot-1')?.playerState.helperWing).toEqual({
      grantedSlots: 2,
      slots: [
        { remainingLives: 0, hp: 0 },
        { remainingLives: 0, hp: 0 },
      ],
    });
  });

  test('returns graceful failures when writes are not allowed', () => {
    installWindow(new ThrowingStorage());

    expect(writeSaveSlot(record({ score: 0 }))).toBeNull();
    expect(deleteSaveSlot('slot-1')).toBe(true);
  });

  test('records a one-shot warning when campaign autosave is rejected and clears it on success or reset', () => {
    const store = new Map<string, unknown>();
    const registry: PlayerStateRegistry = {
      get: (key) => store.get(key),
      set: (key, value) => store.set(key, value),
    };
    const nextState = record({ level: 2, score: 1400 }).playerState;

    installWindow(new ThrowingStorage());
    expect(persistCampaignAutosave(registry, nextState)).toBe(false);
    expect(consumeAutosaveWarning(registry)).toBe(AUTOSAVE_FAILED_MESSAGE);
    expect(consumeAutosaveWarning(registry)).toBeNull();

    // A pending warning is cleared if a new run starts before the next sector loads.
    expect(persistCampaignAutosave(registry, nextState)).toBe(false);
    resetPlayerState(registry, 7);
    expect(consumeAutosaveWarning(registry)).toBeNull();

    // A healthy write persists the autosave slot and emits no warning.
    installWindow(new MemoryStorage());
    expect(persistCampaignAutosave(registry, nextState)).toBe(true);
    expect(readSaveSlot(AUTOSAVE_SLOT_ID)?.playerState.level).toBe(2);
    expect(consumeAutosaveWarning(registry)).toBeNull();
  });
});
