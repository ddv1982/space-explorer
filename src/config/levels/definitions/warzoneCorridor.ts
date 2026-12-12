import type { BossShotPattern, LevelConfig } from '../types';
import { arpeggiatorPatterns, bassPatterns } from '../music';
import { createSignatureMusic } from './reimaginedMusic';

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
  colorGrade: { brightness: 0.07, contrast: 1.1, saturation: 0.98 },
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
  hasBoss: true,
  boss: {
    name: 'Marshal Vectra',
    maxHp: 440,
    parSeconds: 50,
    escalatesPastPar: true,
    phaseChangePauseMs: 280,
    // The fight that introduces anchors: the Marshal drills on its patrol line, then keeps stepping
    // forward to a post at the centre, so the pocket it opens moves closer and the march pulls it away.
    phases: [
      {
        // Drill: two line fans to step out of, then a crossfire whose pocket under the hull is the opening.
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
      summary: 'Opposing staircases sweep through the clockwork before the sentries arrive.',
      waves: [
        {
          id: 's4-1-1-fighter',
          atMs: 2000,
          type: 'fighter',
          formation: 'staircase',
          count: 3,
          lane: 0,
          telegraph: 'warning',
        },
        {
          id: 's4-1-2-fighter',
          atMs: 8000,
          type: 'fighter',
          formation: 'staircase',
          count: 3,
          lane: 6,
          telegraph: 'warning',
        },
        {
          id: 's4-1-3-courier',
          atMs: 14000,
          type: 'courier',
          formation: 'column',
          count: 1,
          lane: 2,
          telegraph: 'warning',
        },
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
      summary: 'A fixed lancer holds the middle and forces a choice of two flanks.',
      waves: [
        {
          id: 's4-2-1-lancer',
          atMs: 2000,
          type: 'lancer',
          formation: 'column',
          count: 1,
          lane: 3,
          telegraph: 'warning',
        },
        { id: 's4-2-2-diver', atMs: 8000, type: 'diver', formation: 'braid', count: 4, lane: 3, telegraph: 'warning' },
        {
          id: 's4-2-3-fighter',
          atMs: 15000,
          type: 'fighter',
          formation: 'line',
          count: 2,
          lane: 3,
          telegraph: 'warning',
        },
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
      summary: 'A staggered guard gives way to a lone rival among the gears.',
      waves: [
        {
          id: 's4-3-1-lancer',
          atMs: 2500,
          type: 'lancer',
          formation: 'column',
          count: 1,
          lane: 5,
          telegraph: 'warning',
        },
        { id: 's4-3-2-diver', atMs: 8000, type: 'diver', formation: 'pincer', count: 2, lane: 3, telegraph: 'warning' },
        {
          id: 's4-3-3-rival',
          atMs: 14000,
          type: 'rival',
          formation: 'column',
          count: 1,
          lane: 3,
          telegraph: 'warning',
        },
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
      summary: 'Gunships sweep the opening between walls and fighters cross their wake.',
      waves: [
        {
          id: 's4-4-1-gunship',
          atMs: 3000,
          type: 'gunship',
          formation: 'line',
          count: 2,
          lane: 3,
          telegraph: 'warning',
          midBossBeat: true,
        },
        {
          id: 's4-4-2-fighter',
          atMs: 11000,
          type: 'fighter',
          formation: 'pincer',
          count: 2,
          lane: 3,
          telegraph: 'warning',
        },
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
      summary: 'Track the center shield while clearing single scouts before the Marshal duel.',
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
  music: createSignatureMusic({
    palette: 'machine',
    tempo: 112,
    rootHz: 92.5,
    bassPattern: bassPatterns.powerChordBass,
    pulsePattern: arpeggiatorPatterns.powerChordArp,
    leadPattern: arpeggiatorPatterns.callResponse,
    bossBassPattern: bassPatterns.tensionWalkBass,
    bossPulsePattern: arpeggiatorPatterns.martialStomp,
    bossLeadPattern: arpeggiatorPatterns.tensionChromatic,
    bossTempo: 114,
    intent: {
      deterministicSeed: 'clockwork-causeway-gear-march',
      timeSignature: { beatsPerBar: 4, beatUnit: 4 },
      stage: {
        mode: 'phrygian',
        energyProfile: { baseline: 0.5, peak: 0.9, curve: 'build' },
        harmony: {
          steps: [
            { degree: 1, barsDuration: 1, quality: 'minor' },
            { degree: 2, barsDuration: 1, quality: 'major' },
            { degree: 7, barsDuration: 1, quality: 'minor' },
            { degree: 1, barsDuration: 1, quality: 'minor' },
          ],
        },
      },
      boss: {
        mode: 'locrian',
        energyProfile: { baseline: 0.7, peak: 0.96, curve: 'surge' },
        harmony: {
          steps: [
            { degree: 1, barsDuration: 1, quality: 'diminished' },
            { degree: 2, barsDuration: 1, quality: 'minor' },
            { degree: 7, barsDuration: 1, quality: 'minor' },
            { degree: 1, barsDuration: 1, quality: 'diminished' },
          ],
        },
      },
    },
  }),
};
