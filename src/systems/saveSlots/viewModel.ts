import { getShipHull } from '@/config/shipHulls';
import { describeShipSystems } from '@/config/shipSystems';
import type { SaveSlotId, SaveSlotLabel, SaveSlotRecordV1 } from '../SaveSlotStorage';

export interface SavedFlight extends SaveSlotLabel {
  id: SaveSlotId;
  occupied: true;
  hull: string;
  plus: boolean;
  stage?: SaveSlotRecordV1['stage'];
  systemsLabel: string;
  savedAt: string;
  when: string;
  date: string;
}

export type SaveSlotViewModel = SavedFlight | { id: SaveSlotId; occupied: false; savedAt: null };

export function getSaveSlotName(id: SaveSlotId): string {
  return id === 'autosave' ? 'AUTOSAVE' : `SLOT ${id.slice(-1)}`;
}

function timestamp(savedAt: string, today: Date) {
  const saved = new Date(savedAt);
  if (!Number.isFinite(saved.getTime()) || saved.getTime() === 0) return { when: 'Unknown', date: 'Unknown date' };
  const time = saved.toTimeString().slice(0, 5);
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  const day = saved.toDateString();
  const short = saved.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  const when = day === today.toDateString() ? time : day === yesterday.toDateString() ? 'Yesterday' : short;
  return { when, date: `${short} ${saved.getFullYear()} · ${time}` };
}

export function formatSaveSlotViewModel(
  id: SaveSlotId,
  record: SaveSlotRecordV1 | null,
  today: Date
): SaveSlotViewModel {
  if (!record) return { id, occupied: false, savedAt: null };
  return {
    id,
    occupied: true,
    ...record.label,
    stage: record.stage,
    levelName:
      record.label.levelName + (record.stage ? ` · ${record.stage[0].toUpperCase()}${record.stage.slice(1)}` : ''),
    hull: getShipHull(record.playerState.hull).shortName,
    plus: record.playerState.voyage?.mode === 'plus',
    systemsLabel: describeShipSystems(record.playerState.systems),
    savedAt: record.savedAt,
    ...timestamp(record.savedAt, today),
  };
}

/** Autosave comes first in storage order and wins ties, including undated legacy saves. */
export function latestFlight(slots: SaveSlotViewModel[]): SavedFlight | undefined {
  let latest: SavedFlight | undefined;
  for (const slot of slots) {
    if (slot.occupied && (!latest || (Date.parse(slot.savedAt) || 0) > (Date.parse(latest.savedAt) || 0)))
      latest = slot;
  }
  return latest;
}
