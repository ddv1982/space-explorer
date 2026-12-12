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
  levelName: string;
  approachCode: string;
  classification: string;
  signalLabel: string;
  orbitTilt: number;
  light: number;
  rings?: boolean;
  satelliteCount: number;
}

export const PLANET_INTERMISSION_PROFILES: readonly PlanetIntermissionProfile[] = Object.freeze([
  {
    level: 1,
    light: 0x459cff,
    rings: true,
    levelName: 'Aurora Threshold',
    approachCode: 'AURORA RELAY',
    classification: 'LUMINOUS GATEWORLD',
    signalLabel: 'CURRENT STABLE',
    orbitTilt: -12,
    satelliteCount: 1,
  },
  {
    level: 2,
    light: 0x5bcaff,
    levelName: 'Tideglass Shallows',
    approachCode: 'PRISM SHOAL',
    classification: 'GLASS-TIDE OCEAN',
    signalLabel: 'PORTALS ECHOING',
    orbitTilt: 8,
    satelliteCount: 2,
  },
  {
    level: 3,
    light: 0xff7840,
    levelName: 'Ember Monsoon',
    approachCode: 'EMBER FRONT',
    classification: 'VOLCANIC STORMWORLD',
    signalLabel: 'PYRE SIGNATURE',
    orbitTilt: -18,
    satelliteCount: 1,
  },
  {
    level: 4,
    light: 0xffd388,
    rings: true,
    levelName: 'Clockwork Causeway',
    approachCode: 'CHRONO HUB',
    classification: 'MECHANIZED ORBIT',
    signalLabel: 'GEARS SYNCHRONIZED',
    orbitTilt: 4,
    satelliteCount: 3,
  },
  {
    level: 5,
    light: 0x6cf0d9,
    levelName: 'Shatter Reef',
    approachCode: 'CORAL BREACH',
    classification: 'SHATTERED REEF WORLD',
    signalLabel: 'BROOD MULTIPLYING',
    orbitTilt: 15,
    satelliteCount: 2,
  },
  {
    level: 6,
    light: 0xffcf9a,
    levelName: 'Debris Gauntlet',
    approachCode: 'FALLEN BASTION',
    classification: 'WRECK-FORTRESS',
    signalLabel: 'GAUNTLET CLEARED',
    orbitTilt: -7,
    satelliteCount: 3,
  },
  {
    level: 7,
    light: 0xaaaaff,
    rings: true,
    levelName: 'Hollow Choir',
    approachCode: 'GHOSTLIGHT VAULT',
    classification: 'CATHEDRAL MOON',
    signalLabel: 'CHOIR RESONANT',
    orbitTilt: 11,
    satelliteCount: 1,
  },
  {
    level: 8,
    light: 0x9494bd,
    levelName: 'Eclipse Narrows',
    approachCode: 'ECLIPSE KEEP',
    classification: 'UMBRAL CITADEL',
    signalLabel: 'CONVOY IN SHADOW',
    orbitTilt: -3,
    satelliteCount: 2,
  },
  {
    level: 9,
    light: 0xffb441,
    rings: true,
    levelName: 'Swarmfront',
    approachCode: 'HIVE FOUNDRY',
    classification: 'INDUSTRIAL BROODWORLD',
    signalLabel: 'HIVE STILL ACTIVE',
    orbitTilt: 17,
    satelliteCount: 3,
  },
  {
    level: 10,
    light: 0x887aff,
    levelName: 'Eventide Engine',
    approachCode: 'EVENTIDE CORE',
    classification: 'SINGULARITY ENGINE',
    signalLabel: 'CORE POWERING DOWN',
    orbitTilt: -9,
    satelliteCount: 0,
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
