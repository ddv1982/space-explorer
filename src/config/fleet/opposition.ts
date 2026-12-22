import type { EnemyType, BossStyle } from '../LevelsConfig';
import type { MECHANISMS } from '../shipyardSprites';
export type Mission =
  'scout' | 'courier' | 'intercept' | 'escort' | 'ambush' | 'hive' | 'siege' | 'flock' | 'fleet' | 'scissors';
export type Assignment = 'lead' | 'guard' | 'flank' | 'cutoff' | 'heavy' | 'cross';
export type Specialist = 'phantom' | 'shepherd' | 'architect' | 'parasite';
type Part = (typeof MECHANISMS)[number];
type Point = readonly [x: number, y: number];
/** A hull large enough to fight part by part. Points are model units from its centre, nose down. */
export interface Capital {
  /** Share of a 16:9 view the hull spans. */
  span: number;
  core: Point;
  /** Muzzles that charge before a volley, one per wing. */
  guns: readonly [drive: Point, battery: Point];
  /** Where each wing joins the hull. */
  joints: readonly [drive: Point, battery: Point];
}
export const fittings: Record<BossStyle, { part: Part; colour: number; scale: number; capital?: Capital }> = {
  barrage: {
    scale: 1.55,
    part: 'turret',
    colour: 0xff6742,
    capital: {
      span: 0.31,
      core: [0, 4.5],
      guns: [
        [-22.8, -3.8],
        [22.6, 15],
      ],
      joints: [
        [-16, -6],
        [16, -6],
      ],
    },
  },
  bulwark: {
    scale: 1.8,
    part: 'plate',
    colour: 0x6fe4ff,
    capital: {
      span: 0.4,
      core: [0, 2],
      guns: [
        [-21.4, 4],
        [21.4, 18],
      ],
      joints: [
        [-14, 4],
        [14, 4],
      ],
    },
  },
  carrier: {
    scale: 1.72,
    part: 'door',
    colour: 0xffbd54,
    capital: {
      span: 0.42,
      core: [0, 2],
      guns: [
        [-34, -22],
        [34, -7],
      ],
      joints: [
        [-15, 0],
        [15, 0],
      ],
    },
  },
  choir: {
    scale: 1.65,
    part: 'turret',
    colour: 0xc08aff,
    capital: {
      span: 0.38,
      core: [0, 1],
      guns: [
        [-22, -7.5],
        [22, 7],
      ],
      joints: [
        [-15, -6],
        [15, -6],
      ],
    },
  },
  pursuit: {
    scale: 1.45,
    part: 'fin',
    colour: 0xff62d0,
    capital: {
      span: 0.31,
      core: [0, 5],
      guns: [
        [-25, 4.4],
        [25, 16],
      ],
      joints: [
        [-16, 0],
        [16, 0],
      ],
    },
  },
  maelstrom: {
    scale: 1.8,
    part: 'rotor',
    colour: 0xff4779,
    capital: {
      span: 0.4,
      core: [0, 0],
      guns: [
        [-20.8, 1],
        [21.5, 14],
      ],
      joints: [
        [-12, 0],
        [12, 0],
      ],
    },
  },
  breaker: { scale: 1.82, part: 'turret', colour: 0xff9a32 },
  gemini: { scale: 1.28, part: 'fin', colour: 0x97eaff },
  harvester: { scale: 1.75, part: 'door', colour: 0x65ffbd },
  architect: { scale: 1.9, part: 'plate', colour: 0xffde81 },
  pressure: {
    scale: 1.65,
    part: 'turret',
    colour: 0xff9a3c,
    capital: {
      span: 0.32,
      core: [0, 0],
      guns: [
        [-26, 3],
        [26, 18],
      ],
      joints: [
        [-17, 3],
        [17, 3],
      ],
    },
  },
};

export const commanders = [
  { name: 'RAEL · DESTROYER', colour: 0xff9f61, hull: 38, interval: 2200 },
  { name: 'ISKA · CARRIER', colour: 0x84e7ff, hull: 55, interval: 2500 },
  { name: 'ORYX · DREADNOUGHT', colour: 0xff8eae, hull: 80, interval: 1850 },
] as const;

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
const wings: Record<Mission, readonly Wing[]> = {
  scissors: [gunship, { type: 'fighter', role: 'cross' }, { type: 'fighter', role: 'cross' }, screen],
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

const calls: Record<Mission, string> = {
  scissors: 'CROSSING WING • BREAK THE LEAD',
  scout: 'STOP THE SCOUT',
  courier: 'SUPPLY COURIER',
  intercept: 'PATROL INBOUND',
  escort: 'STAY CLOSE TO FILL THE BAR',
  fleet: 'FLEET • ESCORT THE TRANSPORT',
  hive: 'SHEPHERD • BREAK THE LINK',
  flock: 'PARASITE • REVERSE TO SHAKE',
  siege: 'MINE WALL',
  ambush: 'PHANTOM WING',
};

export const patrols = {
  calls,
  wings,
  pursuers,
  lateIntercept: [gunship, phantom, interceptor, screen],
  finalFleet: [shepherd, phantom, parasite, screen, interceptor],
};
