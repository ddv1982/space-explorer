import { describeShipSystems } from '../../config/shipSystems';
import type { SaveSlotId, SaveSlotLabel, SaveSlotRecordV1 } from '../SaveSlotStorage';

export interface SaveSlotViewModel {
  id: SaveSlotId;
  occupied: boolean;
  title: string;
  subtitle: string;
  /** The picked ship systems, e.g. `SYSTEMS: LANCE · MAGNET`; empty when there are none. */
  systemsLabel: string;
  savedAtLabel: string;
}

function formatLivesLabel(remainingLives: number): string {
  return `${remainingLives} ${remainingLives === 1 ? 'LIFE' : 'LIVES'}`;
}

function formatSavedAtLabel(savedAt: string): string {
  const parsed = new Date(savedAt);
  if (Number.isNaN(parsed.getTime())) {
    return 'UNKNOWN DATE';
  }

  const year = parsed.getFullYear();
  const month = `${parsed.getMonth() + 1}`.padStart(2, '0');
  const day = `${parsed.getDate()}`.padStart(2, '0');
  const hour = `${parsed.getHours()}`.padStart(2, '0');
  const minute = `${parsed.getMinutes()}`.padStart(2, '0');

  return `${year}-${month}-${day} ${hour}:${minute}`;
}

/** What the player calls a slot: `SLOT 1` or `AUTOSAVE`. */
export function getSaveSlotName(id: SaveSlotId): string {
  return id === 'autosave' ? 'AUTOSAVE' : `SLOT ${id.slice(-1)}`;
}

export function formatSaveSlotViewModel(
  id: SaveSlotId,
  record: SaveSlotRecordV1 | null,
  resolveLabel: (record: SaveSlotRecordV1) => SaveSlotLabel
): SaveSlotViewModel {
  const name = getSaveSlotName(id);
  if (!record) {
    return {
      id,
      occupied: false,
      title: name,
      subtitle: 'EMPTY',
      systemsLabel: '',
      savedAtLabel: '',
    };
  }

  const label = resolveLabel(record);

  return {
    id,
    occupied: true,
    title: `${name} — ${label.levelName.toUpperCase()}`,
    subtitle: `LVL ${label.level} • SCORE ${label.score} • ${formatLivesLabel(label.remainingLives)}`,
    systemsLabel: describeShipSystems(record.playerState.systems),
    savedAtLabel: formatSavedAtLabel(record.savedAt),
  };
}
