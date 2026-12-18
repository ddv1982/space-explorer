import type { BossConfig, BossPhaseConfig, BossStyle, BossAttackConfig, BossShotPattern, EnemyType } from '../types';

function phase(
  style: BossStyle,
  startsAtHull: number,
  speed: number,
  attacks: BossAttackConfig[],
  title?: string
): BossPhaseConfig {
  return {
    style,
    startsAtHull,
    title,
    movement: {
      kind: speed < 0 ? 'pursuit' : 'patrol',
      speed: Math.abs(speed),
      edgePadding: 59,
      bob: { periodMs: 2650, amplitude: 12 },
    },
    attacks,
  };
}
function volley(cooldownMs: number, ...patterns: BossShotPattern[]): BossAttackConfig {
  return { cooldownMs, volley: patterns };
}
function fan(shots: number, arcDegrees: number): BossShotPattern {
  return { kind: 'aimedArc', shots, arcDegrees, speed: 1.04, originY: 26 };
}
function spiral(shots: number, degreesPerSecond: number, mirrored = false): BossShotPattern {
  return { kind: 'spiral', shots, degreesPerSecond, mirrored, originY: 24, speed: 0.91 };
}
function salvo(shots: number): BossShotPattern {
  return { kind: 'aimedBurst', shots, intervalMs: 150, speed: 1.14, originY: 26 };
}
function launch(...escorts: EnemyType[]): BossShotPattern {
  return { kind: 'summon', escorts };
}
const beam: BossShotPattern = { kind: 'beam', width: 38, telegraphMs: 810, activeMs: 680, originY: 25 };
// The next cooldown starts when the warning appears. Leave the firing lane readable even past par.
const siege: BossShotPattern = { ...beam, telegraphMs: 1000, activeMs: 480 };
const rampart: BossShotPattern = {
  kind: 'wall',
  cycle: 'rampart',
  gaps: [0.34, 0.53, 0.69, 0.5],
  gapWidth: 148,
  spacing: 46,
  speed: 0.68,
  originY: 28,
};
const clock = { escalatesPastPar: true, phaseChangePauseMs: 400 };
export const breaker: BossConfig = {
  ...clock,
  name: 'Worldbreaker',
  maxHp: 1510,
  parSeconds: 68,
  phases: [
    phase('breaker', 1, 102, [
      volley(1550, { kind: 'arc', originsX: [-30, 30], originY: 24, shots: 5, arcDegrees: 42, speed: 0.86 }),
      volley(1250, salvo(4)),
      volley(1280, fan(7, 74)),
    ]),
    phase('breaker', 0.68, -142, [
      { ...volley(2400, rampart), shielded: true },
      volley(1600, fan(5, 58)),
      volley(1300, siege),
    ]),
    phase('breaker', 0.34, 168, [
      volley(1250, spiral(9, 124), salvo(3)),
      volley(1250, siege),
      volley(2680, fan(9, 94)),
    ]),
  ],
};
// The two pilots switch stations on a common clock, then inherit the other's attack on loss.
const pair = { ...clock, name: 'Gemini', maxHp: 805, parSeconds: 55 };
export const twins: BossConfig = {
  ...pair,
  phases: [
    phase('gemini', 1, -144, [volley(1350, fan(7, 62)), volley(1580, salvo(4))]),
    phase('gemini', 0.5, -176, [volley(1240, salvo(5)), volley(1070, fan(9, 77))]),
  ],
  twin: {
    ...pair,
    phases: [
      phase('gemini', 1, 132, [volley(1600, spiral(9, 94, true)), volley(1640, beam, fan(4, 44))]),
      phase('gemini', 0.5, 160, [volley(1230, spiral(10, 132, true)), volley(1460, beam, fan(5, 52))]),
    ],
  },
};
export const harvester: BossConfig = {
  ...clock,
  name: 'The Harvester',
  maxHp: 1620,
  parSeconds: 64,
  phases: [
    phase('harvester', 1, 110, [
      volley(1360, launch('gunship', 'fighter')),
      volley(1040, fan(9, 85)),
      volley(1120, spiral(9, 110, true)),
    ]),
    phase('harvester', 0.69, 145, [
      volley(1060, beam, spiral(8, 117)),
      volley(1300, salvo(6)),
      volley(1320, launch('gunship'), fan(6, 62)),
      volley(1550, rampart),
    ]),
    phase('harvester', 0.31, -166, [
      volley(1080, spiral(10, 152, true)),
      volley(1160, beam, fan(5, 64)),
      volley(980, fan(9, 91)),
      volley(1540, rampart),
    ]),
  ],
};
export const architect: BossConfig = {
  ...clock,
  name: 'The Architect',
  maxHp: 1780,
  parSeconds: 75,
  phases: [
    phase(
      'architect',
      1,
      96,
      [
        { ...volley(1450, rampart), shielded: true },
        volley(1700, launch('gunship'), fan(5, 60)),
        volley(1240, spiral(12, 109)),
      ],
      'Rampart'
    ),
    phase(
      'architect',
      0.75,
      -186,
      [
        volley(1190, fan(7, 65)),
        { ...volley(960, beam), anchor: { x: 0.24, y: 119 } },
        volley(1230, salvo(4)),
        { ...volley(1060, spiral(10, 148)), anchor: { x: 0.76, y: 88 } },
      ],
      'Crossfire'
    ),
    phase(
      'architect',
      0.5,
      -155,
      [volley(1270, salvo(5)), volley(1030, spiral(10, 121, true)), volley(940, fan(9, 83), launch('fighter'))],
      'Pursuit'
    ),
    phase(
      'architect',
      0.25,
      -174,
      [
        volley(1350, { ...rampart, gaps: [0.5, 0.3, 0.7], gapWidth: 160 }),
        volley(960, fan(11, 89)),
        volley(1050, spiral(11, 138, true)),
        volley(1100, salvo(5)),
        volley(1650, beam, spiral(7, -103)),
      ],
      'Collapse'
    ),
  ],
};
