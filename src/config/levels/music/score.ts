import type {
  LevelMusicConfig,
  MusicArrangementConfig,
  MusicDrumKit,
  MusicHarmonicChordStepConfig,
  MusicTimeSignatureConfig,
  ProceduralMusicTrackConfig,
} from './types';
import { grid, type Bar } from './grid.ts';

interface Cue {
  tempo: number;
  mode: string;
  chords: MusicHarmonicChordStepConfig['degree'][];
  /** Eighth notes in semitones. Bass and pulse follow the chord, the melody stays in the home key. */
  bass: Bar;
  pulse: Bar[];
  lead: Bar[];
  gain?: number;
}

interface Score {
  rootHz: number;
  meter?: MusicTimeSignatureConfig;
  palette: keyof typeof PALETTES;
  stage: Cue;
  boss: Cue;
}

// Each world has its own mix of glassy upper partials, filtered pads and percussion.
interface Palette {
  colour: 'bell' | 'reed' | 'signal';
  cutoff: number;
  space: { reverb: number; delay: number };
  kit: MusicDrumKit;
  kick: readonly number[];
}
const PALETTES = {
  dawn: { colour: 'signal', cutoff: 1350, space: { reverb: 0.55, delay: 0.32 }, kit: 'soft', kick: [0, 10] },
  tide: { colour: 'bell', cutoff: 1750, space: { reverb: 0.62, delay: 0.36 }, kit: 'soft', kick: [0, 6, 10] },
  ember: { colour: 'reed', cutoff: 1040, space: { reverb: 0.39, delay: 0.27 }, kit: 'tight', kick: [0, 6, 12] },
  clockwork: { colour: 'bell', cutoff: 1280, space: { reverb: 0.31, delay: 0.22 }, kit: 'tight', kick: [0, 4, 10, 14] },
  reef: { colour: 'signal', cutoff: 1450, space: { reverb: 0.48, delay: 0.29 }, kit: 'heavy', kick: [0, 3, 8, 11] },
  debris: { colour: 'reed', cutoff: 850, space: { reverb: 0.56, delay: 0.19 }, kit: 'heavy', kick: [0, 7, 10] },
  choir: { colour: 'signal', cutoff: 1650, space: { reverb: 0.72, delay: 0.28 }, kit: 'soft', kick: [0, 12] },
  eclipse: { colour: 'bell', cutoff: 720, space: { reverb: 0.58, delay: 0.33 }, kit: 'tight', kick: [0, 6, 8] },
  hive: { colour: 'reed', cutoff: 1380, space: { reverb: 0.35, delay: 0.23 }, kit: 'tight', kick: [0, 3, 6, 10, 12] },
  crown: { colour: 'reed', cutoff: 810, space: { reverb: 0.42, delay: 0.18 }, kit: 'heavy', kick: [0, 3, 7, 10, 14] },
  mirror: { colour: 'bell', cutoff: 2020, space: { reverb: 0.54, delay: 0.39 }, kit: 'tight', kick: [0, 5, 8, 11] },
  migration: { colour: 'signal', cutoff: 1200, space: { reverb: 0.74, delay: 0.37 }, kit: 'soft', kick: [0, 6] },
  light: { colour: 'signal', cutoff: 1820, space: { reverb: 0.63, delay: 0.3 }, kit: 'heavy', kick: [0, 6, 9, 12] },
  eventide: { colour: 'signal', cutoff: 980, space: { reverb: 0.65, delay: 0.34 }, kit: 'heavy', kick: [0, 8, 14] },
} as const satisfies Record<string, Palette>;

// Give the second statement of the theme a denser accompaniment, then leave room for the echo.
const arrangement: MusicArrangementConfig = {
  loop: true,
  sections: [
    {
      phase: 'intro',
      barsDuration: 4,
      density: 0.68,
      energyLift: 0.08,
      layerGainMultipliers: { pulse: 0.68, noise: 0.4 },
    },
    { phase: 'build', barsDuration: 4, density: 0.87, energyLift: 0.16 },
    { phase: 'peak', barsDuration: 4, density: 1, energyLift: 0.24, layerGainMultipliers: { pulse: 1.15, lead: 1.08 } },
    {
      phase: 'release',
      barsDuration: 4,
      density: 0.62,
      energyLift: 0.05,
      layerGainMultipliers: { bass: 0.85, pulse: 0.56, lead: 0.74 },
    },
  ],
};

