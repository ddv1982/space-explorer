import type { EnemyType, BossStyle } from '../LevelsConfig';
export type Mission =
  'scout' | 'courier' | 'intercept' | 'escort' | 'ambush' | 'hive' | 'siege' | 'flock' | 'fleet' | 'scissors';
export type Assignment = 'lead' | 'guard' | 'flank' | 'cutoff' | 'heavy' | 'cross';
export type Specialist = 'phantom' | 'shepherd' | 'architect' | 'parasite';
type Point = readonly [x: number, y: number];
/** A hull large enough to fight part by part. Points are model units from its centre, nose down. */
export interface Capital {
  colour: number;
  /** Share of a 16:9 view the hull spans. */
  span: number;
  /** Two of these fight side by side. */
  paired?: true;
  core: Point;
  /** Muzzles that charge before a volley, one per wing. */
  guns: readonly [drive: Point, battery: Point];
  /** Where each wing joins the hull. */
  joints: readonly [drive: Point, battery: Point];
}
export const capitals: Record<BossStyle, Capital> = {
  barrage: {
    colour: 0xff6742,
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
  bulwark: {
    colour: 0x6fe4ff,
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
  carrier: {
    colour: 0xffbd54,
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
  choir: {
    colour: 0xc08aff,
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
  pursuit: {
    colour: 0xff62d0,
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
  maelstrom: {
    colour: 0xff4779,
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
  eclipse: {
    colour: 0x8fd3ff,
    span: 0.42,
    core: [0, 0],
    guns: [
      [-26.4, -1],
      [26.6, 16],
    ],
    joints: [
      [-14, 0],
      [14, 0],
    ],
  },
  breaker: {
    colour: 0xff9a32,
    span: 0.42,
    core: [0, -1],
    guns: [
      [-31.6, -13],
      [31.6, 6.5],
    ],
    joints: [
      [-12, -6],
      [12, -6],
    ],
  },
  gemini: {
    paired: true,
    colour: 0x97eaff,
    span: 0.24,
    core: [0, -1],
    guns: [
      [-20.6, -9.6],
      [21, 9],
    ],
    joints: [
      [-9, -4],
      [9, -4],
    ],
  },
  harvester: {
    colour: 0x65ffbd,
    span: 0.42,
    core: [0, 1],
    guns: [
      [-31.4, -18],
      [33, 0],
    ],
    joints: [
      [-13, -3],
      [13, -3],
    ],
  },
  architect: {
    colour: 0xffde81,
    span: 0.46,
    core: [0, 0],
    guns: [
      [-28.6, -5.4],
      [28.6, 12],
    ],
    joints: [
      [-14, 0],
      [14, 0],
    ],
  },
  pressure: {
    colour: 0xff9a3c,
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
