import { wave } from '../wave.ts';
import type { BossShotPattern, LevelConfig } from '../types';
import { createScore } from '../music/score.ts';

/** Twin wide fans from the hull's flanks: wide lanes, slow embers. */
const HERALD_EMBER_FANS: BossShotPattern = {
  kind: 'arc',
  shots: 5,
  arcDegrees: 80,
  speed: 0.9,
  originsX: [-18, 18],
  originY: 30,
};

export const ION_STORM_SECTOR_LEVEL: LevelConfig = {
  name: 'Ember Monsoon',
  planetName: 'Cinderreach',
  bgColor: '#140806',
  accentColor: 0xff9a4d,
  planetPalette: [0xa8481f, 0xffc27a],
  enemies: [
    { type: 'fighter', weight: 30 },
    { type: 'sower', weight: 12 },
    { type: 'swarm', weight: 27 },
    { type: 'diver', weight: 25 },
  ],
  encounterSize: { min: 1, max: 2 },
  spawnRateMultiplier: 1.35,
  levelDistance: 14500,
  terrain: 'vent',
  entrance: { kind: 'glare', bank: 0.52, bow: -0.13, count: 0 },
  boss: {
    name: 'Pyre Herald',
    maxHp: 600,
    parSeconds: 45,
    // The first boss keeps its pace however long the fight runs.
    escalatesPastPar: false,
    phaseChangePauseMs: 260,
    // The first boss teaches reading a volley: two attacks per phase, slow shots and long gaps,
    // nothing that needs a gun pick.
    phases: [
      {
        // Kindling: a slow patrol that rains embers straight down, then lets them drift with it.
        title: 'Kindling',
        startsAtHull: 1,
        style: 'barrage',
        movement: { kind: 'patrol', speed: 80, edgePadding: 60 },
        attacks: [
          { cooldownMs: 1100, volley: [HERALD_EMBER_FANS] },
          {
            cooldownMs: 1300,
            volley: [{ kind: 'arc', shots: 7, arcDegrees: 60, speed: 0.8, originY: 30, lean: 14 }],
          },
        ],
      },
      {
        // Pyre: a faster patrol throws a turning spiral, then the first shots aimed at the player.
        title: 'Fire Draw',
        startsAtHull: 0.5,
        style: 'barrage',
        movement: { kind: 'patrol', speed: 150, edgePadding: 60 },
        attacks: [
          { cooldownMs: 700, volley: [{ kind: 'spiral', shots: 5, degreesPerSecond: 160, speed: 0.92, originY: 30 }] },
          { cooldownMs: 1000, volley: [{ kind: 'aimedArc', shots: 3, arcDegrees: 36, speed: 0.85, originY: 30 }] },
        ],
      },
    ],
  },
  bossTriggerProgress: 0.78,
  asteroidInterval: 3900,
  sections: [
    {
      id: 'foundry-inlet', // Solar Wind
      startProgress: 0,
      endProgress: 0.14,
      phase: 'intro',
      waves: [wave(3000, 'swarm', 'crescent', 7, 3), wave(10000, 'swarm', 'braid', 6, 3)],
      musicIntensity: 0.38,
      visualModifiers: {
        atmosphereAlpha: 0.95,
        driftScale: 0.96,
        landmarkAlpha: 0.92,
      },
      tensionArc: 'constant',
      tension: 0.34,
    },
    {
      id: 'foundry-field', // Burning Wake
      startProgress: 0.14,
      endProgress: 0.34,
      phase: 'build',
      waves: [
        wave(1800, 'sower', 'column', 1, 4),
        wave(8000, 'fighter', 'pincer', 2, 3),
        // The first thief flies alone.
        wave(15000, 'magpie', 'column', 1, 4),
      ],
      enemyFocus: [
        { type: 'fighter', weight: 40 },
        { type: 'sower', weight: 35 },
        { type: 'diver', weight: 25 },
      ],
      spawnRateMultiplier: 1.46,
      musicIntensity: 0.6,
      visualModifiers: {
        atmosphereAlpha: 1.02,
        driftScale: 1.06,
        landmarkAlpha: 1.0,
        hazardResponseScale: 1.14,
      },
      tensionArc: 'gradualBuild',
      tension: 0.52,
    },
    {
      id: 'foundry-rift', // Magma Plumes
      startProgress: 0.34,
      endProgress: 0.54,
      phase: 'hazard',
      waves: [
        wave(3000, 'swarm', 'ring', 6, 2),
        // The courier's prize is what the thief is after.
        wave(10000, 'courier', 'column', 1, 5),
        wave(12500, 'magpie', 'column', 1, 1),
        wave(15000, 'fighter', 'vee', 3, 3),
      ],
      encounterSizeOverride: { min: 2, max: 2 },
      enemyFocus: [
        { type: 'sower', weight: 40 },
        { type: 'swarm', weight: 30 },
        { type: 'fighter', weight: 30 },
      ],
      hazardEvents: [
        {
          type: 'minefield',
          cadenceMs: 2400,
          intensity: 0.5,
        },
        { type: 'debris-surge', cadenceMs: 3000, intensity: 0.4 },
      ],
      musicIntensity: 0.74,
      visualModifiers: {
        atmosphereAlpha: 1.06,
        driftScale: 1.08,
        landmarkAlpha: 1.06,
        hazardResponseScale: 1.18,
      },
      tensionArc: 'waves',
      tension: 0.66,
    },
    {
      id: 'foundry-overload', // The Firebreak
      startProgress: 0.54,
      endProgress: 0.7,
      phase: 'climax',
      waves: [
        wave(3000, 'gunship', 'pincer', 2, 3, {
          midBossBeat: true,
        }),
        wave(11000, 'swarm', 'staircase', 5, 6),
      ],
      spawnRateMultiplier: 1.58,
      asteroidInterval: 3200,
      hazardEvents: [{ type: 'energy-storm', cadenceMs: 2600, intensity: 0.6 }],
      musicIntensity: 0.88,
      visualModifiers: {
        atmosphereAlpha: 1.12,
        driftScale: 1.1,
        landmarkAlpha: 1.12,
        hazardResponseScale: 1.24,
      },
      tensionArc: 'buildRelease',
      tension: 0.82,
    },
    {
      id: 'foundry-gate', // Guardian Rail
      startProgress: 0.7,
      endProgress: 0.78,
      phase: 'boss-approach',
      enemyFocus: [{ type: 'scout', weight: 1 }],
      encounterSizeOverride: { min: 1, max: 1 },
      spawnRateMultiplier: 0.45,
      asteroidInterval: 5200,
      recoveryDrops: [
        {
          id: 'l3-shield-preboss',
          triggerProgress: 0.02,
          type: 'shield',
          lane: 'center',
        },
        {
          id: 'l3-health-heat-front',
          triggerProgress: 0.18,
          type: 'health',
          lane: 'center',
        },
      ],
      musicIntensity: 0.8,
      visualModifiers: {
        atmosphereAlpha: 0.92,
        driftScale: 0.9,
        landmarkAlpha: 1.08,
      },
      tensionArc: 'constant',
      tension: 0.5,
    },
  ],
  music: createScore({
    palette: 'ember',
    rootHz: 98,
    stage: {
      tempo: 99,
      mode: 'dorian',
      chords: [1, 4, 7, 1, 3, 4, 2, 7],
      bass: [0, null, null, 0, null, 12, 7],
      pulse: [
        [0, 7, null, 12, 3, null, 7, 14],
        [null, 3, 7, 10, null, 12, null, 7],
      ],
      lead: [
        [0, null, null, 3, 7],
        [9, null, 7, null, null, 5],
        [2, null, null, -2],
        [0, null, null, null, null, -5],
        [3, null, 5, null, 7, null, 10],
        [9, null, null, 5],
        [null, 2, null, 5, 3],
        [2, null, null, -2],
      ],
    },
    boss: {
      tempo: 117,
      mode: 'aeolian',
      chords: [1, 6, 1, 7, 3, 4, 5, 7],
      bass: [0, 0, null, 12, 0, null, 7, 0],
      pulse: [
        [0, 3, 7, null, 12, 7, 3, 10],
        [0, null, 7, 12, 15, 12, 10, 7],
      ],
      lead: [
        [0, null, 3, 7, null, 3, 0],
        [-4, null, null, 3, 8],
        [7, null, null, 3, 0, null, 3],
        [2, null, -2],
        [3, null, 7, 10, null, 7],
        [8, null, 5, null, 3, 0],
        [null, 2, 3, null, 7, 5],
        [2, null, null, -2, 0],
      ],
    },
  }),
};
