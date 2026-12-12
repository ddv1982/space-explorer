import type { BossMovementConfig, BossShotPattern, LevelConfig } from '../types';
import { arpeggiatorPatterns, bassPatterns } from '../music';
import { createSignatureMusic } from './reimaginedMusic';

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
  colorGrade: { brightness: 0.06, contrast: 1.14, saturation: 0.95 },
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
  hasBoss: true,
  boss: {
    name: 'Bastion Bulwark',
    maxHp: 460,
    parSeconds: 60,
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
      summary: 'A broad patrol pours out of the wreckage, followed by a salvage runner.',
      waves: [
        {
          id: 's6-1-1-scout',
          atMs: 2000,
          type: 'scout',
          formation: 'crescent',
          count: 6,
          lane: 3,
          telegraph: 'warning',
        },
        {
          id: 's6-1-2-fighter',
          atMs: 8000,
          type: 'fighter',
          formation: 'pincer',
          count: 2,
          lane: 3,
          telegraph: 'warning',
        },
        {
          id: 's6-1-3-courier',
          atMs: 13000,
          type: 'courier',
          formation: 'column',
          count: 1,
          lane: 2,
          telegraph: 'warning',
        },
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
      summary: 'Bombers drift onto your heading as the first flares light up the derelicts.',
      waves: [
        {
          id: 's6-2-1-bomber',
          atMs: 3000,
          type: 'bomber',
          formation: 'pincer',
          count: 2,
          lane: 3,
          telegraph: 'warning',
        },
        {
          id: 's6-2-2-fighter',
          atMs: 11000,
          type: 'fighter',
          formation: 'staircase',
          count: 3,
          lane: 0,
          telegraph: 'warning',
        },
        { id: 's6-2-3-scout', atMs: 18000, type: 'scout', formation: 'braid', count: 5, lane: 3, telegraph: 'warning' },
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
      summary: 'A gunship patrol skirts the lattice while a supply runner takes the centre.',
      waves: [
        {
          id: 's6-3-1-gunship',
          atMs: 3000,
          type: 'gunship',
          formation: 'line',
          count: 2,
          lane: 3,
          telegraph: 'warning',
        },
        {
          id: 's6-3-2-scout',
          atMs: 11000,
          type: 'scout',
          formation: 'echelon',
          count: 4,
          lane: 6,
          telegraph: 'warning',
        },
        {
          id: 's6-3-3-courier',
          atMs: 16000,
          type: 'courier',
          formation: 'column',
          count: 1,
          lane: 3,
          telegraph: 'warning',
        },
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
      summary: 'Elite escorts counter the pilot’s turn as the siege tightens.',
      waves: [
        {
          id: 's6-4-1-fighter',
          atMs: 3000,
          type: 'fighter',
          formation: 'vee',
          count: 3,
          lane: 3,
          telegraph: 'warning',
        },
        {
          id: 's6-4-2-gunship',
          atMs: 11000,
          type: 'gunship',
          formation: 'pincer',
          count: 3,
          lane: 3,
          telegraph: 'warning',
          midBossBeat: true,
          aceCount: 1,
        },
        {
          id: 's6-4-3-scout',
          atMs: 19000,
          type: 'scout',
          formation: 'crescent',
          count: 5,
          lane: 3,
          telegraph: 'warning',
        },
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
      summary: 'Follow the center shield into open space, clearing single scouts before the Bulwark arrives.',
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
  music: createSignatureMusic({
    palette: 'machine',
    tempo: 110,
    rootHz: 82.41,
    bassPattern: bassPatterns.rhythmicOstinato,
    pulsePattern: arpeggiatorPatterns.powerChordArp,
    leadPattern: arpeggiatorPatterns.delayTrail,
    bossBassPattern: bassPatterns.finalBossOstinato,
    bossPulsePattern: arpeggiatorPatterns.finalBossIntensity,
    bossLeadPattern: arpeggiatorPatterns.stalkingPursuit,
    bossTempo: 118,
    intent: {
      deterministicSeed: 'debris-gauntlet-bastion-siege',
      timeSignature: { beatsPerBar: 4, beatUnit: 4 },
      stage: {
        mode: 'dorian',
        energyProfile: { baseline: 0.52, peak: 0.93, curve: 'build' },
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
        mode: 'phrygian',
        energyProfile: { baseline: 0.74, peak: 0.98, curve: 'surge' },
        harmony: {
          steps: [
            { degree: 1, barsDuration: 1, quality: 'minor' },
            { degree: 2, barsDuration: 1, quality: 'major' },
            { degree: 7, barsDuration: 1, quality: 'minor' },
            { degree: 1, barsDuration: 1, quality: 'minor' },
          ],
        },
      },
    },
  }),
};
