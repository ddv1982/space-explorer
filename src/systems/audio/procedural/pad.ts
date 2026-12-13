import { instrument } from './instrument';
import type { MusicPadConfig } from '@/config/LevelsConfig';

interface PadChord {
  ctx: BaseAudioContext;
  output: AudioNode;
  pad: MusicPadConfig;
  scaleStepHz: (steps: number) => number;
  time: number;
  /** Length of the bar the chord covers; it swells in, then overlaps the next bar as it releases. */
  seconds: number;
  gain: number;
  /** 0-1: opens the filter as the music intensifies. */
  brightness: number;
}

/** Root, fifth, ninth and tenth, counted in scale steps so each chord gets the third and fifth of its own scale. */
const VOICING_STEPS = [0, 4, 8, 9];
/** How far a chord rings into the next bar, as a share of the bar: enough to join them, not to smear. */
const RELEASE_SHARE = 0.55;
const DETUNE_CENTS = [-3, 3];

export function schedulePadChord({ ctx, output, pad, scaleStepHz, time, seconds, gain, brightness }: PadChord): void {
  const release = seconds * RELEASE_SHARE;
  const end = time + seconds + release;

  const envelope = ctx.createGain();
  envelope.gain.setValueAtTime(0.001, time);
  envelope.gain.linearRampToValueAtTime(gain, time + seconds * 0.4);
  envelope.gain.setValueAtTime(gain, time + seconds);
  envelope.gain.exponentialRampToValueAtTime(0.001, end);

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(pad.filterHz * (0.75 + brightness * 0.6), time);
  filter.connect(envelope);
  envelope.connect(output);

  const octave = Math.pow(2, pad.octaveShift ?? 1);
  const wave = instrument(ctx, 'mist');
  // Spread the two detuned voices while leaving the bass and melody in the centre.
  for (const cents of DETUNE_CENTS) {
    const side = ctx.createStereoPanner();
    side.pan.setValueAtTime(Math.sign(cents) * 0.56, time);
    side.connect(filter);
    for (const steps of VOICING_STEPS) {
      const osc = ctx.createOscillator();
      osc.setPeriodicWave(wave);
      osc.frequency.setValueAtTime(scaleStepHz(steps) * octave, time);
      osc.detune.setValueAtTime(cents, time);
      osc.connect(side);
      osc.start(time);
      osc.stop(end + 0.02);
    }
  }
}
