import { surveysFound } from './expedition';
import type { ShipHullId } from './shipHulls';
import { createStoredPreference, storedRecord } from './storedPreference';

export const liveries = [
  { name: 'Factory', sectors: 0, tint: 0xffffff },
  { name: 'Glacier', sectors: 3, tint: 0x79eeff },
  { name: 'Solstice', sectors: 7, tint: 0xffac69 },
] as const;
const progress = new Map<ShipHullId, ReturnType<typeof preference>>();
function preference(id: ShipHullId) {
  return createStoredPreference('space-explorer.mastery.v1.' + id, (raw) => {
    const { sectors, paint } = storedRecord(raw);
    return {
      sectors: typeof sectors === 'number' && Number.isInteger(sectors) && sectors > 0 ? sectors & 0x3fff : 0,
      paint: typeof paint === 'number' && liveries[paint] ? paint : 0,
    };
  });
}
function record(id: ShipHullId) {
  const current = progress.get(id) ?? preference(id);
  progress.set(id, current);
  return current;
}

// A sector counts once per hull, including when a checkpoint is replayed.
export function mastery(id: ShipHullId) {
  const store = record(id);
  const local = store.get();
  const saved = store.reload();
  const sectors = saved.sectors | local.sectors;
  const count = surveysFound(sectors);
  if (sectors !== saved.sectors) store.set({ ...local, sectors });
  const paint = store.get().paint;
  return { count, paint: count >= liveries[paint].sectors ? paint : 0 };
}
export function earnSector(id: ShipHullId, level: number) {
  mastery(id);
  const store = record(id),
    data = store.get();
  store.set({ ...data, sectors: data.sectors | (1 << (level - 1)) });
}
export function paintHull(id: ShipHullId, paint: number) {
  if (!liveries[paint] || mastery(id).count < liveries[paint].sectors) return;
  const store = record(id);
  store.set({ ...store.get(), paint });
}
export function hullTint(id: ShipHullId, gilded = false) {
  const { paint } = mastery(id);
  return gilded && !paint ? 0xffda91 : liveries[paint].tint;
}
