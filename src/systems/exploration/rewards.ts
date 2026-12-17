import type { Mineral } from '@/config/surfaces';
import type { PlayerStateData } from '../playerState/types';
import { site, flags, type Site, allDiscoveries, fullSurvey, network } from '@/config/discoveries';
const pointsFor: Record<Site, number> = {
  [site.first]: 100,
  [site.second]: 100,
  [site.relay]: 150,
  [site.sampleA]: 150,
  [site.sampleB]: 150,
  [site.station]: 450,
  [site.secret]: 350,
  [site.wonder]: 650,
  [site.wildlife]: 400,
  [site.circuit]: 150,
  [site.homecoming]: 100,
};
export function sitePoints(work: Fieldwork | undefined, i: number, site: Site) {
  return (work?.classic ?? 0) & (1 << i) ? legacy[site] : pointsFor[site];
}
// Original per-index values are part of the checkpoint format.
const legacy = [200, 200, 400, 100, 100, 500, 350, 350, 150, 400, 100];
const values = Object.values(pointsFor);
const bonuses = { stories: 300, skills: 300 };
export type Bonus = keyof typeof bonuses;
export const equipment = {
  Cryonite: 'Restore one lost shield after 12 seconds',
  Solarite: 'Signature charges 20% faster',
  Titanium: 'Repair the first point of hull damage',
  Resonance: 'Attract nearby pickups',
  Circuits: 'Recharge special guns 25% faster',
  Barrier: 'One extra shield at launch',
  Escort: 'A pilot fires and intercepts shots every 3.2 seconds',
  Prism: 'Attract pickups and charge signatures 10% faster',
} satisfies Record<Mineral | 'Barrier' | 'Escort' | 'Prism', string>;
export type Equipment = keyof typeof equipment;
export interface Fieldwork {
  claims: number[];
  // Keep the original schedule on worlds with pre-v26 claims. Bonuses
  // are per run, separate from the eleven permanent Journal records.
  classic?: number;
  stories?: number;
  skills?: number;
  kit?: { sector: number; item: Equipment };
}

export function readFieldwork(raw: unknown, levels: number): Fieldwork | undefined {
  if (!raw || typeof raw !== 'object' || !('claims' in raw) || !Array.isArray(raw.claims)) return;
  const claims = raw.claims
    .slice(0, levels)
    .map((v: unknown) => (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= allDiscoveries ? v : 0));
  const mask = (value: unknown) =>
    typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < 2 ** levels ? value : 0;
  const classic = 'classic' in raw ? mask(raw.classic) : claims.reduce((bits, m, i) => (m ? bits | (1 << i) : bits), 0);
  const work = {
    claims,
    classic,
    stories: mask('stories' in raw && raw.stories),
    skills: mask('skills' in raw && raw.skills),
  };
  const kit = 'kit' in raw ? raw.kit : null;
  if (
    kit &&
    typeof kit === 'object' &&
    'sector' in kit &&
    typeof kit.sector === 'number' &&
    Number.isInteger(kit.sector) &&
    kit.sector >= 2 &&
    kit.sector <= levels &&
    'item' in kit &&
    typeof kit.item === 'string' &&
    Object.prototype.hasOwnProperty.call(equipment, kit.item)
  )
    return { ...work, kit: { sector: kit.sector, item: kit.item as Equipment } };
  return work;
}
export function activeKit(state: PlayerStateData) {
  const kit = state.fieldwork?.kit;
  return kit?.sector === state.level ? kit.item : undefined;
}

export function surfacePoints(work: Fieldwork | undefined, i: number) {
  const mask = work?.claims[i] ?? 0,
    bit = 1 << i;
  const old = !!((work?.classic ?? 0) & bit);
  const extra = old
    ? (mask & fullSurvey) === fullSurvey
      ? 500
      : 0
    : ((work?.stories ?? 0) & bit ? bonuses.stories : 0) + ((work?.skills ?? 0) & bit ? bonuses.skills : 0);
  return (old ? legacy : values).reduce((sum, value, n) => sum + (mask & (1 << n) ? value : 0), extra);
}

// Only the relay and weather station contribute to the shop balance.
export function scoreOnly(work?: Fieldwork) {
  return (
    work?.claims.reduce(
      (sum, m, i) => sum + surfacePoints(work, i) - (m & flags.relay ? 100 : 0) - (m & flags.station ? 100 : 0),
      0
    ) ?? 0
  );
}

export function claim(state: PlayerStateData, index: number | Bonus) {
  const { fieldwork: before } = state;
  const i = state.level - 1,
    bit = 1 << i;
  const current = before?.claims[i] ?? 0;
  if (typeof index === 'number' ? current & (1 << index) : ((before?.classic ?? 0) | (before?.[index] ?? 0)) & bit)
    return;
  const claims = before?.claims.slice() ?? [];
  while (claims.length <= i) claims.push(0);
  const fieldwork: Fieldwork = { ...before, classic: before?.classic ?? 0, claims };
  if (typeof index === 'number') claims[i] |= 1 << index;
  else fieldwork[index] = (before?.[index] ?? 0) | bit;
  const points = surfacePoints(fieldwork, i) - surfacePoints(before, i);
  return {
    points,
    credits: typeof index === 'number' && network & (1 << index) ? 100 : 0,
    fieldwork,
    score: state.score + points,
  };
}
