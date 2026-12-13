import type { EnemyType } from '@/config/LevelsConfig';

export type Mission = 'scout' | 'courier' | 'intercept' | 'escort' | 'ambush' | 'hive' | 'siege' | 'flock' | 'fleet';
type Assignment = 'lead' | 'guard' | 'flank' | 'cutoff' | 'heavy';
type Specialist = 'phantom' | 'shepherd' | 'architect' | 'parasite';
export interface Order {
  role: Assignment;
  side: number;
  special?: Specialist;
  destination?: number;
  retreat?: boolean;
  protected?: boolean;
}

interface Wing {
  type: EnemyType;
  role: Assignment;
  special?: Specialist;
}

const screen: Wing = { type: 'fighter', role: 'guard' };
const interceptor: Wing = { type: 'fighter', role: 'cutoff' };
const escort: Wing = { type: 'scout', role: 'flank' };
const gunship: Wing = { type: 'gunship', role: 'lead' };
const shepherd: Wing = { type: 'sower', role: 'lead', special: 'shepherd' };
const architect: Wing = { type: 'gunship', role: 'lead', special: 'architect' };
const parasite: Wing = { type: 'swarm', role: 'flank', special: 'parasite' };
const phantom: Wing = { type: 'dodger', role: 'flank', special: 'phantom' };

/** The first hull carries command. A formation replaces ambient contacts while deployed. */
export const wings: Record<Mission, readonly Wing[]> = {
  scout: [{ type: 'scout', role: 'lead' }],
  courier: [{ type: 'courier', role: 'lead' }, escort],
  intercept: [{ type: 'fighter', role: 'lead' }, escort, interceptor],
  escort: [gunship, interceptor, screen],
  ambush: [{ type: 'fighter', role: 'lead' }, phantom, screen, escort],
  hive: [shepherd, screen, interceptor, { type: 'splitter', role: 'heavy' }],
  siege: [architect, screen, { type: 'bomber', role: 'heavy' }, interceptor],
  flock: [
    { type: 'splitter', role: 'lead' },
    parasite,
    { type: 'swarm', role: 'cutoff' },
    { type: 'swarm', role: 'guard' },
  ],
  fleet: [gunship, phantom, screen, { type: 'bomber', role: 'heavy' }, interceptor],
};

// Even a short or crowded run introduces the sector's specialist before the late patrols.
const pursuers: readonly Wing[][] = [
  [gunship, phantom, screen],
  [architect, interceptor, screen],
  [shepherd, interceptor, screen],
  [gunship, parasite, screen],
];
export function rosterFor(mission: Mission, level: number) {
  if (level >= 11 && mission === 'intercept') return [gunship, phantom, interceptor, screen];
  if (level === 14 && mission === 'fleet') return [shepherd, phantom, parasite, screen, interceptor];
  return mission === 'escort' && level >= 3 ? pursuers[(level - 3) % pursuers.length] : wings[mission];
}

interface Pressure {
  level: number;
  crowded: boolean;
  hurt: boolean;
  chain: number;
  last?: Mission;
  alert: boolean;
  wind: number;
  pass: number;
}

/** Never add a pursuit to an already saturated lane. Alternate formations even on the same seed. */
export function chooseMission(p: Pressure): Mission | null {
  if (p.crowded) return null;
  if (p.hurt) return p.last === 'courier' ? 'escort' : 'courier';
  if (p.pass === 0) return 'scout';
  if (p.level >= 11 && p.pass === 3) return (['siege', 'ambush', 'hive', 'fleet'] as const)[p.level - 11] ?? 'fleet';
  if (p.pass === 1) return p.alert ? 'intercept' : 'courier';
  if (p.pass === 2) return 'escort';
  if (p.pass === 3 && p.level >= 4) return 'fleet';
  const options: Mission[] =
    p.level <= 2
      ? ['intercept', 'escort']
      : p.level <= 4
        ? ['ambush', 'flock', 'siege']
        : ['hive', 'ambush', 'siege', 'flock'];
  let i = Math.floor(p.wind * options.length);
  if (p.chain >= 8 && p.level >= 5) i = 0;
  if (options[i] === p.last) i = (i + 1) % options.length;
  return options[i];
}

/** Aim at a delayed observation, with limited lead. Never seal both outer shoulders. */
export function lane(order: Order, width: number, x: number, vx: number, leader: number, age: number, hard = false) {
  const spread = Math.min(width * 0.235, 195);
  const lead = Math.max(-spread, Math.min(spread, vx * 0.31));
  const sign = order.side;
  let goal = x;
  switch (order.role) {
    case 'lead':
      goal = x - sign * spread * 0.35;
      break;
    case 'heavy':
      goal = x + lead * 0.6;
      break;
    case 'cutoff':
      goal = x + lead + sign * spread * 0.28;
      break;
    case 'flank':
      goal = x + sign * spread * Math.cos(Math.min(1, age / 3800) * Math.PI);
      break;
    case 'guard':
      // Veterans guard the leader until the cutoff commits, then swing to the other shoulder.
      goal = hard && age > 2500 ? x - lead * 0.35 - sign * spread : leader + sign * spread * 0.38;
      break;
  }
  return Math.max(34, Math.min(width - 34, goal));
}
