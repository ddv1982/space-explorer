import type { BossMovementConfig, BossShotPattern, LevelConfig } from '../types';
import { arpeggiatorPatterns, bassPatterns } from '../music';
import { createSignatureMusic } from './reimaginedMusic';

/** Two fans from the hangar decks, each turned in so they cross below the hull. */
const ARK_BROADSIDE: readonly BossShotPattern[] = [
  { kind: 'arc', shots: 5, arcDegrees: 54, speed: 0.95, originsX: [-22], originY: 24, angle: -8 },
  { kind: 'arc', shots: 5, arcDegrees: 54, speed: 0.95, originsX: [22], originY: 24, angle: 8 },
];
/** Flak: a fan centred on the player. */
const ARK_FLAK: BossShotPattern = { kind: 'aimedArc', shots: 7, arcDegrees: 48, speed: 1.05, originY: 30 };
const ARK_PATROL: BossMovementConfig = {
  kind: 'patrol',
  speed: 58,
  edgePadding: 90,
  bob: { amplitude: 10, periodMs: 2417 },
};

export const CROWN_OF_RINGS_LEVEL: LevelConfig = {
  name: 'Eclipse Narrows',
  planetName: 'Umbral Rook',
  bgColor: '#060608',
  accentColor: 0xffe08f,
  colorGrade: { brightness: 0.05, contrast: 1.16, saturation: 0.92 },
  planetPalette: [0x3c3c48, 0xfff2c8],
  enemies: [
    { type: 'bomber', weight: 22 },
    { type: 'gunship', weight: 30 },
    { type: 'dodger', weight: 20 },
    { type: 'fighter', weight: 28 },
  ],
  encounterSize: { min: 2, max: 3 },
  spawnRateMultiplier: 2,
  levelDistance: 19500,
  hasBoss: true,
  boss: {
    name: 'Umbral Ark',
    maxHp: 1170,
    parSeconds: 62,
    escalatesPastPar: true,
    phaseChangePauseMs: 300,
    // A carrier: every phase opens with a launch, and the escorts arrive in the line between the ship
    // and the Ark. Clearing them costs time; ignoring them costs room. The broadside is its one gun.
    phases: [
      {
        // Hangar: a fighter pair, then two crossing broadsides; the crossing leaves the flanks open.
        startsAtHull: 1,
        style: 'carrier',
        movement: ARK_PATROL,
        attacks: [
          {
            cooldownMs: 1100,
            volley: [
              { kind: 'summon', escorts: ['fighter', 'fighter'] },
              { kind: 'arc', shots: 3, arcDegrees: 14, speed: 0.9, originY: 30 },
            ],
          },
          { cooldownMs: 1000, volley: ARK_BROADSIDE },
          { cooldownMs: 1000, volley: ARK_BROADSIDE },
        ],
      },
      {
        // Convoy: a gunship rides ahead of the hull, flak follows the player, and the rotary turns.
        startsAtHull: 0.66,
        style: 'carrier',
        movement: { ...ARK_PATROL, speed: 75 },
        attacks: [
          { cooldownMs: 1100, volley: [{ kind: 'summon', escorts: ['gunship'] }, ...ARK_BROADSIDE] },
          { cooldownMs: 900, volley: [ARK_FLAK] },
          { cooldownMs: 900, volley: [{ kind: 'spiral', shots: 5, degreesPerSecond: 192, speed: 1.04, originY: 30 }] },
        ],
      },
      {
        // Narrows: every launch comes with a wall, so the dodger pair is met inside the one corridor
        // left open, and the gap moves each time.
        startsAtHull: 0.33,
        style: 'carrier',
        movement: { ...ARK_PATROL, speed: 90 },
        attacks: [
          {
            cooldownMs: 1300,
            volley: [
              { kind: 'wall', gaps: [0.3, 0.7, 0.5], gapWidth: 120, spacing: 44, speed: 0.8, originY: 30 },
              { kind: 'summon', escorts: ['dodger', 'dodger'] },
            ],
          },
          { cooldownMs: 900, volley: ARK_BROADSIDE },
          { cooldownMs: 900, volley: [ARK_FLAK] },
        ],
      },
    ],
  },
  bossAddWaves: true,
  lastLifeHelperWing: {
    shipCount: 2,
    helperLives: 2,
    hpScaleFromPlayer: 0.5,
    fireRateMs: 260,
    respawnDelayMs: 780,
    spacing: 38,
    followOffsetY: 18,
  },
  bossTriggerProgress: 0.719,
  asteroidInterval: 3150,
  sections: [
    {
      id: 'eclipse-muster', // Dayside
      startProgress: 0,
      endProgress: 0.14,
      phase: 'intro',
      summary: 'A gilded escort crosses the terminator behind a moving screen.',
      waves: [
        {
          id: 's8-1-1-fighter',
          atMs: 2000,
          type: 'fighter',
          formation: 'braid',
          count: 4,
          lane: 3,
          telegraph: 'warning',
          aceCount: 1,
        },
        {
          id: 's8-1-2-dodger',
          atMs: 10000,
          type: 'dodger',
          formation: 'pincer',
          count: 2,
          lane: 3,
          telegraph: 'warning',
        },
        {
          id: 's8-1-3-courier',
          atMs: 15000,
          type: 'courier',
          formation: 'column',
          count: 1,
          lane: 4,
          telegraph: 'warning',
        },
      ],
      musicIntensity: 0.46,
      tensionArc: 'constant',
      tension: 0.46,
    },
    {
      id: 'narrows-escort', // Penumbra
      startProgress: 0.14,
      endProgress: 0.33,
      phase: 'build',
      summary: 'Bombers emerge on the edges of the rock passage. Dodger wings follow the light.',
      waves: [
        {
          id: 's8-2-1-bomber',
          atMs: 2000,
          type: 'bomber',
          formation: 'pincer',
          count: 4,
          lane: 3,
          telegraph: 'warning',
        },
        {
          id: 's8-2-2-gunship',
          atMs: 9000,
          type: 'gunship',
          formation: 'line',
          count: 2,
          lane: 3,
          telegraph: 'warning',
        },
        {
          id: 's8-2-3-courier',
          atMs: 15000,
          type: 'courier',
          formation: 'vee',
          count: 3,
          lane: 3,
          telegraph: 'warning',
        },
        {
          id: 's8-2-4-dodger',
          atMs: 21000,
          type: 'dodger',
          formation: 'pincer',
          count: 2,
          lane: 3,
          telegraph: 'warning',
        },
      ],
      hazardEvents: [
        { type: 'rock-corridor', cadenceMs: 3000, corridorWidth: 196, laneCount: 2, damage: 1, intensity: 0.5 },
        {
          type: 'ring-crossfire',
          cadenceMs: 2300,
          intensity: 0.5,
        },
      ],
      musicIntensity: 0.64,
      tensionArc: 'gradualBuild',
      tension: 0.62,
    },
    {
      id: 'shadow-crossfire', // Totality
      startProgress: 0.33,
      endProgress: 0.51,
      phase: 'hazard',
      summary: 'A second convoy crosses the eclipse in reverse under heavy escort.',
      waves: [
        {
          id: 's8-3-1-gunship',
          atMs: 2000,
          type: 'gunship',
          formation: 'pincer',
          count: 3,
          lane: 3,
          telegraph: 'warning',
        },
        {
          id: 's8-3-2-bomber',
          atMs: 9000,
          type: 'bomber',
          formation: 'staircase',
          count: 3,
          lane: 6,
          telegraph: 'warning',
        },
        {
          id: 's8-3-3-courier',
          atMs: 14000,
          type: 'courier',
          formation: 'line',
          count: 2,
          lane: 3,
          telegraph: 'warning',
        },
        {
          id: 's8-3-4-dodger',
          atMs: 19000,
          type: 'dodger',
          formation: 'braid',
          count: 4,
          lane: 3,
          telegraph: 'warning',
        },
      ],
      hazardEvents: [
        { type: 'rock-corridor', cadenceMs: 3000, corridorWidth: 188, laneCount: 2, damage: 1, intensity: 0.5 },
        { type: 'ring-crossfire', cadenceMs: 2400, intensity: 0.55 },
        { type: 'debris-surge', cadenceMs: 3600, intensity: 0.4 },
      ],
      recoveryDrops: [
        {
          id: 'shadow-breath',
          triggerProgress: 0.72,
          type: 'health',
          lane: 'center',
        },
      ],
      musicIntensity: 0.8,
      tensionArc: 'waves',
      tension: 0.74,
    },
    {
      id: 'ark-vanguard', // Diamond Ring
      startProgress: 0.51,
      endProgress: 0.66,
      phase: 'climax',
      summary: 'A break in the shadow exposes an elite vanguard.',
      waves: [
        {
          id: 's8-4-1-bomber',
          atMs: 2000,
          type: 'bomber',
          formation: 'pincer',
          count: 4,
          lane: 3,
          telegraph: 'warning',
        },
        {
          id: 's8-4-2-fighter',
          atMs: 8000,
          type: 'fighter',
          formation: 'crescent',
          count: 4,
          lane: 3,
          telegraph: 'warning',
        },
        {
          id: 's8-4-3-gunship',
          atMs: 14000,
          type: 'gunship',
          formation: 'vee',
          count: 3,
          lane: 3,
          telegraph: 'warning',
          midBossBeat: true,
          aceCount: 1,
        },
      ],
      encounterSizeOverride: { min: 2, max: 3 },
      spawnRateMultiplier: 2.06,
      hazardEvents: [
        { type: 'rock-corridor', cadenceMs: 2700, corridorWidth: 182, laneCount: 2, damage: 1, intensity: 0.6 },
        { type: 'ring-crossfire', cadenceMs: 2200, intensity: 0.6 },
      ],
      musicIntensity: 0.94,
      tensionArc: 'buildRelease',
      tension: 0.88,
    },
    {
      id: 'eclipse-threshold', // Reentry
      startProgress: 0.66,
      endProgress: 0.719,
      phase: 'boss-approach',
      summary: 'A final pair guards the relief drop.',
      waves: [
        {
          id: 's8-5-1-fighter',
          atMs: 600,
          type: 'fighter',
          formation: 'line',
          count: 2,
          lane: 3,
          telegraph: 'warning',
        },
      ],
      enemyFocus: [{ type: 'scout', weight: 1 }],
      encounterSizeOverride: { min: 1, max: 1 },
      spawnRateMultiplier: 0.45,
      asteroidInterval: 4900,
      recoveryDrops: [
        {
          id: 'ark-shield-relief',
          triggerProgress: 0.02,
          type: 'shield',
          lane: 'center',
        },
      ],
      musicIntensity: 0.86,
      tensionArc: 'constant',
      tension: 0.54,
    },
  ],
  music: createSignatureMusic({
    palette: 'chase',
    tempo: 118,
    rootHz: 73.42,
    bassPattern: bassPatterns.pushRhythm,
    pulsePattern: arpeggiatorPatterns.quartalCascade,
    leadPattern: arpeggiatorPatterns.octaveDance,
    bossBassPattern: bassPatterns.finalBossOstinato,
    bossPulsePattern: arpeggiatorPatterns.finalBossIntensity,
    bossLeadPattern: arpeggiatorPatterns.tensionMaximum,
    bossTempo: 124,
    intent: {
      deterministicSeed: 'eclipse-narrows-umbral-convoy',
      timeSignature: { beatsPerBar: 4, beatUnit: 4 },
      stage: {
        mode: 'mixolydian',
        energyProfile: { baseline: 0.56, peak: 0.95, curve: 'build' },
        harmony: {
          steps: [
            { degree: 1, barsDuration: 1, quality: 'major' },
            { degree: 7, barsDuration: 1, quality: 'major' },
            { degree: 4, barsDuration: 1, quality: 'major' },
            { degree: 5, barsDuration: 1, quality: 'minor' },
          ],
        },
      },
      boss: {
        mode: 'phrygian-dominant',
        energyProfile: { baseline: 0.74, peak: 0.99, curve: 'surge' },
        harmony: {
          steps: [
            { degree: 1, barsDuration: 1, quality: 'major' },
            { degree: 2, barsDuration: 1, quality: 'major' },
            { degree: 7, barsDuration: 1, quality: 'minor' },
            { degree: 1, barsDuration: 1, quality: 'major' },
          ],
        },
      },
    },
  }),
};
