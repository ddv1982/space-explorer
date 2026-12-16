import type { Mineral } from '@/config/surfaces';
import type { PlayerStateData } from '../playerState/types';

const values = [200, 200, 400, 100, 100, 500, 350, 350, 150, 400, 100] as const;
const originalSurvey = 127;
export const equipment = {
  Cryonite: 'Restore one lost shield after 12 seconds',
  Solarite: 'Signature charges 20% faster',
  Titanium: 'Repair the first point of hull damage',
  Resonance: 'Attract nearby pickups',
  Circuits: 'Recharge special guns 25% faster',
  Barrier: 'One extra shield at launch',
  Escort: 'A rescue pilot covers your flank',
  Prism: 'Attract pickups and charge signatures 10% faster',
} satisfies Record<Mineral | 'Barrier' | 'Escort' | 'Prism', string>;
export type Equipment = keyof typeof equipment;
export interface Fieldwork {
  claims: number[];
  kit?: { sector: number; item: Equipment };
}

export function readFieldwork(raw: unknown, levels: number): Fieldwork | undefined {
  if (!raw || typeof raw !== 'object' || !('claims' in raw) || !Array.isArray(raw.claims)) return;
  const claims = raw.claims
    .slice(0, levels)
    .map((v: unknown) => (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < 1 << values.length ? v : 0));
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
    return { claims, kit: { sector: kit.sector, item: kit.item as Equipment } };
  return { claims };
}
export function activeKit(state: PlayerStateData) {
  const kit = state.fieldwork?.kit;
  return kit?.sector === state.level ? kit.item : undefined;
}

export function surfacePoints(mask: number) {
  return values.reduce<number>(
    (sum, value, i) => sum + (mask & (1 << i) ? value : 0),
    (mask & originalSurvey) === originalSurvey ? 500 : 0
  );
}

// A completed relay and a weather survey pay 100 each. Other points raise
// the run's score without changing the shop's existing difficulty curve.
export function scoreOnly(work?: Fieldwork) {
  return work?.claims.reduce((sum, m) => sum + surfacePoints(m) - (m & 4 ? 100 : 0) - (m & 32 ? 100 : 0), 0) ?? 0;
}

export function claim(state: PlayerStateData, index: number) {
  const { level, fieldwork } = state;
  const before = fieldwork?.claims[level - 1] ?? 0;
  if (before & (1 << index)) return;
  const claims = fieldwork?.claims.slice() ?? [];
  while (claims.length < level) claims.push(0);
  const after = (claims[level - 1] = before | (1 << index));
  const points = surfacePoints(after) - surfacePoints(before);
  return {
    points,
    credits: index === 2 || index === 5 ? 100 : 0,
    fieldwork: { ...fieldwork, claims },
    score: state.score + points,
  };
}
