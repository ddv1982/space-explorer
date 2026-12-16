import { journalGoals } from './discoveries';
import { readAtlas, type Atlas } from './atlas';
import { surveysFound } from './expedition';
import { SHIP_HULL_IDS, type ShipHullId } from './shipHulls';
import { createStoredPreference, storedRecord } from '../storage/storedPreference';

export const liveries = [
  { name: 'Factory', sectors: 0, tint: 0xffffff },
  { name: 'Glacier', sectors: 3, tint: 0x79eeff },
  { name: 'Solstice', sectors: 7, tint: 0xffac69 },
  { name: 'Aurora', sectors: 0, tint: 0xd9a0ff },
  { name: 'Dawn', sectors: 0, tint: 0xff89ad },
] as const;

const SECTOR_BITMASK = 0x3fff;
const masteryStores = new Map<ShipHullId, ReturnType<typeof createMasteryStore>>();

function createMasteryStore(hullId: ShipHullId) {
  return createStoredPreference('space-explorer.mastery.v1.' + hullId, (raw) => {
    const { sectors, paint } = storedRecord(raw);
    return {
      sectors: typeof sectors === 'number' && Number.isInteger(sectors) && sectors > 0 ? sectors & SECTOR_BITMASK : 0,
      paint: typeof paint === 'number' && liveries[paint] ? paint : 0,
    };
  });
}

function getMasteryStore(hullId: ShipHullId) {
  let store = masteryStores.get(hullId);
  if (!store) {
    store = createMasteryStore(hullId);
    masteryStores.set(hullId, store);
  }
  return store;
}

// Older campaign saves already recorded landable worlds per hull.
export function exploredSectors() {
  let mask = 1;
  for (const id of SHIP_HULL_IDS) {
    const store = getMasteryStore(id);
    const local = store.get();
    const saved = store.reload();
    mask |= local.sectors | saved.sectors;
  }
  return mask;
}

export function paintAvailable(index: number, count: number, progress?: Atlas) {
  if (index === 4) return (progress ?? readAtlas()).completed >= journalGoals.dawn;
  return index === 3 ? (progress ?? readAtlas()).aurora : count >= liveries[index].sectors;
}

// A sector counts once per hull, including when a checkpoint is replayed.
export function mastery(hullId: ShipHullId) {
  const store = getMasteryStore(hullId);
  const local = store.get();
  const saved = store.reload();
  const mergedSectors = saved.sectors | local.sectors;
  const count = surveysFound(mergedSectors);
  if (mergedSectors !== saved.sectors) {
    store.set({ ...local, sectors: mergedSectors });
  }
  const paintIndex = store.get().paint;
  return { count, paint: paintAvailable(paintIndex, count) ? paintIndex : 0 };
}

export function earnSector(hullId: ShipHullId, level: number): void {
  mastery(hullId);
  const store = getMasteryStore(hullId);
  const current = store.get();
  store.set({ ...current, sectors: current.sectors | (1 << (level - 1)) });
}

export function paintHull(hullId: ShipHullId, paintIndex: number): void {
  const livery = liveries[paintIndex];
  if (!livery || !paintAvailable(paintIndex, mastery(hullId).count)) return;
  const store = getMasteryStore(hullId);
  store.set({ ...store.get(), paint: paintIndex });
}

export function hullTint(hullId: ShipHullId, gilded = false): number {
  const { paint } = mastery(hullId);
  return gilded && paint === 0 ? 0xffda91 : liveries[paint].tint;
}
