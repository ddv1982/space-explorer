import type { BossShotPattern, LevelConfig } from '../types';
import { arpeggiatorPatterns, bassPatterns } from '../music';
import { createSignatureMusic } from './reimaginedMusic';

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
  colorGrade: { brightness: 0.08, contrast: 1.1, saturation: 1.0 },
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
  hasBoss: true,
  boss: {
    name: 'Pyre Herald',
    maxHp: 335,
    parSeconds: 45,
    // The first boss keeps its pace however long the fight runs.
    escalatesPastPar: false,
    phaseChangePauseMs: 260,
    // The first boss teaches reading a volley: two attacks per phase, slow shots and long gaps,
    // nothing that needs a gun pick.
    phases: [
      {
        // Kindling: a slow patrol that rains embers straight down, then lets them drift with it.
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
      summary: 'Two curling flights of swarms ride the leading edge of the storm.',
      waves: [
        {
          id: 's3-1-1-swarm',
          atMs: 3000,
          type: 'swarm',
          formation: 'crescent',
          count: 7,
          lane: 3,
          telegraph: 'warning',
        },
        { id: 's3-1-2-swarm', atMs: 10000, type: 'swarm', formation: 'braid', count: 6, lane: 3, telegraph: 'warning' },
      ],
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
      summary: 'Sowers lay a moving seam. A pair of fighters tries to pin the pilot against it.',
      waves: [
        { id: 's3-2-1-sower', atMs: 1800, type: 'sower', formation: 'column', count: 1, lane: 4, telegraph: 'warning' },
        {
          id: 's3-2-2-fighter',
          atMs: 8000,
          type: 'fighter',
          formation: 'pincer',
          count: 2,
          lane: 3,
          telegraph: 'warning',
        },
        {
          id: 's3-2-3-diver',
          atMs: 15000,
          type: 'diver',
          formation: 'echelon',
          count: 3,
          lane: 0,
          telegraph: 'warning',
        },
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
      summary: 'A supply ship threads two eruptions as a swarm coils around it.',
      waves: [
        { id: 's3-3-1-swarm', atMs: 3000, type: 'swarm', formation: 'ring', count: 6, lane: 2, telegraph: 'warning' },
        {
          id: 's3-3-2-courier',
          atMs: 10000,
          type: 'courier',
          formation: 'column',
          count: 1,
          lane: 5,
          telegraph: 'warning',
        },
        {
          id: 's3-3-3-fighter',
          atMs: 15000,
          type: 'fighter',
          formation: 'vee',
          count: 3,
          lane: 3,
          telegraph: 'warning',
        },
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
      summary: 'Gunships change shoulders after each salvo while swarm scouts descend.',
      waves: [
        {
          id: 's3-4-1-gunship',
          atMs: 3000,
          type: 'gunship',
          formation: 'pincer',
          count: 2,
          lane: 3,
          telegraph: 'warning',
          midBossBeat: true,
        },
        {
          id: 's3-4-2-swarm',
          atMs: 11000,
          type: 'swarm',
          formation: 'staircase',
          count: 5,
          lane: 6,
          telegraph: 'warning',
        },
      ],
      spawnRateMultiplier: 1.58,
      asteroidInterval: 3200,
      hazardEvents: [{ type: 'energy-storm', cadenceMs: 2100, intensity: 0.6 }],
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
      summary:
        'Track the center shield and following health drop while clearing single scouts before the Herald arrives.',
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
  music: createSignatureMusic({
    palette: 'ember',
    tempo: 108,
    rootHz: 98,
    bassPattern: bassPatterns.drivingPulseBass,
    pulsePattern: arpeggiatorPatterns.drivingPulse,
    leadPattern: arpeggiatorPatterns.forwardMomentum,
    bossBassPattern: bassPatterns.aggressiveBass,
    bossPulsePattern: arpeggiatorPatterns.martialStomp,
    bossLeadPattern: arpeggiatorPatterns.aggressiveAttack,
    intent: {
      deterministicSeed: 'ember-monsoon-pyre-front',
      timeSignature: { beatsPerBar: 4, beatUnit: 4 },
      stage: {
        mode: 'dorian',
        energyProfile: { baseline: 0.44, peak: 0.82, curve: 'build' },
        harmony: {
          steps: [
            { degree: 1, barsDuration: 1, quality: 'minor' },
            { degree: 4, barsDuration: 1, quality: 'major' },
            { degree: 7, barsDuration: 1, quality: 'major' },
            { degree: 1, barsDuration: 1, quality: 'minor' },
          ],
        },
      },
      boss: {
        mode: 'aeolian',
        energyProfile: { baseline: 0.66, peak: 0.92, curve: 'surge' },
        harmony: {
          steps: [
            { degree: 1, barsDuration: 1, quality: 'minor' },
            { degree: 6, barsDuration: 1, quality: 'major' },
            { degree: 3, barsDuration: 1, quality: 'major' },
            { degree: 7, barsDuration: 1, quality: 'major' },
          ],
        },
      },
    },
  }),
};
