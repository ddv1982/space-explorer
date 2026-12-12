import type { LevelConfig } from '../types';
import { arpeggiatorPatterns, bassPatterns } from '../music';
import { createSignatureMusic } from './reimaginedMusic';

/** Keeps slipping toward the player's lane, swaying like a reef predator. */
const STALKER_SWAY = { amplitude: 14, periodMs: 1257 };

export const DEEP_SPACE_INFERNO_LEVEL: LevelConfig = {
  name: 'Shatter Reef',
  planetName: 'Korra Vale',
  bgColor: '#0c0714',
  accentColor: 0xff7ab8,
  colorGrade: { brightness: 0.05, contrast: 1.12, saturation: 1.1 },
  planetPalette: [0x8f2a5c, 0x7af5d8],
  enemies: [
    { type: 'fighter', weight: 25 },
    { type: 'splitter', weight: 25 },
    { type: 'bomber', weight: 20 },
    { type: 'gunship', weight: 30 },
  ],
  encounterSize: { min: 2, max: 3 },
  spawnRateMultiplier: 1.75,
  levelDistance: 17500,
  hasBoss: true,
  boss: {
    name: 'Reef Stalker',
    maxHp: 550,
    parSeconds: 52,
    escalatesPastPar: true,
    phaseChangePauseMs: 280,
    // A hunter: it follows the player's lane all fight, breaks off once to strike from the reef's edges,
    // and comes back faster.
    phases: [
      {
        // Stalk: shadows the player with an aimed fan, then locks on with the first aimed burst.
        startsAtHull: 1,
        style: 'pursuit',
        movement: { kind: 'pursuit', speed: 92, edgePadding: 70, bob: STALKER_SWAY },
        attacks: [
          { cooldownMs: 1050, volley: [{ kind: 'aimedArc', shots: 5, arcDegrees: 28, speed: 1, originY: 28 }] },
          { cooldownMs: 1150, volley: [{ kind: 'aimedBurst', shots: 3, intervalMs: 200, speed: 1, originY: 28 }] },
        ],
      },
      {
        // Flank: darts to each edge and fans across the screen; the way out is under its own hull.
        startsAtHull: 0.66,
        style: 'pursuit',
        movement: { kind: 'pursuit', speed: 120, edgePadding: 70, bob: STALKER_SWAY },
        attacks: [
          {
            cooldownMs: 1000,
            anchor: { x: 0.2, y: 130 },
            volley: [{ kind: 'arc', shots: 6, arcDegrees: 30, speed: 0.95, originY: 28, angle: -38 }],
          },
          {
            cooldownMs: 1000,
            anchor: { x: 0.8, y: 130 },
            volley: [{ kind: 'arc', shots: 6, arcDegrees: 30, speed: 0.95, originY: 28, angle: 38 }],
          },
          { cooldownMs: 900, volley: [{ kind: 'aimedBurst', shots: 4, intervalMs: 160, speed: 1, originY: 28 }] },
        ],
      },
      {
        // Frenzy: a fast chase with a leaning double fan, a long lock-on, then a shatter burst to read.
        startsAtHull: 0.33,
        style: 'pursuit',
        movement: { kind: 'pursuit', speed: 200, edgePadding: 70, bob: STALKER_SWAY },
        attacks: [
          {
            cooldownMs: 750,
            volley: [
              { kind: 'aimedArc', shots: 6, arcDegrees: 22, speed: 1.05, originY: 28 },
              { kind: 'arc', shots: 4, arcDegrees: 18, speed: 1.05, originY: 28, lean: 10 },
            ],
          },
          { cooldownMs: 850, volley: [{ kind: 'aimedBurst', shots: 5, intervalMs: 130, speed: 1.1, originY: 28 }] },
          {
            cooldownMs: 1000,
            volley: [{ kind: 'arc', shots: 8, arcDegrees: 105, speed: 0.85, originY: 28 }],
          },
        ],
      },
    ],
  },
  bossAddWaves: true,
  bossTriggerProgress: 0.746,
  asteroidInterval: 3400,
  sections: [
    {
      id: 'reef-shallows-run', // Reef Edge
      startProgress: 0,
      endProgress: 0.14,
      phase: 'intro',
      summary: 'Schools curl away from the reef while a courier rides the current.',
      waves: [
        { id: 's5-1-1-swarm', atMs: 2000, type: 'swarm', formation: 'braid', count: 7, lane: 3, telegraph: 'warning' },
        {
          id: 's5-1-2-swarm',
          atMs: 9000,
          type: 'swarm',
          formation: 'crescent',
          count: 6,
          lane: 3,
          telegraph: 'warning',
        },
        {
          id: 's5-1-3-courier',
          atMs: 14000,
          type: 'courier',
          formation: 'column',
          count: 1,
          lane: 4,
          telegraph: 'warning',
        },
      ],
      musicIntensity: 0.44,
      tensionArc: 'constant',
      tension: 0.44,
    },
    {
      id: 'reef-brood-debut', // Hatching Ground
      startProgress: 0.14,
      endProgress: 0.33,
      phase: 'build',
      summary: 'Brood pods arrive at different depths and split into fast fragments.',
      waves: [
        {
          id: 's5-2-1-splitter',
          atMs: 3000,
          type: 'splitter',
          formation: 'pincer',
          count: 2,
          lane: 3,
          telegraph: 'warning',
        },
        {
          id: 's5-2-2-splitter',
          atMs: 12000,
          type: 'splitter',
          formation: 'vee',
          count: 3,
          lane: 3,
          telegraph: 'warning',
          bonusOnClearMs: 4200,
          bonusWave: { type: 'scout', count: 3 },
        },
        {
          id: 's5-2-3-bomber',
          atMs: 19000,
          type: 'bomber',
          formation: 'column',
          count: 1,
          lane: 2,
          telegraph: 'warning',
        },
      ],
      enemyFocus: [
        { type: 'splitter', weight: 40 },
        { type: 'fighter', weight: 35 },
        { type: 'bomber', weight: 25 },
      ],
      hazardEvents: [
        {
          type: 'nebula-ambush',
          cadenceMs: 2400,
          intensity: 0.6,
        },
        { type: 'debris-surge', cadenceMs: 3100, intensity: 0.4 },
      ],
      musicIntensity: 0.6,
      tensionArc: 'gradualBuild',
      tension: 0.58,
    },
    {
      id: 'reef-ambush-current', // Tidal Caverns
      startProgress: 0.33,
      endProgress: 0.51,
      phase: 'hazard',
      summary: 'A pair of couriers draws the pilot between two nests.',
      waves: [
        {
          id: 's5-3-1-fighter',
          atMs: 1800,
          type: 'fighter',
          formation: 'pincer',
          count: 2,
          lane: 3,
          telegraph: 'warning',
        },
        {
          id: 's5-3-2-courier',
          atMs: 8000,
          type: 'courier',
          formation: 'line',
          count: 2,
          lane: 3,
          telegraph: 'warning',
        },
        {
          id: 's5-3-3-splitter',
          atMs: 15000,
          type: 'splitter',
          formation: 'staircase',
          count: 3,
          lane: 6,
          telegraph: 'warning',
        },
      ],
      recoveryDrops: [
        {
          id: 'reef-relief-health',
          triggerProgress: 0.66,
          type: 'health',
          lane: 'center',
        },
      ],
      hazardEvents: [
        { type: 'nebula-ambush', cadenceMs: 2200, intensity: 0.72 },
        { type: 'ring-crossfire', cadenceMs: 2900, intensity: 0.5 },
      ],
      musicIntensity: 0.76,
      tensionArc: 'waves',
      tension: 0.7,
    },
    {
      id: 'reef-stalker-trail', // The Nursery
      startProgress: 0.51,
      endProgress: 0.68,
      phase: 'climax',
      summary: 'A gilded gunship shepherds the last brood into the shallows.',
      waves: [
        {
          id: 's5-4-1-splitter',
          atMs: 3000,
          type: 'splitter',
          formation: 'braid',
          count: 4,
          lane: 3,
          telegraph: 'warning',
        },
        {
          id: 's5-4-2-gunship',
          atMs: 12000,
          type: 'gunship',
          formation: 'pincer',
          count: 2,
          lane: 3,
          telegraph: 'warning',
          midBossBeat: true,
          aceCount: 1,
        },
        {
          id: 's5-4-3-fighter',
          atMs: 17000,
          type: 'fighter',
          formation: 'column',
          count: 2,
          lane: 3,
          telegraph: 'warning',
        },
      ],
      encounterSizeOverride: { min: 2, max: 3 },
      signatureWaves: [
        {
          id: 'stalker-priority-check',
          triggerProgress: 0.3,
          enemies: [
            { type: 'splitter', lane: 'left', ace: true },
            { type: 'gunship', lane: 'right' },
          ],
        },
      ],
      hazardEvents: [
        { type: 'nebula-ambush', cadenceMs: 2400, intensity: 0.68 },
        { type: 'debris-surge', cadenceMs: 3400, intensity: 0.55 },
      ],
      musicIntensity: 0.9,
      tensionArc: 'buildRelease',
      tension: 0.84,
    },
    {
      id: 'reef-stalker-gate', // Stalker Gate
      startProgress: 0.68,
      endProgress: 0.746,
      phase: 'boss-approach',
      summary:
        'Leave the splitter pressure behind, clear single scouts, and collect the center shield before pursuit resumes.',
      enemyFocus: [{ type: 'scout', weight: 1 }],
      encounterSizeOverride: { min: 1, max: 1 },
      spawnRateMultiplier: 0.45,
      asteroidInterval: 5100,
      recoveryDrops: [
        {
          id: 'pre-stalker-shield',
          triggerProgress: 0.02,
          type: 'shield',
          lane: 'center',
        },
      ],
      musicIntensity: 0.8,
      tensionArc: 'constant',
      tension: 0.52,
    },
  ],
  music: createSignatureMusic({
    palette: 'chase',
    tempo: 116,
    rootHz: 87.31,
    bassPattern: bassPatterns.aggressiveBass,
    pulsePattern: arpeggiatorPatterns.aggressiveAttack,
    leadPattern: arpeggiatorPatterns.urgentDash,
    bossBassPattern: bassPatterns.powerChordBass,
    bossPulsePattern: arpeggiatorPatterns.darkChromatic,
    bossLeadPattern: arpeggiatorPatterns.tensionMaximum,
    bossTempo: 116,
    intent: {
      deterministicSeed: 'shatter-reef-coral-break',
      timeSignature: { beatsPerBar: 4, beatUnit: 4 },
      stage: {
        mode: 'aeolian',
        energyProfile: { baseline: 0.48, peak: 0.9, curve: 'build-release' },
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
        mode: 'phrygian-dominant',
        energyProfile: { baseline: 0.72, peak: 0.98, curve: 'surge' },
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
