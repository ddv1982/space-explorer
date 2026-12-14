import { prefersReducedMotion } from '../utils/device';
import { createStoredPreference, storedRecord, type PreferenceStorage } from '../storage/storedPreference';

/** Comfort settings for camera motion, remembered between visits. */
export interface MotionSettings {
  screenShake: boolean;
}

/** Screen shake is on unless the player turned it off, or the system asks for reduced motion. */
const preference = createStoredPreference<MotionSettings>('space-explorer.motion.v1', (stored) => {
  const record = storedRecord(stored);
  return { screenShake: typeof record.screenShake === 'boolean' ? record.screenShake : !prefersReducedMotion() };
});

export function getMotionSettings(storage?: PreferenceStorage | null): MotionSettings {
  return preference.get(storage);
}

export function setScreenShake(enabled: boolean, storage?: PreferenceStorage | null): MotionSettings {
  return preference.set({ ...preference.get(storage), screenShake: enabled }, storage);
}

export type BackgroundMotion = 'still' | 'glide';
const background = createStoredPreference<BackgroundMotion | null>('space-explorer.backgroundMotion.v1', (value) =>
  value === 'still' || value === 'glide' ? value : null
);
const reduced = typeof window !== 'undefined' ? window.matchMedia?.('(prefers-reduced-motion: reduce)') : undefined;

/** The system default is live until the pilot explicitly chooses a mode. */
export function getBackgroundMotion(storage?: PreferenceStorage | null): BackgroundMotion {
  return background.get(storage) ?? (reduced?.matches ? 'still' : 'glide');
}
export function setBackgroundMotion(value: BackgroundMotion, storage?: PreferenceStorage | null): void {
  background.set(value, storage);
}
