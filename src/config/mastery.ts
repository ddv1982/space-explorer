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
  { name: 'Legend', sectors: 14, tint: 0xffe6a3 },
  { name: 'Starlight', sectors: 7, tint: 0x8dffc8 },
] as const;

export const commanderRank = 10;
export function rankName(count: number) {
  return count >= 14
    ? 'Legend'
    : count >= commanderRank
      ? 'Commander'
      : count >= 7
        ? 'Ace'
        : count >= 3
          ? 'Pathfinder'
          : 'Mastery';
}

const SECTOR_BITMASK = 0x3fff;
const masteryStores = new Map<ShipHullId, ReturnType<typeof createMasteryStore>>();

function createMasteryStore(hullId: ShipHullId) {
  return createStoredPreference('space-explorer.mastery.v1.' + hullId, (raw) => {
    const { sectors, paint, variant } = storedRecord(raw);
    return {
      sectors: typeof sectors === 'number' && Number.isInteger(sectors) && sectors > 0 ? sectors & SECTOR_BITMASK : 0,
      variant: variant === true,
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

function readMastery(id: ShipHullId) {
  const store = getMasteryStore(id);
  let changed = false;
  const current = store.reload((local, saved, unsaved) => {
    const sectors = local.sectors | saved.sectors;
    changed = sectors !== saved.sectors || unsaved;
    return { ...(unsaved ? local : saved), sectors };
  });
  if (changed) store.set(current);
  return current;
}

// Older campaign saves already recorded landable worlds per hull.
export function exploredSectors() {
  let mask = 1;
  for (const id of SHIP_HULL_IDS) mask |= readMastery(id).sectors;
  return mask;
}

export function paintAvailable(index: number, count: number, progress?: Atlas) {
  if (index === 6) return count >= liveries[index].sectors && (progress ?? readAtlas()).letters.every(Boolean);
  if (index === 4) return (progress ?? readAtlas()).completed >= journalGoals.dawn;
  return index === 3 ? (progress ?? readAtlas()).aurora : count >= liveries[index].sectors;
}

// A sector counts once per hull, including when a checkpoint is replayed.
export function mastery(hullId: ShipHullId) {
  const { sectors, paint: paintIndex, variant } = readMastery(hullId);
  const count = surveysFound(sectors);
  return {
    count,
    ...(count >= commanderRank && variant ? { variant: true } : {}),
    paint: paintAvailable(paintIndex, count) ? paintIndex : 0,
  };
}

export function earnSector(hullId: ShipHullId, level: number): void {
  const current = readMastery(hullId);
  getMasteryStore(hullId).set({ ...current, sectors: current.sectors | (1 << (level - 1)) });
}

export function paintHull(hullId: ShipHullId, paintIndex: number, variant?: boolean): void {
  const livery = liveries[paintIndex];
  const { count } = mastery(hullId);
  if (!livery || !paintAvailable(paintIndex, count)) return;
  const store = getMasteryStore(hullId);
  store.set({ ...store.get(), paint: paintIndex, variant: count >= commanderRank && (variant ?? store.get().variant) });
}

export function hullTint(hullId: ShipHullId, gilded = false): number {
  const { paint } = mastery(hullId);
  return gilded && paint === 0 ? 0xffda91 : liveries[paint].tint;
}
