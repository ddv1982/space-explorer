import type { BossShotPattern, LevelConfig } from '../types';
import { arpeggiatorPatterns, bassPatterns } from '../music';
import { createSignatureMusic } from './reimaginedMusic';

/** One ring of spokes, turning between volleys. */
const HIVE_RING: BossShotPattern = { kind: 'spiral', shots: 10, degreesPerSecond: 120, speed: 1, originY: 30 };
/** A swarm pair beside the hull on every other round: enough to tax homing shots, not to starve the boss. */
const HIVE_BROOD: BossShotPattern = { kind: 'summon', escorts: ['swarm', 'swarm'], onVolleys: 'even' };
/** Two rings turning against each other: their spokes cross and part again. */
const HIVE_VORTEX: BossShotPattern = {
  kind: 'spiral',
  shots: 7,
  degreesPerSecond: 200,
  speed: 1.05,
  originY: 30,
  mirrored: true,
};
/** The vortex at full spin, fired from right above the player. */
const HIVE_EYE: BossShotPattern = {
  kind: 'spiral',
  shots: 8,
  degreesPerSecond: 240,
  speed: 1.1,
  originY: 30,
  mirrored: true,
};

export const OBSIDIAN_MAW_LEVEL: LevelConfig = {
  name: 'Swarmfront',
  planetName: 'Hive Lathe',
  destination: 'Hive foundries of Hive Lathe',
  visualTheme: 'Acid-green honeycomb swarms over amber industrial haze.',
  coreGameplayIdea: 'A swarm survival set-piece where splitters return and density peaks.',
  pacingSummary: 'Escalating swarm fronts crest into the Hive Maelstrom vortex.',
  enemyCompositionSummary: 'Swarms flood; splitters multiply; dodgers and fighters harry.',
  hazardSummary: 'Debris surges and ring crossfire woven through swarm fronts.',
  bossConcept:
    'Hive Maelstrom spins one ring, then two against each other, then hunts the player while splitters pour out.',
  difficultyRole: 'Hard set-piece with maximum density before the finale.',
  journeyNote: 'The hive never stops; survival is the only objective.',
  bgColor: '#0a1006',
  accentColor: 0xb8f75a,
  colorGrade: { brightness: 0.06, contrast: 1.12, saturation: 1.05 },
  planetPalette: [0x5c8f1f, 0xe2f5a8],
  enemies: [
    { type: 'swarm', weight: 45 },
    { type: 'splitter', weight: 15 },
    { type: 'dodger', weight: 15 },
    { type: 'fighter', weight: 25 },
  ],
  encounterSize: { min: 2, max: 3 },
  spawnRateMultiplier: 2.1,
  levelDistance: 20000,
  hasBoss: true,
  boss: {
    name: 'Hive Maelstrom',
    maxHp: 1580,
    parSeconds: 65,
    escalatesPastPar: true,
    phaseChangePauseMs: 280,
    // A vortex that tightens: it teaches one turning ring, then two rings turning against each other,
    // then hunts the player with them. Its brood launches beside the hull and dives at the player, so a
    // piercing gun clears it on the way to the boss while homing shots get pulled off the boss.
    phases: [
      {
        // Brood wake: the same ring twice in quick succession, so the turn is easy to see, then a sting
        // aimed at whoever settled into a gap.
        startsAtHull: 1,
        style: 'maelstrom',
        movement: { kind: 'patrol', speed: 80, edgePadding: 60 },
        attacks: [
          { cooldownMs: 1000, volley: [HIVE_RING, HIVE_BROOD] },
          { cooldownMs: 650, volley: [HIVE_RING] },
          { cooldownMs: 1100, volley: [{ kind: 'aimedArc', shots: 5, arcDegrees: 36, speed: 1.05, originY: 30 }] },
        ],
      },
      {
        // Maelstrom: counter-rotating rings from a fast patrol, so the crossing points never stay put.
        startsAtHull: 0.66,
        style: 'maelstrom',
        movement: { kind: 'patrol', speed: 170, edgePadding: 60 },
        attacks: [
          { cooldownMs: 950, volley: [HIVE_VORTEX] },
          { cooldownMs: 600, volley: [HIVE_VORTEX] },
          {
            cooldownMs: 1150,
            volley: [HIVE_BROOD, { kind: 'aimedBurst', shots: 4, intervalMs: 140, speed: 1.15, originY: 30 }],
          },
        ],
      },
      {
        // Eye of the storm: it slides after the player and the brood turns to splitters, whose kills
        // multiply; the gaps between spokes are the only shelter.
        startsAtHull: 0.33,
        style: 'maelstrom',
        movement: { kind: 'pursuit', speed: 85, edgePadding: 60 },
        attacks: [
          { cooldownMs: 850, volley: [HIVE_EYE] },
          { cooldownMs: 650, volley: [HIVE_EYE] },
          {
            cooldownMs: 1250,
            volley: [
              { kind: 'summon', escorts: ['splitter', 'splitter'], onVolleys: 'even' },
              { kind: 'aimedArc', shots: 5, arcDegrees: 30, speed: 1.15, originY: 30 },
            ],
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
    fireRateMs: 250,
    respawnDelayMs: 760,
    spacing: 36,
    followOffsetY: 18,
  },
  bossTriggerProgress: 0.718,
  asteroidInterval: 3000,
  sections: [
    {
      id: 'hive-perimeter',
      label: 'Hive Skin',
      startProgress: 0,
      endProgress: 0.13,
      phase: 'intro',
      summary: 'Scout drones form a halo before the swarm folds in behind them.',
      waves: [
        { id: 's9-1-1-swarm', atMs: 2000, type: 'swarm', formation: 'ring', count: 7, lane: 3, telegraph: 'warning' },
        {
          id: 's9-1-2-fighter',
          atMs: 8000,
          type: 'fighter',
          formation: 'pincer',
          count: 2,
          lane: 3,
          telegraph: 'warning',
        },
        { id: 's9-1-3-swarm', atMs: 13000, type: 'swarm', formation: 'braid', count: 8, lane: 3, telegraph: 'warning' },
      ],
      musicIntensity: 0.5,
      tensionArc: 'constant',
      vatTarget: { valence: -0.16, arousal: 0.56, tension: 0.52 },
    },
    {
      id: 'first-brood',
      label: 'The Comb',
      startProgress: 0.13,
      endProgress: 0.32,
      phase: 'build',
      summary: 'Three broods hatch in sequence as a gilded splitter brings up the rear.',
      waves: [
        {
          id: 's9-2-1-swarm',
          atMs: 2000,
          type: 'swarm',
          formation: 'crescent',
          count: 8,
          lane: 3,
          telegraph: 'warning',
        },
        {
          id: 's9-2-2-swarm',
          atMs: 10000,
          type: 'swarm',
          formation: 'staircase',
          count: 7,
          lane: 6,
          telegraph: 'warning',
          bonusOnClearMs: 4200,
          bonusWave: { type: 'scout', count: 3 },
        },
        {
          id: 's9-2-3-splitter',
          atMs: 18000,
          type: 'splitter',
          formation: 'line',
          count: 2,
          lane: 3,
          telegraph: 'warning',
          aceCount: 1,
        },
      ],
      hazardEvents: [{ type: 'debris-surge', cadenceMs: 2800, intensity: 0.5 }],
      musicIntensity: 0.68,
      tensionArc: 'gradualBuild',
      vatTarget: { valence: -0.22, arousal: 0.68, tension: 0.66 },
    },
    {
      id: 'brood-surge',
      label: 'False Queen',
      startProgress: 0.32,
      endProgress: 0.5,
      phase: 'hazard',
      summary: 'Splitters lure the pilot between swarm curtains before a duel with the mimic.',
      waves: [
        {
          id: 's9-3-1-dodger',
          atMs: 2000,
          type: 'dodger',
          formation: 'pincer',
          count: 2,
          lane: 3,
          telegraph: 'warning',
        },
        { id: 's9-3-2-swarm', atMs: 6000, type: 'swarm', formation: 'wall', count: 18, lane: 2, telegraph: 'warning' },
        {
          id: 's9-3-3-splitter',
          atMs: 12000,
          type: 'splitter',
          formation: 'vee',
          count: 3,
          lane: 3,
          telegraph: 'warning',
        },
        { id: 's9-3-4-swarm', atMs: 16000, type: 'swarm', formation: 'braid', count: 6, lane: 3, telegraph: 'warning' },
        {
          id: 's9-3-5-rival',
          atMs: 21000,
          type: 'rival',
          formation: 'column',
          count: 1,
          lane: 3,
          telegraph: 'warning',
        },
      ],
      hazardEvents: [
        { type: 'debris-surge', cadenceMs: 2600, intensity: 0.55 },
        { type: 'ring-crossfire', cadenceMs: 3400, intensity: 0.5 },
      ],
      recoveryDrops: [
        {
          id: 'brood-health-relief',
          triggerProgress: 0.7,
          type: 'health',
          lane: 'center',
          notes: 'Relief beat at the heat front: a breath before the crest.',
        },
      ],
      musicIntensity: 0.82,
      tensionArc: 'waves',
      vatTarget: { valence: -0.28, arousal: 0.8, tension: 0.8 },
    },
    {
      id: 'maelstrom-vanguard',
      label: 'Murmuration',
      startProgress: 0.5,
      endProgress: 0.66,
      phase: 'climax',
      summary: 'A dense spiral unfurls into a pair of gilded hunting wings.',
      waves: [
        {
          id: 's9-4-1-swarm',
          atMs: 2000,
          type: 'swarm',
          formation: 'ring',
          count: 8,
          lane: 3,
          telegraph: 'warning',
          bonusOnClearMs: 4200,
          bonusWave: { type: 'scout', count: 3 },
        },
        {
          id: 's9-4-2-fighter',
          atMs: 8000,
          type: 'fighter',
          formation: 'staircase',
          count: 4,
          lane: 0,
          telegraph: 'warning',
        },
        {
          id: 's9-4-3-fighter',
          atMs: 15000,
          type: 'fighter',
          formation: 'pincer',
          count: 4,
          lane: 3,
          telegraph: 'warning',
          midBossBeat: true,
          aceCount: 1,
        },
      ],
      encounterSizeOverride: { min: 2, max: 3 },
      spawnRateMultiplier: 2.16,
      hazardEvents: [
        { type: 'ring-crossfire', cadenceMs: 2400, intensity: 0.6 },
        { type: 'debris-surge', cadenceMs: 3100, intensity: 0.55 },
      ],
      musicIntensity: 0.96,
      tensionArc: 'buildRelease',
      vatTarget: { valence: -0.34, arousal: 0.92, tension: 0.92 },
    },
    {
      id: 'hive-hush',
      label: 'Empty Cells',
      startProgress: 0.66,
      endProgress: 0.718,
      phase: 'boss-approach',
      summary: 'The hive falls quiet after the stragglers drift out.',
      waves: [
        { id: 's9-5-1-swarm', atMs: 500, type: 'swarm', formation: 'line', count: 4, lane: 3, telegraph: 'warning' },
      ],
      enemyFocus: [{ type: 'scout', weight: 1 }],
      encounterSizeOverride: { min: 1, max: 1 },
      spawnRateMultiplier: 0.45,
      asteroidInterval: 4700,
      recoveryDrops: [
        {
          id: 'maelstrom-shield-relief',
          triggerProgress: 0.02,
          type: 'shield',
          lane: 'center',
          notes: 'Pre-boss relief beat: shield up before the Hive Maelstrom spins up.',
        },
      ],
      musicIntensity: 0.86,
      tensionArc: 'constant',
      vatTarget: { valence: -0.1, arousal: 0.5, tension: 0.56 },
    },
  ],
  music: createSignatureMusic({
    palette: 'surge',
    tempo: 122,
    rootHz: 69.3,
    bassPattern: bassPatterns.mawChase,
    pulsePattern: arpeggiatorPatterns.claustrophobicTight,
    leadPattern: arpeggiatorPatterns.ominousDrift,
    bossBassPattern: bassPatterns.chromaticPulse,
    bossPulsePattern: arpeggiatorPatterns.darkChromatic,
    bossLeadPattern: arpeggiatorPatterns.stalkingPursuit,
    bossTempo: 126,
    intent: {
      deterministicSeed: 'swarmfront-hive-surge',
      timeSignature: { beatsPerBar: 4, beatUnit: 4 },
      stage: {
        mode: 'phrygian',
        energyProfile: { baseline: 0.58, peak: 0.97, curve: 'build' },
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
        energyProfile: { baseline: 0.78, peak: 1, curve: 'surge' },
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
