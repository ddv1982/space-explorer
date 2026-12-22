import { wave } from '../wave.ts';
import type { BossShotPattern, LevelConfig } from '../types';
import { createScore } from '../music/score.ts';

/** The Marshal's line fan: narrow, a lane to step out of; every other one leans the way it marches. */
const VECTRA_LINE_FAN: BossShotPattern = {
  kind: 'arc',
  shots: 7,
  arcDegrees: 32,
  speed: 0.98,
  originY: 30,
  lean: 6,
  leanEveryOther: true,
};
/** Two fans splayed outward, leaving a pocket right under the hull for a pilot bold enough to close in. */
const VECTRA_CROSSFIRE: readonly BossShotPattern[] = [
  { kind: 'arc', shots: 4, arcDegrees: 16, speed: 0.95, originY: 30, angle: -26 },
  { kind: 'arc', shots: 4, arcDegrees: 16, speed: 0.95, originY: 30, angle: 26 },
];

export const WARZONE_CORRIDOR_LEVEL: LevelConfig = {
  name: 'Clockwork Causeway',
  planetName: 'Gearhaven',
  bgColor: '#100c06',
  accentColor: 0xf7c86a,
  planetPalette: [0x8f6f2a, 0xf5e2a8],
  enemies: [
    { type: 'fighter', weight: 30 },
    { type: 'lancer', weight: 20 },
    { type: 'diver', weight: 20 },
    { type: 'gunship', weight: 30 },
  ],
  encounterSize: { min: 2, max: 2 },
  spawnRateMultiplier: 1.55,
  levelDistance: 16000,
  terrain: 'rotor',
  entrance: { kind: 'ice', bank: -0.38, bow: 0.12, count: 6 },
  boss: {
    name: 'Marshal Vectra',
    maxHp: 590,
    parSeconds: 50,
    escalatesPastPar: true,
    phaseChangePauseMs: 280,
    // The fight that introduces anchors: the Marshal drills on its patrol line, then keeps stepping
    // forward to a post at the centre, so the pocket it opens moves closer and the march pulls it away.
    phases: [
      {
        // Drill: two line fans to step out of, then a crossfire whose pocket under the hull is the opening.
        title: 'Drill',
        startsAtHull: 1,
        style: 'pressure',
        movement: { kind: 'patrol', speed: 80, edgePadding: 60 },
        attacks: [
          { cooldownMs: 950, volley: [VECTRA_LINE_FAN] },
          { cooldownMs: 950, volley: [VECTRA_LINE_FAN] },
          { cooldownMs: 1000, volley: VECTRA_CROSSFIRE },
        ],
      },
      {
        // Advance: it steps forward to a post at the centre and opens the crossfire there, closer to the
        // player, then patrols off it with a line fan and a turning spiral.
        title: 'Escapement',
        startsAtHull: 0.5,
        style: 'pressure',
        movement: { kind: 'patrol', speed: 70, edgePadding: 60 },
        attacks: [
          { cooldownMs: 1000, anchor: { x: 0.5, y: 150 }, volley: VECTRA_CROSSFIRE },
          { cooldownMs: 900, volley: [VECTRA_LINE_FAN] },
          { cooldownMs: 950, volley: [{ kind: 'spiral', shots: 6, degreesPerSecond: 257, speed: 0.9, originY: 30 }] },
        ],
      },
    ],
  },
  bossTriggerProgress: 0.752,
  asteroidInterval: 3600,
  sections: [
    {
      id: 'convoy-vanguard', // Minute Hand
      startProgress: 0,
      endProgress: 0.16,
      phase: 'intro',
      waves: [
        wave(2000, 'fighter', 'staircase', 3, 0),
        wave(8000, 'fighter', 'staircase', 3, 6),
        wave(14000, 'courier', 'column', 1, 2),
      ],
      musicIntensity: 0.5,
      tensionArc: 'constant',
      tension: 0.44,
    },
    {
      id: 'convoy-railfire', // Dead Centre
      startProgress: 0.16,
      endProgress: 0.34,
      phase: 'build',
      waves: [
        wave(2000, 'lancer', 'column', 1, 3),
        wave(8000, 'diver', 'braid', 4, 3),
        wave(15000, 'fighter', 'line', 2, 3),
      ],
      hazardEvents: [
        { type: 'ring-crossfire', cadenceMs: 1980, intensity: 0.6 },
        { type: 'debris-surge', cadenceMs: 2440, intensity: 0.42 },
      ],
      spawnRateMultiplier: 1.62,
      musicIntensity: 0.66,
      tensionArc: 'gradualBuild',
      tension: 0.58,
    },
    {
      id: 'convoy-pocket-mines', // Broken Escapement
      startProgress: 0.34,
      endProgress: 0.53,
      phase: 'hazard',
      waves: [
        wave(2500, 'lancer', 'column', 1, 5),
        wave(8000, 'diver', 'pincer', 2, 3),
        wave(14000, 'rival', 'column', 1, 3),
      ],
      asteroidInterval: 3200,
      hazardEvents: [
        { type: 'debris-surge', cadenceMs: 2200, intensity: 0.5 },
        { type: 'ring-crossfire', cadenceMs: 2800, intensity: 0.48 },
      ],
      musicIntensity: 0.78,
      tensionArc: 'waves',
      tension: 0.7,
    },
    {
      id: 'convoy-lock', // Last Rotation
      startProgress: 0.53,
      endProgress: 0.68,
      phase: 'climax',
      waves: [
        wave(3000, 'gunship', 'line', 2, 3, {
          midBossBeat: true,
        }),
        wave(11000, 'fighter', 'pincer', 2, 3),
      ],
      encounterSizeOverride: { min: 2, max: 3 },
      hazardEvents: [
        { type: 'rock-corridor', cadenceMs: 2020, corridorWidth: 205, laneCount: 2, damage: 1, intensity: 0.7 },
        { type: 'energy-storm', cadenceMs: 2580, intensity: 0.4 },
      ],
      musicIntensity: 0.88,
      tensionArc: 'buildRelease',
      tension: 0.82,
    },
    {
      id: 'convoy-command', // Command Arrival
      startProgress: 0.68,
      endProgress: 0.752,
      phase: 'boss-approach',
      enemyFocus: [{ type: 'scout', weight: 1 }],
      encounterSizeOverride: { min: 1, max: 1 },
      spawnRateMultiplier: 0.45,
      asteroidInterval: 5200,
      recoveryDrops: [
        {
          id: 'l4-shield-preboss',
          triggerProgress: 0.02,
          type: 'shield',
          lane: 'center',
        },
      ],
      musicIntensity: 0.84,
      tensionArc: 'constant',
      tension: 0.52,
    },
  ],
  music: createScore({
    palette: 'clockwork',
    rootHz: 92.5,
    stage: {
      gain: 0.84,
      tempo: 104,
      mode: 'phrygian',
      chords: [1, 2, 1, 7, 4, 2, 7, 1],
      bass: [0, null, 12, null, null, 7, null, 0],
      pulse: [
        [0, null, 7, 12, null, 7, 1, null],
        [12, 7, null, 3, 7, null, 13, 12],
      ],
      lead: [
        [7, null, 3, null, null, 1, 0],
        [null, null, 5, null, 1],
        [7, null, 3, null, null, 1, 0],
        [-2, null, null, -5],
        [5, null, 8, null, null, 7, 5],
        [null, 1, null, 0, null, 1],
        [-2, null, 5, null, null, 3, 1],
        [0],
      ],
    },
    boss: {
      gain: 0.72,
      tempo: 116,
      mode: 'locrian',
      chords: [1, 2, 7, 1, 5, 2, 4, 1],
      bass: [0, null, 0, 6, 12, 0, null, 6],
      pulse: [
        [0, 6, 12, 6, null, 3, 6, 13],
        [0, 12, null, 6, 10, 6, 3, 1],
      ],
      lead: [
        [6, null, 3, 1, 0, null, 6],
        [5, null, 1, null, 5],
        [-2, null, 1, 5, null, 3, 1],
        [0, null, null, 3],
        [6, null, 8, 6, null, 3],
        [1, null, 5, null, null, 1, 0],
        [-2, null, 5, 3, null, 1],
        [0, null, null, -6],
      ],
    },
  }),
};
