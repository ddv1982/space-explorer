import { wave } from '../wave.ts';
import type { LevelConfig } from '../types';
import { createScore } from '../music/score.ts';

export const ASTEROID_BELT_ALPHA_LEVEL: LevelConfig = {
  name: 'Aurora Threshold',
  planetName: 'Lumen Gate',
  bgColor: '#040d14',
  accentColor: 0x6af6d8,
  planetPalette: [0x2f8f7a, 0x9ff5e2],
  enemies: [
    { type: 'scout', weight: 60 },
    { type: 'fighter', weight: 25 },
    { type: 'diver', weight: 15 },
  ],
  encounterSize: { min: 1, max: 2 },
  spawnRateMultiplier: 1.0,
  levelDistance: 11000,
  terrain: 'aurora',
  boss: null,
  bossTriggerProgress: 0.82,
  asteroidInterval: 4700,
  sections: [
    {
      id: 'slipstream-entry', // First Light
      startProgress: 0,
      endProgress: 0.2,
      phase: 'intro',
      waves: [wave(4200, 'scout', 'crescent', 5, 3)],
      enemyFocus: [{ type: 'scout', weight: 1 }],
      encounterSizeOverride: { min: 1, max: 1 },
      spawnRateMultiplier: 0.6,
      musicIntensity: 0.26,
      tensionArc: 'constant',
      tension: 0.22,
    },
    {
      id: 'slipstream-debris-ribbon', // Ice Shelf
      startProgress: 0.2,
      endProgress: 0.44,
      phase: 'build',
      waves: [
        wave(2000, 'scout', 'staircase', 4, 0),
        wave(10000, 'diver', 'vee', 3, 3, {
          bonusOnClearMs: 4200,
          bonusWave: { type: 'scout', count: 3 },
        }),
      ],
      asteroidInterval: 3800,
      hazardEvents: [{ type: 'debris-surge', cadenceMs: 2350, intensity: 0.33 }],
      musicIntensity: 0.46,
      tensionArc: 'gradualBuild',
      tension: 0.4,
    },
    {
      id: 'slipstream-prism-cross', // Sunward Drift
      startProgress: 0.44,
      endProgress: 0.64,
      phase: 'hazard',
      waves: [wave(3000, 'fighter', 'pincer', 2, 3), wave(10000, 'scout', 'braid', 4, 3)],
      encounterSizeOverride: { min: 2, max: 2 },
      hazardEvents: [{ type: 'ring-crossfire', cadenceMs: 2000, intensity: 0.44 }],
      recoveryDrops: [
        {
          id: 'l1-health-mid',
          triggerProgress: 0.5,
          type: 'health',
          lane: 'center',
        },
      ],
      musicIntensity: 0.6,
      tensionArc: 'waves',
      tension: 0.58,
    },
    {
      id: 'slipstream-canyon-lite', // Ring Skim
      startProgress: 0.64,
      endProgress: 0.84,
      phase: 'climax',
      waves: [
        wave(2000, 'diver', 'staircase', 3, 6),
        wave(8000, 'scout', 'crescent', 5, 3),
        wave(12000, 'courier', 'column', 1, 1),
      ],
      spawnRateMultiplier: 1.14,
      musicIntensity: 0.72,
      tensionArc: 'buildRelease',
      tension: 0.7,
    },
    {
      id: 'slipstream-release', // Quiet Orbit
      startProgress: 0.84,
      endProgress: 1,
      phase: 'intro',
      waves: [wave(3000, 'scout', 'echelon', 3, 6)],
      enemyFocus: [{ type: 'scout', weight: 1 }],
      encounterSizeOverride: { min: 1, max: 1 },
      spawnRateMultiplier: 0.5,
      asteroidInterval: 5600,
      musicIntensity: 0.34,
      tensionArc: 'constant',
      tension: 0.18,
    },
  ],
  music: createScore({
    palette: 'dawn',
    rootHz: 110,
    stage: {
      tempo: 90,
      mode: 'ionian',
      chords: [1, 5, 6, 4, 4, 2, 5, 1],
      bass: [0, null, null, 12, null, null, 7],
      pulse: [
        [0, null, 7, 14, null, 12, 7],
        [4, 7, null, 12, 14, null, 7, 4],
      ],
      lead: [
        [-5, null, null, 2, 4],
        [null, null, null, -1, null, 0],
        [null, 4, null, null, 2, null, 0],
        [-5],
        [-7, null, null, 0, 4],
        [null, null, 7, null, null, 9],
        [7, null, null, 2, null, -1],
        [0, null, null, null, -5],
      ],
    },
    boss: {
      tempo: 106,
      mode: 'mixolydian',
      chords: [1, 7, 4, 5, 1, 4, 7, 5],
      bass: [0, null, 0, 12, null, 7, 0],
      pulse: [
        [0, 7, 12, null, 10, 7, null, 4],
        [0, null, 12, 7, 14, 12, 7],
      ],
      lead: [
        [-5, null, 2, 4, null, 7],
        [null, 5, 4, null, 2],
        [0, null, null, -2, 0, null, 4],
        [2],
        [7, null, 4, 2, null, 0],
        [null, 5, null, 4, 0],
        [-2, null, 2, null, 5, 4],
        [2, null, null, -5],
      ],
    },
  }),
};
