import { journalGoals } from './discoveries';
import { readAtlas } from './atlas';
import { campaignCleared } from './expedition';
import { fleetCatalog } from './fleetCatalog';
import { hasHighPersonalBest } from './personalBest';
import { createStoredPreference, storedRecord } from '../storage/storedPreference';
import type { MainGunId } from './shipSystems';
import type { FlightParams } from '../systems/flight/flightModel';

export const SHIP_HULL_IDS = [
  'vanguard',
  'falcon',
  'bastion',
  'spectre',
  'kestrel',
  'tempest',
  'leviathan',
  'eclipse',
  'oriole',
] as const;
export type ShipHullId = (typeof SHIP_HULL_IDS)[number];
export const disciplines = {
  assault: 'Every sixth direct hit deals double damage.',
  guard: 'Launch with an extra shield.',
  flight: '12% more speed and thrust.',
  tech: 'Signature charges 30% faster.',
};
export type Discipline = keyof typeof disciplines;
export function isDiscipline(value: unknown): value is Discipline {
  return typeof value === 'string' && Object.hasOwnProperty.call(disciplines, value);
}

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
  ability: string;
  description: string;
  cadence: number;
  unlockHint: string;
}

export function normalizeShipHull(value: unknown): ShipHullId {
  return SHIP_HULL_IDS.find((id) => id === value) ?? 'vanguard';
}

export function getShipHull(id?: ShipHullId) {
  return fleetCatalog.hulls[normalizeShipHull(id)];
}

export function listShipHulls() {
  return SHIP_HULL_IDS.map((id) => fleetCatalog.hulls[id]);
}

type HullRecord = Partial<Record<ShipHullId, true>>;
const profile = createStoredPreference('space-explorer.hulls.v1', (value) => {
  const record = storedRecord(value);
  const unlocked: HullRecord = { vanguard: true };
  for (const id of SHIP_HULL_IDS) if (record[id] === true) unlocked[id] = true;
  return { selected: normalizeShipHull(record.selected), ...unlocked };
});
let selection: ShipHullId | undefined;

function fleet() {
  const local = profile.get(),
    stored = profile.reload();
  if (selection === stored.selected) selection = undefined;
  const merged = { ...local, ...stored, selected: selection ?? stored.selected };
  if (SHIP_HULL_IDS.some((id) => local[id] && !stored[id])) profile.set(merged);
  return merged;
}
export function isShipHullUnlocked(id: ShipHullId) {
  if (fleet()[id]) return true;
  if (id === 'oriole') return readAtlas().completed >= journalGoals.oriole;
  if (!campaignCleared.get() && !campaignCleared.reload()) return false;
  return (
    id === 'kestrel' ||
    id === 'falcon' ||
    id === 'tempest' ||
    id === 'leviathan' ||
    (id === 'bastion' && hasHighPersonalBest())
  );
}
export function getSelectedShipHull() {
  const { selected } = fleet();
  return isShipHullUnlocked(selected) ? selected : 'vanguard';
}
export function setSelectedShipHull(id: ShipHullId) {
  if (!isShipHullUnlocked(id)) return false;
  const current = fleet();
  selection = id;
  profile.set({ ...current, selected: id });
  return true;
}
export function unlockShipHull(id: Exclude<ShipHullId, 'vanguard'>) {
  const current = fleet();
  if (current[id]) return false;
  profile.set({ ...current, [id]: true });
  return true;
}
