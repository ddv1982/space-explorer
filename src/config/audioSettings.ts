import { getBrowserStorage, type PreferenceStorage } from '../storage/storedPreference';

/** Player volume preferences, 0-1 each, remembered between visits. */
export interface AudioVolumes {
  music: number;
  effects: number;
  voice: number;
  environment: number;
  engines: number;
}

const AUDIO_SETTINGS_STORAGE_KEY = 'space-explorer.audio.v1';
const DEFAULT_VOLUMES: AudioVolumes = { music: 1, effects: 1, voice: 0.85, environment: 1, engines: 1 };

function readVolume(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : fallback;
}

export function loadAudioVolumes(storage: PreferenceStorage | null = getBrowserStorage()): AudioVolumes {
  try {
    const stored: unknown = JSON.parse(storage?.getItem(AUDIO_SETTINGS_STORAGE_KEY) ?? 'null');
    const record = (stored && typeof stored === 'object' ? stored : {}) as Record<string, unknown>;
    const effects = readVolume(record.effects, DEFAULT_VOLUMES.effects);
    return {
      music: readVolume(record.music, DEFAULT_VOLUMES.music),
      voice: readVolume(record.voice, DEFAULT_VOLUMES.voice),
      effects,
      environment: readVolume(record.environment, effects),
      engines: readVolume(record.engines, effects),
    };
  } catch {
    return { ...DEFAULT_VOLUMES };
  }
}

export function saveAudioVolumes(volumes: AudioVolumes, storage: PreferenceStorage | null = getBrowserStorage()): void {
  try {
    storage?.setItem(AUDIO_SETTINGS_STORAGE_KEY, JSON.stringify(volumes));
  } catch {
    // Private browsing or a full quota: the volumes still apply for this visit.
  }
}