function compose(score: Score, part: 'stage' | 'boss'): ProceduralMusicTrackConfig {
  const boss = part === 'boss';
  const cue = score[part];
  const finalAct = ['crown', 'mirror', 'migration', 'light', 'eventide'].includes(score.palette);
  const heavy = boss && score.palette !== 'mirror' && score.palette !== 'migration';
  const { colour, cutoff, space, kit, kick }: Palette = PALETTES[score.palette];
  const timeSignature = score.meter ?? { beatsPerBar: 4, beatUnit: 4 };
  const steps = (timeSignature.beatsPerBar * 16) / timeSignature.beatUnit;
  const rhythm = { division: steps, gate: 1, accentPattern: [0, 6, 12], accentAmount: boss ? 0.15 : 0.09 };
  const drum = <T extends number>(velocity: (i: number) => T) => Array.from({ length: steps }, (_, i) => velocity(i));
  const upper = Math.ceil(Math.log2(330 / score.rootHz));
  const leadOctave = heavy ? upper - 1 : upper;
  return {
    rootHz: score.rootHz,
    tempo: cue.tempo,
    stepsPerBeat: 4,
    masterGain: cue.gain ?? (boss ? 0.85 : 1),
    intent: {
      deterministicSeed: `${score.palette}:${part}`,
      timeSignature,
      descriptors: {
        mode: cue.mode,
        harmony: { steps: cue.chords.map((degree) => ({ degree, barsDuration: 1 })) },
        energyProfile: boss
          ? { baseline: 0.63, peak: 1, curve: 'surge' }
          : { baseline: 0.32, peak: 0.84, curve: 'build-release' },
        arrangement,
      },
    },
    bass: {
      pattern: grid(steps, [cue.bass]),
      rhythm,
      waveform: 'triangle',
      timbre: 'warm',
      octaveShift: score.rootHz >= 98 ? -1 : 0,
      durationSteps: boss ? 2.8 : 4.5,
      gain: boss ? 0.108 : 0.089,
      filterHz: boss ? 650 : 420,
      expression: { envelope: { attack: 0.043, decay: 0.14, sustain: 0.64, release: 0.32, curve: 'hard' } },
    },
    pulse: {
      pattern: grid(steps, cue.pulse),
      rhythm,
      waveform: 'sine',
      timbre: heavy ? 'cello' : 'bell',
      octaveShift: leadOctave - 1,
      durationSteps: heavy ? 3.4 : 2.4,
      enterAt: boss ? 0 : 0.12,
      gain: heavy ? 0.031 : boss ? 0.022 : 0.018,
      filterHz: heavy ? 940 : 2200,
      expression: {
        envelope: { attack: 0.014, decay: 0.11, sustain: 0.31, release: 0.2, curve: 'hard' },
        stereo: { width: 0.56, rateHz: 0.24 },
      },
    },
    lead: {
      // Score the brass an octave down, keeping the bright twins and the
      // migration call distinct when they trade phrases.
      pattern: grid(steps, cue.lead),
      waveform: 'sine',
      timbre: heavy ? 'brass' : colour,
      filterHz: heavy ? 1650 : undefined,
      octaveShift: leadOctave,
      durationSteps: boss ? 5 : 8,
      enterAt: boss ? 0.14 : 0.28,
      gain: heavy ? 0.037 : boss ? 0.032 : 0.031,
      expression: {
        envelope: {
          attack: heavy ? 0.064 : colour === 'reed' ? 0.13 : 0.055,
          decay: 0.26,
          sustain: 0.51,
          release: 0.62,
          curve: 'hard',
        },
        stereo: { width: 0.23, rateHz: 0.17 },
        modulation: { target: 'pitch', depth: 3, rateHz: 4.3 },
      },
    },
    noise: {
      pattern: drum((i) => (i === 6 || i === steps - 2 ? 1 : 0)),
      gain: 0.008,
      filterHz: 3200,
      durationSteps: 2,
      enterAt: 0.48,
      expression: { noiseCharacter: { color: 'pink', texture: 'shimmer', drift: 0.14 } },
    },
    pad: {
      gain: finalAct ? (boss ? 0.019 : 0.021) : boss ? 0.015 : 0.018,
      filterHz: cutoff,
      octaveShift: upper - 2,
      timbre: finalAct ? 'choir' : undefined,
    },
    drums: {
      kit: boss && kit === 'soft' ? 'tight' : kit,
      gain: boss ? (finalAct ? 0.135 : 0.126) : 0.066,
      kick: drum((i) => (kick.includes(i) ? (i === 0 ? 1 : 0.73) : boss && i % 4 === 0 ? 0.62 : 0)),
      snare: drum((i) => (boss ? (i === 4 || i === steps - 4 ? 0.85 : 0) : i === 8 ? 0.42 : 0)),
      hat: drum((i) => (i % 4 === 2 ? 0.56 : boss && i % 2 === 0 ? 0.29 : 0)),
    },
    space: boss ? { reverb: space.reverb * 0.72, delay: space.delay * 0.8 } : space,
  };
}

export function createScore(score: Score): LevelMusicConfig {
  return { stage: compose(score, 'stage'), boss: compose(score, 'boss') };
}
