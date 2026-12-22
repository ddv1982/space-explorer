import { wave } from '../wave.ts';
import type { BossMovementConfig, BossShotPattern, LevelConfig } from '../types';
import { createScore } from '../music/score.ts';

/** Three narrow fans from the hull's gun decks. */
const BULWARK_BATTERY: BossShotPattern = {
  kind: 'arc',
  shots: 3,
  arcDegrees: 18,
  speed: 0.96,
  originsX: [-28, 0, 28],
  originY: 26,
};
const BULWARK_PATROL: BossMovementConfig = {
  kind: 'patrol',
  speed: 36,
  edgePadding: 100,
  bob: { amplitude: 6, periodMs: 3491 },
};

export const WRECKFIELD_RUN_LEVEL: LevelConfig = {
  name: 'Debris Gauntlet',
  planetName: 'Bastion Fall',
  bgColor: '#0a0c10',
  accentColor: 0xffb066,
  planetPalette: [0x5c6672, 0xffd8a8],
  enemies: [
    { type: 'fighter', weight: 30 },
    { type: 'bomber', weight: 25 },
    { type: 'gunship', weight: 35 },
    { type: 'scout', weight: 10 },
  ],
  encounterSize: { min: 2, max: 3 },
  spawnRateMultiplier: 1.55,
  levelDistance: 18500,
  terrain: 'wreck',
  entrance: { kind: 'wreck', bank: -0.16, bow: 0.09, count: 12 },
  boss: {
    name: 'Bastion Bulwark',
    maxHp: 1000,
    parSeconds: 50,
    escalatesPastPar: true,
    phaseChangePauseMs: 300,
    // Its shield is the tell for the wall: it only closes while the boss charges one, so the shielded
    // stretch is a dodge, not a wait. Phase 2 breaks out of the patrol line; phase 3 has lost the shield.
    phases: [
      {
        // Rampart: slow patrol, two battery salvoes, then a shielded charge into a wall.
        startsAtHull: 1,
        style: 'bulwark',
        movement: BULWARK_PATROL,
        attacks: [
          { cooldownMs: 1150, volley: [BULWARK_BATTERY] },
          { cooldownMs: 1000, volley: [BULWARK_BATTERY] },
          {
            cooldownMs: 1300,
            shielded: true,
            anchor: { x: 0.5, y: 80 },
            volley: [{ kind: 'wall', gaps: [0.3, 0.7, 0.5], gapWidth: 120, spacing: 44, speed: 0.6, originY: 30 }],
          },
        ],
      },
      {
        // Breach: flies flank to flank, so no spot under it stays safe.
        startsAtHull: 0.66,
        style: 'bulwark',
        movement: BULWARK_PATROL,
        attacks: [
          {
            cooldownMs: 1100,
            anchor: { x: 0.22, y: 100 },
            volley: [{ kind: 'aimedBurst', shots: 4, intervalMs: 150, speed: 1.1, originY: 28 }],
          },
          {
            cooldownMs: 1100,
            anchor: { x: 0.78, y: 100 },
            volley: [{ kind: 'spiral', shots: 6, degreesPerSecond: 165, speed: 0.9, originY: 26 }, BULWARK_BATTERY],
          },
          {
            cooldownMs: 1300,
            shielded: true,
            anchor: { x: 0.5, y: 70 },
            volley: [{ kind: 'wall', gaps: [0.2, 0.8], gapWidth: 120, spacing: 44, speed: 0.65, originY: 30 }],
          },
        ],
      },
      {
        // Last stand: shield gone, it hunts the player's lane and drops a beam on it.
        startsAtHull: 0.33,
        style: 'bulwark',
        movement: { kind: 'pursuit', speed: 70, edgePadding: 80, bob: { amplitude: 6, periodMs: 3491 } },
        attacks: [
          {
            cooldownMs: 1200,
            volley: [
              { kind: 'beam', width: 36, telegraphMs: 650, activeMs: 800, originY: 30 },
              { kind: 'arc', shots: 3, arcDegrees: 24, speed: 0.9, originsX: [-40, 40], originY: 26 },
            ],
          },
          { cooldownMs: 900, volley: [{ kind: 'aimedBurst', shots: 5, intervalMs: 120, speed: 1.15, originY: 28 }] },
          {
            cooldownMs: 1100,
            volley: [{ kind: 'wall', gaps: [0.35, 0.65], gapWidth: 120, spacing: 44, speed: 0.7, originY: 30 }],
          },
        ],
      },
    ],
  },
  lastLifeHelperWing: {
    shipCount: 2,
    helperLives: 2,
    hpScaleFromPlayer: 0.5,
    fireRateMs: 300,
    respawnDelayMs: 860,
    spacing: 40,
    followOffsetY: 18,
  },
  bossTriggerProgress: 0.742,
  asteroidInterval: 3350,
  sections: [
    {
      id: 'gauntlet-approach', // Silent Convoy
      startProgress: 0,
      endProgress: 0.14,
      phase: 'intro',
      waves: [
        wave(2000, 'scout', 'crescent', 6, 3),
        wave(8000, 'fighter', 'pincer', 2, 3),
        wave(13000, 'courier', 'column', 1, 2),
        wave(15500, 'magpie', 'column', 1, 5),
      ],
      musicIntensity: 0.46,
      visualModifiers: {
        atmosphereAlpha: 0.97,
        driftScale: 0.96,
        landmarkAlpha: 0.96,
      },
      tensionArc: 'constant',
      tension: 0.44,
    },
    {
      id: 'flare-strobe-debut', // Sun Glare
      startProgress: 0.14,
      endProgress: 0.32,
      phase: 'build',
      waves: [
        wave(3000, 'bomber', 'pincer', 2, 3),
        wave(11000, 'fighter', 'staircase', 3, 0),
        wave(18000, 'sleeper', 'column', 1, 2),
      ],
      enemyFocus: [{ type: 'scout', weight: 1 }],
      encounterSizeOverride: { min: 1, max: 1 },
      spawnRateMultiplier: 0.65,
      asteroidInterval: 10000,
      hazardEvents: [
        {
          type: 'solar-flare',
          cadenceMs: 6000,
          durationMs: 15000,
          intensity: 0.55,
        },
      ],
      musicIntensity: 0.62,
      visualModifiers: {
        atmosphereAlpha: 1.02,
        driftScale: 1.04,
        landmarkAlpha: 1.02,
        hazardResponseScale: 1.12,
      },
      tensionArc: 'gradualBuild',
      tension: 0.58,
    },
    {
      id: 'lattice-cover-switchbacks', // Keel Trench
      startProgress: 0.32,
      endProgress: 0.5,
      phase: 'hazard',
      waves: [
        wave(3000, 'sleeper', 'staircase', 3, 2),
        wave(11000, 'scout', 'echelon', 4, 6),
        wave(16000, 'courier', 'column', 1, 3),
      ],
      enemyFocus: [{ type: 'scout', weight: 1 }],
      encounterSizeOverride: { min: 1, max: 1 },
      spawnRateMultiplier: 0.65,
      asteroidInterval: 10000,
      signatureWaves: [
        {
          id: 'cover-exit-pair',
          triggerProgress: 0.5,
          enemies: [
            { type: 'fighter', lane: 'left' },
            { type: 'fighter', lane: 'right' },
          ],
        },
      ],
      recoveryDrops: [
        {
          id: 'switchback-relief-health',
          triggerProgress: 0.72,
          type: 'health',
          lane: 'center',
        },
      ],
      hazardEvents: [
        {
          type: 'laser-lattice',
          cadenceMs: 4500,
          durationMs: 10000,
          intensity: 0.5,
        },
        {
          type: 'rock-corridor',
          // The two lattice sweeps expire before the first cover can spawn.
          cadenceMs: 14000,
          durationMs: 18000,
          corridorWidth: 220,
          laneCount: 2,
          damage: 1,
          intensity: 0.45,
          blocksEnemyProjectiles: true,
          coverHp: 3,
          coverIndestructible: false,
        },
      ],
      musicIntensity: 0.74,
      visualModifiers: {
        atmosphereAlpha: 1.07,
        driftScale: 1.06,
        landmarkAlpha: 1.08,
        hazardResponseScale: 1.18,
      },
      tensionArc: 'waves',
      tension: 0.7,
    },
    {
      id: 'bulwark-siege-peak', // Junkyard Kings
      startProgress: 0.5,
      endProgress: 0.68,
      phase: 'climax',
      waves: [
        wave(3000, 'fighter', 'vee', 3, 3),
        wave(11000, 'gunship', 'pincer', 3, 3, {
          midBossBeat: true,
          aceCount: 1,
        }),
        wave(19000, 'sleeper', 'pincer', 2, 3),
      ],
      signatureWaves: [
        {
          id: 'shelter-crossfire',
          triggerProgress: 0.35,
          enemies: [
            { type: 'gunship', lane: 'center', ace: true },
            { type: 'bomber', lane: 'left' },
            { type: 'bomber', lane: 'right' },
          ],
        },
      ],
      encounterSizeOverride: { min: 2, max: 3 },
      spawnRateMultiplier: 1.15,
      hazardEvents: [
        { type: 'solar-flare', cadenceMs: 6500, durationMs: 14000, intensity: 0.5 },
        { type: 'laser-lattice', cadenceMs: 7000, durationMs: 14000, intensity: 0.48 },
        { type: 'debris-surge', cadenceMs: 8200, durationMs: 14000, intensity: 0.5 },
      ],
      musicIntensity: 0.9,
      visualModifiers: {
        atmosphereAlpha: 1.12,
        driftScale: 1.08,
        landmarkAlpha: 1.12,
        hazardResponseScale: 1.22,
      },
      tensionArc: 'buildRelease',
      tension: 0.84,
    },
    {
      id: 'bulwark-threshold', // Bulwark Threshold
      startProgress: 0.68,
      endProgress: 0.742,
      phase: 'boss-approach',
      enemyFocus: [{ type: 'scout', weight: 1 }],
      encounterSizeOverride: { min: 1, max: 1 },
      spawnRateMultiplier: 0.45,
      asteroidInterval: 5000,
      recoveryDrops: [
        {
          id: 'pre-bulwark-shield',
          triggerProgress: 0.02,
          type: 'shield',
          lane: 'center',
        },
      ],
      musicIntensity: 0.82,
      visualModifiers: {
        atmosphereAlpha: 0.9,
        driftScale: 0.9,
        landmarkAlpha: 1.06,
      },
      tensionArc: 'constant',
      tension: 0.5,
    },
  ],
  music: createScore({
    palette: 'debris',
    rootHz: 82.41,
    stage: {
      gain: 0.84,
      tempo: 92,
      mode: 'dorian',
      chords: [1, 7, 4, 1, 3, 1, 4, 7],
      bass: [0, null, null, null, 7, null, null, 12],
      pulse: [
        [0, null, 7, null, 14, null, 12, 7],
        [3, null, null, 7, 10, 12],
      ],
      lead: [
        [-5, null, null, null, 0],
        [null, -2, null, null, 2],
        [5, null, null, 3, null, 0],
        [],
        [3, null, null, null, 7],
        [null, 5, null, null, 3, 2],
        [0, null, 5, null, null, 9],
        [7, null, null, 2],
      ],
    },
    boss: {
      gain: 0.72,
      tempo: 108,
      mode: 'phrygian',
      chords: [1, 4, 7, 1, 2, 1, 6, 7],
      bass: [0, null, 0, null, 12, null, 7, 0],
      pulse: [
        [0, 7, null, 12, 7, 3, null, 7],
        [0, null, 3, 7, null, 10, 12, 13],
      ],
      lead: [
        [-5, null, 0, null, 3, null, 7],
        [5, null, null, 0, null, 1],
        [-2, null, null, -5, 1],
        [0, null, null, 3],
        [1, null, 5, null, 8, 7],
        [3, null, 0, null, -5],
        [null, -4, 0, null, 3, 7],
        [5, null, 1, null, -2],
      ],
    },
  }),
};
