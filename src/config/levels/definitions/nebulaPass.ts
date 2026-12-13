import { wave } from '../wave.ts';
import type { LevelConfig } from '../types';
import { createScore } from '../music/score.ts';

export const NEBULA_PASS_LEVEL: LevelConfig = {
  name: 'Tideglass Shallows',
  planetName: 'Mira Shoal',
  bgColor: '#031018',
  accentColor: 0x6ed8ff,
  planetPalette: [0x2a7fa8, 0xa8ecff],
  enemies: [
    { type: 'scout', weight: 30 },
    { type: 'diver', weight: 25 },
    { type: 'dodger', weight: 20 },
    { type: 'swarm', weight: 25 },
  ],
  encounterSize: { min: 1, max: 2 },
  spawnRateMultiplier: 1.15,
  levelDistance: 12500,
  terrain: 'ice',
  boss: null,
  bossTriggerProgress: 0.84,
  asteroidInterval: 4300,
  sections: [
    {
      id: 'reef-hush', // Low Tide
      startProgress: 0,
      endProgress: 0.16,
      phase: 'intro',
      waves: [wave(3000, 'scout', 'braid', 6, 3), wave(10000, 'diver', 'column', 2, 4)],
      enemyFocus: [
        { type: 'scout', weight: 3 },
        { type: 'diver', weight: 1 },
      ],
      musicIntensity: 0.36,
      visualModifiers: {
        atmosphereAlpha: 0.92,
        driftScale: 0.94,
        landmarkAlpha: 0.86,
      },
      tensionArc: 'constant',
      tension: 0.3,
    },
    {
      id: 'reef-blinks', // Undertow
      startProgress: 0.16,
      endProgress: 0.36,
      phase: 'build',
      waves: [
        wave(8200, 'dodger', 'pincer', 2, 3, {
          telegraph: 'wormhole',
        }),
        wave(13000, 'scout', 'staircase', 4, 0),
      ],
      enemyFocus: [{ type: 'scout', weight: 1 }],
      encounterSizeOverride: { min: 1, max: 1 },
      hazardEvents: [
        {
          type: 'wormhole-spawn',
          cadenceMs: 3600,
          intensity: 0.4,
          enemyTypes: ['scout'],
        },
      ],
      spawnRateMultiplier: 1.24,
      musicIntensity: 0.56,
      visualModifiers: {
        atmosphereAlpha: 1.02,
        driftScale: 1.04,
        landmarkAlpha: 0.96,
        hazardResponseScale: 1.08,
      },
      tensionArc: 'gradualBuild',
      tension: 0.48,
    },
    {
      id: 'reef-riptide-ambush', // Rip Current
      startProgress: 0.36,
      endProgress: 0.58,
      phase: 'hazard',
      waves: [
        wave(1800, 'diver', 'line', 3, 3),
        wave(9000, 'swarm', 'ring', 5, 4),
        wave(15000, 'scout', 'crescent', 5, 3, {
          bonusOnClearMs: 4200,
          bonusWave: { type: 'scout', count: 3 },
        }),
      ],
      asteroidInterval: 3600,
      hazardEvents: [{ type: 'nebula-ambush', cadenceMs: 2600, intensity: 0.45 }],
      recoveryDrops: [
        {
          id: 'l2-health-mid',
          triggerProgress: 0.5,
          type: 'health',
          lane: 'center',
        },
      ],
      musicIntensity: 0.71,
      visualModifiers: {
        atmosphereAlpha: 1.06,
        driftScale: 1.05,
        landmarkAlpha: 1.02,
        hazardResponseScale: 1.12,
      },
      tensionArc: 'waves',
      tension: 0.64,
    },
    {
      id: 'reef-prism-cut', // Refraction
      startProgress: 0.58,
      endProgress: 0.82,
      phase: 'climax',
      waves: [
        wave(3200, 'diver', 'staircase', 4, 1, {
          telegraph: 'wormhole',
        }),
        wave(10600, 'diver', 'staircase', 4, 5, {
          telegraph: 'wormhole',
        }),
        wave(17000, 'courier', 'column', 1, 3),
      ],
      encounterSizeOverride: { min: 2, max: 2 },
      spawnRateMultiplier: 1.31,
      hazardEvents: [
        {
          type: 'wormhole-spawn',
          cadenceMs: 2600,
          intensity: 0.5,
          enemyTypes: ['scout', 'diver', 'dodger'],
        },
      ],
      musicIntensity: 0.84,
      visualModifiers: {
        atmosphereAlpha: 1.1,
        driftScale: 1.08,
        landmarkAlpha: 1.08,
        hazardResponseScale: 1.18,
      },
      tensionArc: 'buildRelease',
      tension: 0.76,
    },
    {
      id: 'reef-clearline', // The Other Ship
      startProgress: 0.82,
      endProgress: 1,
      phase: 'intro',
      waves: [wave(2000, 'scout', 'pincer', 2, 3), wave(7500, 'rival', 'column', 1, 3)],
      spawnRateMultiplier: 0.84,
      asteroidInterval: 5100,
      musicIntensity: 0.34,
      visualModifiers: {
        atmosphereAlpha: 0.9,
        driftScale: 0.92,
        landmarkAlpha: 0.8,
      },
      tensionArc: 'constant',
      tension: 0.24,
    },
  ],
  music: createScore({
    palette: 'tide',
    rootHz: 98,
    stage: {
      tempo: 94,
      mode: 'lydian',
      chords: [1, 2, 5, 1, 3, 2, 5, 1],
      bass: [0, null, null, 7, null, 12],
      pulse: [
        [0, 7, null, 14, 12, 7, null],
        [4, null, 7, 12, null, 19, 14],
      ],
      lead: [
        [2, null, 4, 6, null, 7],
        [null, null, 4, null, null, 2],
        [-5, null, null, 2],
        [null, 0],
        [4, null, null, 7, null, 11],
        [9, null, 6, null, null, 4],
        [2, null, null, -1, null, 2],
        [0],
      ],
    },
    boss: {
      tempo: 111,
      mode: 'phrygian',
      chords: [1, 2, 7, 1, 4, 2, 7, 1],
      bass: [0, null, 12, 0, null, 7, 0],
      pulse: [
        [0, 1, 7, 12, 7, null, 13],
        [12, null, 7, 3, 0, 7, 12],
      ],
      lead: [
        [1, null, 3, 7, null, 8],
        [7, null, 3, 1],
        [null, -2, 1, null, 5],
        [3, null, null, 0],
        [5, null, 7, 8, null, 7],
        [null, 5, null, 1, 0],
        [-2, null, -5, 1, null, -2],
        [0],
      ],
    },
    meter: { beatsPerBar: 7, beatUnit: 8 },
  }),
};
