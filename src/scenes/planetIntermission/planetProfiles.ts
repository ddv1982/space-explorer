import { PLANET_INTERMISSION_PROFILES, type PlanetIntermissionProfile } from '../../config/planetProfiles.ts';

/** Shared by the ring sprites and the offline ray projection on the surface. */
export const RING = {
  radius: 768,
  aspect: 432 / 1536,
  span: 1.93,
  tiltScale: 1.55,
  bands: [
    [462, 632],
    [659, 716],
    [725, 765],
  ],
} as const;

export function getPlanetIntermissionProfile(level: number): PlanetIntermissionProfile {
  const normalizedLevel = Math.floor(level);
  const profile = PLANET_INTERMISSION_PROFILES.find((entry) => entry.level === normalizedLevel);

  if (!profile) {
    throw new Error(`Missing planet intermission profile for level ${level}`);
  }

  return profile;
}
