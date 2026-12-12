import type { BossShotPattern, LevelConfig } from '../types';
import { arpeggiatorPatterns, bassPatterns } from '../music';
import { createSignatureMusic } from './reimaginedMusic';

/** The hymn: a wide fan that leans with the patrol on every other beat, so consecutive fans interleave. */
const CHOIR_HYMN: BossShotPattern = {
  kind: 'arc',
  shots: 7,
  arcDegrees: 34,
  speed: 1.08,
  originY: 30,
  lean: 6,
  leanEveryOther: true,
};
/** Two loft fans turned outward, which keep the lane straight under the boss clear. */
const CHOIR_LOFTS: readonly BossShotPattern[] = [
  { kind: 'arc', shots: 6, arcDegrees: 34, speed: 1, originsX: [-70], originY: 26, angle: 18 },
  { kind: 'arc', shots: 6, arcDegrees: 34, speed: 1, originsX: [70], originY: 26, angle: -18 },
];

export const GHOSTLIGHT_VEIL_LEVEL: LevelConfig = {
  name: 'Hollow Choir',
  planetName: 'Vesper Nine',
  bgColor: '#0a0614',
  accentColor: 0xc99bff,
  colorGrade: { brightness: 0.04, contrast: 1.12, saturation: 1.05 },
  planetPalette: [0x5c2a8f, 0xe2c8ff],
  enemies: [
    { type: 'fighter', weight: 28 },
    { type: 'lancer', weight: 22 },
    { type: 'swarm', weight: 26 },
    { type: 'gunship', weight: 24 },
  ],
  encounterSize: { min: 2, max: 3 },
  spawnRateMultiplier: 1.9,
  levelDistance: 19000,
  hasBoss: true,
  boss: {
    name: 'Choir Regent',
    maxHp: 830,
    parSeconds: 58,
    escalatesPastPar: true,
    phaseChangePauseMs: 260,
    // A sermon in three movements on a beat: every phase is a fixed rhythm of volleys, and each one
    // keeps the same few lanes so the player learns where the choir leaves room before it sings.
    phases: [
      {
        // Hymn: beat, beat, answer. Two interleaving fans, then a fan aimed at the player's lane.
        startsAtHull: 1,
        style: 'pressure',
        movement: { kind: 'patrol', speed: 80, edgePadding: 60 },
        attacks: [
          { cooldownMs: 700, volley: [CHOIR_HYMN] },
          { cooldownMs: 700, volley: [CHOIR_HYMN] },
          { cooldownMs: 1000, volley: [{ kind: 'aimedArc', shots: 7, arcDegrees: 42, speed: 1.05, originY: 30 }] },
        ],
      },
      {
        // Antiphon: the lofts and the nave answer each other. The lofts leave the lane under the boss
        // open (fly in close), the nave closes it and opens the flanks, then a cantor picks you out.
        startsAtHull: 0.66,
        style: 'pressure',
        movement: { kind: 'patrol', speed: 60, edgePadding: 60 },
        attacks: [
          { cooldownMs: 900, volley: CHOIR_LOFTS },
          { cooldownMs: 900, volley: [{ kind: 'arc', shots: 7, arcDegrees: 30, speed: 1, originY: 30 }] },
          { cooldownMs: 1100, volley: [{ kind: 'aimedBurst', shots: 5, intervalMs: 120, speed: 1.15, originY: 30 }] },
        ],
      },
      {
        // Crescendo: the same voices, faster, over a sweeping patrol, with the rotary turning between them.
        startsAtHull: 0.33,
        style: 'pressure',
        movement: { kind: 'patrol', speed: 120, edgePadding: 60 },
        attacks: [
          { cooldownMs: 600, volley: [{ kind: 'spiral', shots: 8, degreesPerSecond: 285, speed: 1.08, originY: 30 }] },
          { cooldownMs: 600, volley: [CHOIR_HYMN] },
          {
            cooldownMs: 850,
            volley: [...CHOIR_LOFTS, { kind: 'aimedBurst', shots: 4, intervalMs: 120, speed: 1.15, originY: 30 }],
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
    fireRateMs: 280,
    respawnDelayMs: 820,
    spacing: 40,
    followOffsetY: 18,
  },
  bossTriggerProgress: 0.741,
  asteroidInterval: 3250,
  sections: [
    {
      id: 'choir-hush', // Whisper Gallery
      startProgress: 0,
      endProgress: 0.14,
      phase: 'intro',
      summary: 'Two flights answer one another through the haze.',
      waves: [
        {
          id: 's7-1-1-scout',
          atMs: 4000,
          type: 'scout',
          formation: 'staircase',
          count: 5,
          lane: 0,
          telegraph: 'wormhole',
        },
        {
          id: 's7-1-2-scout',
          atMs: 12000,
          type: 'scout',
          formation: 'staircase',
          count: 5,
          lane: 6,
          telegraph: 'wormhole',
        },
      ],
      musicIntensity: 0.42,
      tensionArc: 'constant',
      tension: 0.42,
    },
    {
      id: 'choir-first-verse', // Antiphon
      startProgress: 0.14,
      endProgress: 0.32,
      phase: 'build',
      summary: 'Lancers hold opposite aisles as small craft spill through the vault.',
      waves: [
        {
          id: 's7-2-1-lancer',
          atMs: 3000,
          type: 'lancer',
          formation: 'pincer',
          count: 2,
          lane: 3,
          telegraph: 'warning',
          aceCount: 1,
        },
        {
          id: 's7-2-2-swarm',
          atMs: 11000,
          type: 'swarm',
          formation: 'braid',
          count: 6,
          lane: 3,
          telegraph: 'wormhole',
          bonusOnClearMs: 4200,
          bonusWave: { type: 'scout', count: 3 },
        },
        {
          id: 's7-2-3-fighter',
          atMs: 18000,
          type: 'fighter',
          formation: 'line',
          count: 2,
          lane: 3,
          telegraph: 'warning',
        },
      ],
      hazardEvents: [
        {
          type: 'nebula-ambush',
          cadenceMs: 2400,
          intensity: 0.6,
        },
        { type: 'ring-crossfire', cadenceMs: 3100, intensity: 0.4 },
      ],
      musicIntensity: 0.6,
      tensionArc: 'gradualBuild',
      tension: 0.58,
    },
    {
      id: 'choir-warp-aisles', // Echo Chamber
      startProgress: 0.32,
      endProgress: 0.5,
      phase: 'hazard',
      summary: 'Mirror hulls emerge from a collapsing formation.',
      waves: [
        {
          id: 's7-3-1-gunship',
          atMs: 3000,
          type: 'gunship',
          formation: 'pincer',
          count: 2,
          lane: 3,
          telegraph: 'wormhole',
        },
        { id: 's7-3-2-swarm', atMs: 10000, type: 'swarm', formation: 'ring', count: 6, lane: 3, telegraph: 'warning' },
        {
          id: 's7-3-3-rival',
          atMs: 16000,
          type: 'rival',
          formation: 'pincer',
          count: 2,
          lane: 3,
          telegraph: 'warning',
        },
      ],
      recoveryDrops: [
        {
          id: 'aisle-relief-health',
          triggerProgress: 0.7,
          type: 'health',
          lane: 'center',
        },
      ],
      hazardEvents: [
        {
          type: 'wormhole-spawn',
          cadenceMs: 2400,
          intensity: 0.6,
          enemyTypes: ['lancer', 'gunship'],
        },
        { type: 'nebula-ambush', cadenceMs: 3200, intensity: 0.5 },
      ],
      musicIntensity: 0.76,
      tensionArc: 'waves',
      tension: 0.7,
    },
    {
      id: 'choir-crescendo', // Last Chord
      startProgress: 0.5,
      endProgress: 0.68,
      phase: 'climax',
      summary: 'Three answering attacks resolve in a gilded flanking pair.',
      waves: [
        {
          id: 's7-4-1-lancer',
          atMs: 2000,
          type: 'lancer',
          formation: 'column',
          count: 1,
          lane: 2,
          telegraph: 'warning',
        },
        {
          id: 's7-4-2-swarm',
          atMs: 9000,
          type: 'swarm',
          formation: 'crescent',
          count: 7,
          lane: 3,
          telegraph: 'wormhole',
        },
        {
          id: 's7-4-3-gunship',
          atMs: 16000,
          type: 'gunship',
          formation: 'pincer',
          count: 3,
          lane: 3,
          telegraph: 'warning',
          midBossBeat: true,
          aceCount: 1,
        },
      ],
      enemyFocus: [
        { type: 'gunship', weight: 40 },
        { type: 'lancer', weight: 35 },
        { type: 'swarm', weight: 25 },
      ],
      spawnRateMultiplier: 1.95,
      hazardEvents: [
        {
          type: 'wormhole-spawn',
          cadenceMs: 2400,
          intensity: 0.65,
          enemyTypes: ['lancer', 'gunship'],
        },
        { type: 'nebula-ambush', cadenceMs: 2900, intensity: 0.62 },
      ],
      musicIntensity: 0.9,
      tensionArc: 'buildRelease',
      tension: 0.84,
    },
    {
      id: 'choir-regent-approach', // Regent Approach
      startProgress: 0.68,
      endProgress: 0.741,
      phase: 'boss-approach',
      summary: 'Move from the warp aisles to the center shield, clearing single scouts before the Regent duel.',
      enemyFocus: [{ type: 'scout', weight: 1 }],
      encounterSizeOverride: { min: 1, max: 1 },
      spawnRateMultiplier: 0.45,
      asteroidInterval: 5000,
      recoveryDrops: [
        {
          id: 'pre-regent-shield',
          triggerProgress: 0.02,
          type: 'shield',
          lane: 'center',
        },
      ],
      musicIntensity: 0.82,
      tensionArc: 'constant',
      tension: 0.5,
    },
  ],
  music: createSignatureMusic({
    palette: 'choir',
    tempo: 104,
    rootHz: 77.78,
    bassPattern: bassPatterns.syncopatedOstinato,
    pulsePattern: arpeggiatorPatterns.reverbBloom,
    leadPattern: arpeggiatorPatterns.phrygianMystery,
    bossBassPattern: bassPatterns.mawChase,
    bossPulsePattern: arpeggiatorPatterns.stalkingPursuit,
    bossLeadPattern: arpeggiatorPatterns.darkChromatic,
    bossTempo: 120,
    intent: {
      deterministicSeed: 'hollow-choir-vesper-hymn',
      timeSignature: { beatsPerBar: 4, beatUnit: 4 },
      stage: {
        mode: 'phrygian',
        energyProfile: { baseline: 0.45, peak: 0.92, curve: 'build-release' },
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
        energyProfile: { baseline: 0.7, peak: 0.97, curve: 'surge' },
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
