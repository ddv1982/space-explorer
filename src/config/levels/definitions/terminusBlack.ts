import type { BossMovementConfig, BossShotPattern, LevelConfig } from '../types';
import { arpeggiatorPatterns, bassPatterns } from '../music';
import { createSignatureMusic } from './reimaginedMusic';

/** Its signature fan: leans with the patrol on every other volley, so consecutive fans interleave. */
const OMEGA_FANS: BossShotPattern = {
  kind: 'arc',
  shots: 8,
  arcDegrees: 36,
  speed: 1,
  originY: 30,
  lean: 6,
  leanEveryOther: true,
};
/** Two rings turning against each other, the maelstrom hull's answer to the fans. */
const OMEGA_VORTEX: BossShotPattern = {
  kind: 'spiral',
  shots: 6,
  degreesPerSecond: 220,
  speed: 1,
  originY: 30,
  mirrored: true,
};
const OMEGA_PATROL: BossMovementConfig = { kind: 'patrol', speed: 90, edgePadding: 60 };

export const TERMINUS_BLACK_LEVEL: LevelConfig = {
  name: 'Eventide Engine',
  planetName: 'Omega Spire',
  bgColor: '#04060f',
  accentColor: 0x8fd3ff,
  colorGrade: { brightness: 0.05, contrast: 1.14, saturation: 1.08 },
  planetPalette: [0x2c2a8f, 0xc8e2ff],
  enemies: [
    { type: 'fighter', weight: 30 },
    { type: 'lancer', weight: 18 },
    { type: 'gunship', weight: 32 },
    { type: 'sower', weight: 20 },
  ],
  encounterSize: { min: 2, max: 3 },
  spawnRateMultiplier: 2.25,
  levelDistance: 21000,
  hasBoss: true,
  boss: {
    name: 'Omega Null',
    maxHp: 1230,
    parSeconds: 70,
    escalatesPastPar: true,
    phaseChangePauseMs: 240,
    // The final exam, like the sector that leads to it: each phase reprises a lesson from an earlier boss, and
    // the last one asks for all of them in turn. The hull switches from pressure to maelstrom at half.
    phases: [
      {
        // Pressure: interleaving fans that lean with its patrol, then a burst aimed at the player's lane.
        startsAtHull: 1,
        style: 'pressure',
        movement: OMEGA_PATROL,
        attacks: [
          { cooldownMs: 950, volley: [OMEGA_FANS] },
          { cooldownMs: 950, volley: [OMEGA_FANS] },
          { cooldownMs: 1150, volley: [{ kind: 'aimedBurst', shots: 4, intervalMs: 140, speed: 1.15, originY: 30 }] },
        ],
      },
      {
        // Siege: it shields while it charges a wall, and every other round launches a gunship guard
        // in front of the hull, which a piercing gun cuts through on its way to the boss.
        startsAtHull: 0.75,
        style: 'pressure',
        movement: OMEGA_PATROL,
        attacks: [
          {
            cooldownMs: 1200,
            shielded: true,
            volley: [{ kind: 'wall', gaps: [0.25, 0.75, 0.5], gapWidth: 120, spacing: 44, speed: 0.7, originY: 30 }],
          },
          {
            cooldownMs: 1000,
            volley: [OMEGA_FANS, { kind: 'summon', escorts: ['gunship', 'gunship'], onVolleys: 'even' }],
          },
          {
            cooldownMs: 1000,
            volley: [{ kind: 'aimedArc', shots: 5, arcDegrees: 30, speed: 1.1, originY: 30 }],
          },
        ],
      },
      {
        // Maelstrom: counter-rotating rings from its patrol, then it drops low on one flank and burns
        // a beam straight down. Beside the beam, close under the hull, is the place to be for a short gun.
        startsAtHull: 0.5,
        style: 'maelstrom',
        movement: OMEGA_PATROL,
        attacks: [
          { cooldownMs: 900, volley: [OMEGA_VORTEX] },
          { cooldownMs: 600, volley: [OMEGA_VORTEX] },
          {
            cooldownMs: 1100,
            anchor: { x: 0.7, y: 140 },
            volley: [{ kind: 'beam', width: 40, telegraphMs: 700, activeMs: 700, originY: 30 }],
          },
        ],
      },
      {
        // Null: it hunts the player's lane with everything it has taught, one lesson per volley, so
        // each still reads on its own: a beam inside sparse rings, an aimed burst, a shielded wall.
        startsAtHull: 0.25,
        style: 'maelstrom',
        movement: { kind: 'pursuit', speed: 70, edgePadding: 60 },
        attacks: [
          {
            cooldownMs: 1200,
            volley: [
              { kind: 'beam', width: 36, telegraphMs: 650, activeMs: 750, originY: 30 },
              { kind: 'spiral', shots: 5, degreesPerSecond: 90, speed: 0.85, originY: 30, mirrored: true },
            ],
          },
          { cooldownMs: 1000, volley: [{ kind: 'aimedBurst', shots: 5, intervalMs: 120, speed: 1.15, originY: 30 }] },
          {
            cooldownMs: 1300,
            shielded: true,
            volley: [{ kind: 'wall', gaps: [0.3, 0.7], gapWidth: 120, spacing: 44, speed: 0.75, originY: 30 }],
          },
        ],
      },
    ],
  },
  bossAddWaves: true,
  lastLifeHelperWing: {
    shipCount: 2,
    helperLives: 2,
    hpScaleFromPlayer: 0.5,
    fireRateMs: 240,
    respawnDelayMs: 720,
    spacing: 34,
    followOffsetY: 18,
  },
  bossTriggerProgress: 0.695,
  asteroidInterval: 2900,
  sections: [
    {
      id: 'eventide-hush', // Gravity Lens
      startProgress: 0,
      endProgress: 0.1,
      phase: 'intro',
      summary: 'Fighters appear from opposite sides of the warped horizon.',
      waves: [
        {
          id: 's10-1-1-fighter',
          atMs: 2000,
          type: 'fighter',
          formation: 'pincer',
          count: 2,
          lane: 3,
          telegraph: 'wormhole',
        },
        {
          id: 's10-1-2-fighter',
          atMs: 9000,
          type: 'fighter',
          formation: 'staircase',
          count: 3,
          lane: 0,
          telegraph: 'wormhole',
        },
      ],
      hazardEvents: [
        {
          type: 'wormhole-spawn',
          cadenceMs: 4000,
          intensity: 0.42,
          enemyTypes: ['fighter', 'lancer'],
        },
      ],
      musicIntensity: 0.4,
      tensionArc: 'constant',
      tension: 0.5,
    },
    {
      id: 'eventide-minefield', // Accretion
      startProgress: 0.1,
      endProgress: 0.22,
      phase: 'build',
      summary: 'Sowers drift across the debris belt as fighters hunt the gaps.',
      waves: [
        {
          id: 's10-2-1-sower',
          atMs: 2000,
          type: 'sower',
          formation: 'pincer',
          count: 2,
          lane: 3,
          telegraph: 'warning',
        },
        {
          id: 's10-2-2-fighter',
          atMs: 10000,
          type: 'fighter',
          formation: 'braid',
          count: 4,
          lane: 3,
          telegraph: 'warning',
        },
      ],
      hazardEvents: [
        {
          type: 'minefield',
          cadenceMs: 3200,
          intensity: 0.5,
        },
      ],
      signatureWaves: [
        {
          id: 'minefield-lane-read',
          triggerProgress: 0.5,
          enemies: [
            { type: 'sower', lane: 'center' },
            { type: 'fighter', lane: 'left' },
            { type: 'fighter', lane: 'right' },
          ],
        },
      ],
      musicIntensity: 0.58,
      visualModifiers: {
        atmosphereAlpha: 1.02,
        driftScale: 1.08,
        landmarkAlpha: 1.06,
        hazardResponseScale: 1.22,
      },
      tensionArc: 'gradualBuild',
      tension: 0.62,
    },
    {
      id: 'eventide-flare', // Polar Jets
      startProgress: 0.22,
      endProgress: 0.34,
      phase: 'build',
      summary: 'The last courier tries to outrun the stellar flare.',
      waves: [
        {
          id: 's10-3-1-gunship',
          atMs: 3000,
          type: 'gunship',
          formation: 'line',
          count: 2,
          lane: 3,
          telegraph: 'warning',
        },
        {
          id: 's10-3-2-courier',
          atMs: 9000,
          type: 'courier',
          formation: 'column',
          count: 1,
          lane: 4,
          telegraph: 'warning',
        },
        {
          id: 's10-3-3-scout',
          atMs: 13000,
          type: 'scout',
          formation: 'crescent',
          count: 5,
          lane: 3,
          telegraph: 'warning',
        },
      ],
      hazardEvents: [
        {
          type: 'solar-flare',
          cadenceMs: 3600,
          intensity: 0.5,
        },
      ],
      recoveryDrops: [
        {
          id: 'flare-relief',
          triggerProgress: 0.8,
          type: 'shield',
          lane: 'center',
        },
      ],
      musicIntensity: 0.7,
      visualModifiers: {
        atmosphereAlpha: 1.06,
        driftScale: 1.1,
        landmarkAlpha: 1.08,
        hazardResponseScale: 1.24,
      },
      tensionArc: 'gradualBuild',
      tension: 0.7,
    },
    {
      id: 'eventide-lattice', // Einstein Cross
      startProgress: 0.34,
      endProgress: 0.45,
      phase: 'hazard',
      summary: 'Two mirrored ships emerge inside the shifting lattice.',
      waves: [
        {
          id: 's10-4-1-lancer',
          atMs: 2000,
          type: 'lancer',
          formation: 'line',
          count: 2,
          lane: 3,
          telegraph: 'warning',
        },
        {
          id: 's10-4-2-rival',
          atMs: 10500,
          type: 'rival',
          formation: 'pincer',
          count: 2,
          lane: 3,
          telegraph: 'warning',
        },
      ],
      hazardEvents: [
        {
          type: 'laser-lattice',
          cadenceMs: 3400,
          intensity: 0.55,
        },
      ],
      signatureWaves: [
        {
          id: 'lattice-route-check',
          triggerProgress: 0.45,
          enemies: [
            { type: 'lancer', lane: 'left' },
            { type: 'gunship', lane: 'right' },
          ],
        },
      ],
      musicIntensity: 0.82,
      visualModifiers: {
        atmosphereAlpha: 1.1,
        driftScale: 1.12,
        landmarkAlpha: 1.12,
        hazardResponseScale: 1.28,
      },
      tensionArc: 'waves',
      tension: 0.8,
    },
    {
      id: 'eventide-corridor', // The Plunge
      startProgress: 0.45,
      endProgress: 0.55,
      phase: 'hazard',
      summary: 'The escort closes around the safe route through the falling rock.',
      waves: [
        {
          id: 's10-5-1-fighter',
          atMs: 2000,
          type: 'fighter',
          formation: 'pincer',
          count: 3,
          lane: 3,
          telegraph: 'warning',
        },
        {
          id: 's10-5-2-scout',
          atMs: 8500,
          type: 'scout',
          formation: 'staircase',
          count: 5,
          lane: 6,
          telegraph: 'warning',
        },
      ],
      hazardEvents: [
        {
          type: 'rock-corridor',
          cadenceMs: 3000,
          corridorWidth: 190,
          laneCount: 2,
          damage: 1,
          intensity: 0.55,
          blocksEnemyProjectiles: true,
          coverHp: 4,
          coverIndestructible: false,
        },
      ],
      musicIntensity: 0.88,
      visualModifiers: {
        atmosphereAlpha: 1.14,
        driftScale: 1.14,
        landmarkAlpha: 1.16,
        hazardResponseScale: 1.3,
      },
      tensionArc: 'waves',
      tension: 0.86,
    },
    {
      id: 'eventide-convergence', // Point of No Return
      startProgress: 0.55,
      endProgress: 0.64,
      phase: 'climax',
      summary: 'Flankers and an elite guard close the last stretch of open sky.',
      waves: [
        {
          id: 's10-6-1-gunship',
          atMs: 1800,
          type: 'gunship',
          formation: 'pincer',
          count: 2,
          lane: 3,
          telegraph: 'warning',
        },
        {
          id: 's10-6-2-gunship',
          atMs: 7500,
          type: 'gunship',
          formation: 'vee',
          count: 3,
          lane: 3,
          telegraph: 'warning',
          midBossBeat: true,
          aceCount: 1,
        },
      ],
      spawnRateMultiplier: 2.3,
      encounterSizeOverride: { min: 2, max: 3 },
      hazardEvents: [
        { type: 'gravity-well', cadenceMs: 3800, intensity: 0.5 },
        { type: 'energy-storm', cadenceMs: 4800, intensity: 0.45 },
        { type: 'ring-crossfire', cadenceMs: 5800, intensity: 0.5 },
        { type: 'debris-surge', cadenceMs: 6800, intensity: 0.4 },
      ],
      signatureWaves: [
        {
          id: 'convergence-final-read',
          triggerProgress: 0.36,
          enemies: [
            { type: 'gunship', lane: 'left', ace: true },
            { type: 'fighter', lane: 'center' },
            { type: 'gunship', lane: 'right', ace: true },
          ],
        },
      ],
      musicIntensity: 0.97,
      visualModifiers: {
        atmosphereAlpha: 1.18,
        driftScale: 1.16,
        landmarkAlpha: 1.18,
        hazardResponseScale: 1.34,
      },
      tensionArc: 'buildRelease',
      tension: 0.96,
    },
    {
      id: 'eventide-axis', // Still Centre
      startProgress: 0.64,
      endProgress: 0.695,
      phase: 'boss-approach',
      summary: 'The last fighters break rank before Omega Null arrives.',
      waves: [
        {
          id: 's10-7-1-fighter',
          atMs: 600,
          type: 'fighter',
          formation: 'pincer',
          count: 2,
          lane: 3,
          telegraph: 'warning',
        },
      ],
      enemyFocus: [{ type: 'scout', weight: 1 }],
      encounterSizeOverride: { min: 1, max: 1 },
      spawnRateMultiplier: 0.45,
      asteroidInterval: 4800,
      recoveryDrops: [
        {
          id: 'omega-breath',
          triggerProgress: 0.02,
          type: 'health',
          lane: 'center',
        },
      ],
      musicIntensity: 0.88,
      visualModifiers: {
        atmosphereAlpha: 0.88,
        driftScale: 0.86,
        landmarkAlpha: 1.2,
        hazardResponseScale: 0.92,
      },
      tensionArc: 'constant',
      tension: 0.6,
    },
  ],
  music: createSignatureMusic({
    palette: 'finale',
    tempo: 126,
    rootHz: 65.41,
    bassPattern: bassPatterns.voidStalker,
    pulsePattern: arpeggiatorPatterns.cosmicVastness,
    leadPattern: arpeggiatorPatterns.voidBeacon,
    bossBassPattern: bassPatterns.finalBossOstinato,
    bossPulsePattern: arpeggiatorPatterns.darkChromatic,
    bossLeadPattern: arpeggiatorPatterns.tensionMaximum,
    bossTempo: 128,
    bossGain: 1.1,
    intent: {
      deterministicSeed: 'eventide-engine-omega-null',
      timeSignature: { beatsPerBar: 4, beatUnit: 4 },
      stage: {
        mode: 'aeolian',
        energyProfile: { baseline: 0.62, peak: 0.99, curve: 'build' },
        harmony: {
          steps: [
            { degree: 1, barsDuration: 1, quality: 'minor' },
            { degree: 6, barsDuration: 1, quality: 'major' },
            { degree: 3, barsDuration: 1, quality: 'major' },
            { degree: 7, barsDuration: 1, quality: 'major' },
          ],
        },
      },
      boss: {
        mode: 'ultralocrian',
        energyProfile: { baseline: 0.84, peak: 1, curve: 'surge' },
        harmony: {
          steps: [
            { degree: 1, barsDuration: 1, quality: 'diminished' },
            { degree: 2, barsDuration: 1, quality: 'minor' },
            { degree: 5, barsDuration: 1, quality: 'diminished' },
            { degree: 1, barsDuration: 1, quality: 'diminished' },
          ],
        },
      },
    },
  }),
};
