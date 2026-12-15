import type { ProceduralMusicTrackConfig } from '@/config/LevelsConfig';
import type { Surface } from '@/config/surfaces';

// Keep the harmonic language of the orbit above, stripped back to slow pads,
// a sub octave and widely spaced glass notes. No combat percussion.
export function surfaceScore(stage: ProceduralMusicTrackConfig, world: Surface): ProceduralMusicTrackConfig {
  const [a, b, c] = world.chord;
  return {
    intent: stage.intent,
    tempo: 52 + (world.gravity % 16),
    stepsPerBeat: 4,
    rootHz: 110,
    masterGain: 0.75,
    space: { reverb: 0.76, delay: 0.25 },
    pad: { gain: 0.014, filterHz: 950 },
    bass: { waveform: 'sine', pattern: [a, ...Array(15).fill(null)], durationSteps: 12, gain: 0.05, octaveShift: -1 },
    lead: {
      waveform: 'sine',
      timbre: 'bell',
      pattern: [a, null, null, null, null, b, null, null, null, null, null, c, null, null, null, null],
      durationSteps: 5,
      octaveShift: 2,
      gain: 0.018,
    },
  };
}
