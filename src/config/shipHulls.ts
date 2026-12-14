import { FLIGHT_CONFIG } from './flightConfig';
import { hasHighPersonalBest } from './personalBest';
import { createStoredPreference, storedRecord } from './storedPreference';
import type { MainGunId } from './shipSystems';
import type { FlightParams } from '../systems/flight/flightModel';

export type ShipHullId = 'vanguard' | 'kestrel' | 'bastion';

export const SHIP_HULL_IDS: readonly ShipHullId[] = ['vanguard', 'kestrel', 'bastion'];

export interface ShipHullSpec {
  id: ShipHullId;
  name: string;
  shortName: string;
  role: string;
  textureKey: string;
  engineTint: number;
  coreTint: number;
  flight: FlightParams;
  hpDelta: number;
  startingShields: number;
  /** Default gun once special guns unlock at sector 3; empty charge returns here. */
  homeGun: MainGunId;
  grazeRadiusScale: number;
  grazeChargeScale: number;
  /** Bastion Mk II: duration (ms) of rapid counterfire after absorbing a shield hit. */
  counterfireMs: number;
  summary: string;
  unlockHint: string;
}

const HULLS: Record<ShipHullId, ShipHullSpec> = {
  vanguard: {
    id: 'vanguard',
    name: 'VANGUARD',
    shortName: 'VANGUARD',
    role: 'Balanced Interceptor',
    textureKey: 'player-ship',
    engineTint: 0x2f94ff,
    coreTint: 0xdffbff,
    flight: FLIGHT_CONFIG,
    hpDelta: 0,
    startingShields: 0,
    homeGun: 'lance',
    grazeRadiusScale: 1,
    grazeChargeScale: 1,
    counterfireMs: 0,
    summary: 'Balanced handling · Lance home gun.',
    unlockHint: '',
  },
  kestrel: {
    id: 'kestrel',
    name: 'KESTREL-R',
    shortName: 'KESTREL-R',
    role: 'Survey Dart',
    textureKey: 'kestrel-ship',
    engineTint: 0x22e8c4,
    coreTint: 0xe6fff9,
    flight: {
      maxSpeed: 920,
      acceleration: 2100,
      drag: 540,
      bankFullSpeed: 520,
      bankResponseMs: 95,
    },
    hpDelta: -1,
    startingShields: 0,
    homeGun: 'seekers',
    grazeRadiusScale: 1.35,
    grazeChargeScale: 1.25,
    counterfireMs: 0,
    summary: 'High agility, −1 hull · Seekers home gun · Wide graze sensor.',
    unlockHint: 'Reach Sector 8 or complete the campaign to unlock.',
  },
  bastion: {
    id: 'bastion',
    name: 'BASTION MK II',
    shortName: 'BASTION',
    role: 'Escort Gunboat',
    textureKey: 'bastion-ship',
    engineTint: 0xff8c2e,
    coreTint: 0xfff4d6,
    flight: {
      maxSpeed: 700,
      acceleration: 1320,
      drag: 350,
      bankFullSpeed: 420,
      bankResponseMs: 145,
    },
    hpDelta: 2,
    startingShields: 1,
    homeGun: 'scatter',
    grazeRadiusScale: 1,
    grazeChargeScale: 1,
    counterfireMs: 3500,
    summary: 'Heavy armor, +2 hull, +1 shield · Scatter home gun · Shield counterfire.',
    unlockHint: 'Clear High difficulty, rescue 2+ transports, or reach Frontier Wave 8.',
  },
};

export function normalizeShipHull(value: unknown): ShipHullId {
  return value === 'kestrel' || value === 'bastion' ? value : 'vanguard';
}

export function getShipHull(id?: ShipHullId | null): ShipHullSpec {
  return HULLS[normalizeShipHull(id)];
}

export function listShipHulls(): readonly ShipHullSpec[] {
  return SHIP_HULL_IDS.map((id) => HULLS[id]);
}

interface StoredHullProfile {
  selected: ShipHullId;
  kestrel: boolean;
  bastion: boolean;
}

const hullProfile = createStoredPreference<StoredHullProfile>('space-explorer.hulls.v1', (value) => {
  const record = storedRecord(value);
  return {
    selected: normalizeShipHull(record.selected),
    kestrel: record.kestrel === true,
    bastion: record.bastion === true,
  };
});

/** Separate from `records.ts` to keep config free of circular imports. */
const homecomingRead = createStoredPreference('space-explorer.homecoming.v1', (value) => value === true);

let unsavedSelection: ShipHullId | null = null;
let unsavedKestrel = false;
let unsavedBastion = false;

function freshestHullProfile(): StoredHullProfile {
  const stored = hullProfile.reload();
  if (stored.kestrel) unsavedKestrel = false;
  if (stored.bastion) unsavedBastion = false;
  if (unsavedSelection && stored.selected === unsavedSelection) unsavedSelection = null;
  return {
    selected: unsavedSelection ?? stored.selected,
    kestrel: stored.kestrel || unsavedKestrel,
    bastion: stored.bastion || unsavedBastion,
  };
}

function saveHullProfile(next: StoredHullProfile): void {
  hullProfile.set(next);
  const persisted = hullProfile.reload();
  unsavedSelection = persisted.selected === next.selected ? null : next.selected;
  unsavedKestrel = next.kestrel && !persisted.kestrel;
  unsavedBastion = next.bastion && !persisted.bastion;
}

export function isShipHullUnlocked(id: ShipHullId): boolean {
  if (id === 'vanguard') return true;
  const stored = freshestHullProfile();
  const cleared = homecomingRead.get() || homecomingRead.reload();
  if (id === 'kestrel') return stored.kestrel || cleared;
  return stored.bastion || (cleared && hasHighPersonalBest());
}

export function getSelectedShipHull(): ShipHullId {
  const selected = freshestHullProfile().selected;
  return isShipHullUnlocked(selected) ? selected : 'vanguard';
}

export function setSelectedShipHull(id: ShipHullId): boolean {
  if (!isShipHullUnlocked(id)) return false;
  const current = freshestHullProfile();
  saveHullProfile({ ...current, selected: id });
  return true;
}

export function unlockShipHull(id: Exclude<ShipHullId, 'vanguard'>): boolean {
  const current = freshestHullProfile();
  if (current[id]) return false;
  saveHullProfile({ ...current, [id]: true });
  return true;
}
