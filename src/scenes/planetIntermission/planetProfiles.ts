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

export interface PlanetIntermissionProfile {
  level: number;
  approachCode: string;
  classification: string;
  signalLabel: string;
  orbitTilt: number;
  light: number;
  rings?: boolean;
}

export const PLANET_INTERMISSION_PROFILES: readonly PlanetIntermissionProfile[] = Object.freeze([
  {
    level: 1,
    light: 0x459cff,
    rings: true,
    approachCode: 'AURORA RELAY',
    classification: 'LUMINOUS GATEWORLD',
    signalLabel: 'CURRENT STABLE',
    orbitTilt: -12,
  },
  {
    level: 2,
    light: 0x5bcaff,
    approachCode: 'PRISM SHOAL',
    classification: 'GLASS-TIDE OCEAN',
    signalLabel: 'PORTALS ECHOING',
    orbitTilt: 8,
  },
  {
    level: 3,
    light: 0xff7840,
    approachCode: 'EMBER FRONT',
    classification: 'VOLCANIC STORMWORLD',
    signalLabel: 'PYRE SIGNATURE',
    orbitTilt: -18,
  },
  {
    level: 4,
    light: 0xffd388,
    rings: true,
    approachCode: 'CHRONO HUB',
    classification: 'MECHANIZED ORBIT',
    signalLabel: 'GEARS SYNCHRONIZED',
    orbitTilt: 4,
  },
  {
    level: 5,
    light: 0x6cf0d9,
    approachCode: 'CORAL BREACH',
    classification: 'SHATTERED REEF WORLD',
    signalLabel: 'BROOD MULTIPLYING',
    orbitTilt: 15,
  },
  {
    level: 6,
    light: 0xffcf9a,
    approachCode: 'FALLEN BASTION',
    classification: 'WRECK-FORTRESS',
    signalLabel: 'GAUNTLET CLEARED',
    orbitTilt: -7,
  },
  {
    level: 7,
    light: 0xaaaaff,
    rings: true,
    approachCode: 'GHOSTLIGHT VAULT',
    classification: 'CATHEDRAL MOON',
    signalLabel: 'CHOIR RESONANT',
    orbitTilt: 11,
  },
  {
    level: 8,
    light: 0x9494bd,
    approachCode: 'ECLIPSE KEEP',
    classification: 'UMBRAL CITADEL',
    signalLabel: 'CONVOY IN SHADOW',
    orbitTilt: -3,
  },
  {
    level: 9,
    light: 0xffb441,
    rings: true,
    approachCode: 'HIVE FOUNDRY',
    classification: 'INDUSTRIAL BROODWORLD',
    signalLabel: 'HIVE STILL ACTIVE',
    orbitTilt: 17,
  },
  {
    level: 10,
    light: 0x887aff,
    approachCode: 'EVENTIDE CORE',
    classification: 'SINGULARITY ENGINE',
    signalLabel: 'CORE POWERING DOWN',
    orbitTilt: -9,
  },
  {
    level: 11,
    light: 0xffae56,
    rings: true,
    approachCode: 'CROWN RUINS',
    classification: 'FRACTURED CAPITAL',
    signalLabel: 'FAULTS STABLE',
    orbitTilt: -16,
  },
  {
    level: 12,
    light: 0x7deaff,
    approachCode: 'DOUBLE SUN',
    classification: 'CRYSTALLINE OCEAN',
    signalLabel: 'ECHOES FADING',
    orbitTilt: 7,
  },
  {
    level: 13,
    light: 0x50ffdf,
    rings: true,
    approachCode: 'MIGRATION',
    classification: 'PELAGIC GIANT',
    signalLabel: 'SONG RESUMING',
    orbitTilt: 14,
  },
  {
    level: 14,
    light: 0xffd485,
    approachCode: 'FIRST LIGHT',
    classification: 'STELLAR CRADLE',
    signalLabel: 'FIRST SUNRISE',
    orbitTilt: -4,
  },
]);

export function getPlanetIntermissionProfile(level: number): PlanetIntermissionProfile {
  const normalizedLevel = Math.floor(level);
  const profile = PLANET_INTERMISSION_PROFILES.find((entry) => entry.level === normalizedLevel);

  if (!profile) {
    throw new Error(`Missing planet intermission profile for level ${level}`);
  }

  return profile;
}
