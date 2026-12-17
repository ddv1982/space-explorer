import type {
  MusicModulationConfig,
  MusicNoiseCharacterConfig,
  MusicPadConfig,
  ProceduralMusicLayerConfig,
  ProceduralMusicLayerExpressionConfig,
  ProceduralMusicTrackConfig,
  ProceduralNoiseLayerConfig,
  ProceduralNoiseLayerExpressionConfig,
} from '@/config/LevelsConfig';
import { clamp, getAccentScale, getEnvelopeShape, resolveLayerExpression, resolveNoiseExpression } from './expression';

type Timbre = NonNullable<ProceduralMusicLayerConfig['timbre']>;

// Relative harmonic amplitudes. Keep the low harmonics of Dawn's soft lead and drifting pads.
const partials: Record<Timbre, number[]> = {
  felt: [0, 1, 0.43, 0.18, 0.07, 0.03, 0.044, 0.014],
  glass: [0, 1, 0.045, 0.02, 0.14, 0, 0.03, 0, 0.055],
  harp: [0, 1, 0.47, 0.16, 0.12, 0.08, 0.04, 0.025, 0.02],
  choir: [0, 1, 0.085, 0.38, 0.16, 0.075, 0.04, 0.02],
  cello: [0, 1, 0.56, 0.45, 0.28, 0.21, 0.16, 0.14, 0.08, 0.046, 0.023],
  flute: [0, 1, 0.13, 0.028, 0.041, 0.013],
  brass: [0, 1, 0.74, 0.62, 0.47, 0.38, 0.24, 0.14, 0.1, 0.07, 0.042, 0.024],
  warm: [0, 1, 0.34, 0.15, 0.062, 0.032],
  signal: [0, 1, 0.19, 0.06, 0.016],
  bell: [0, 1, 0.25, 0.085, 0.01, 0.047, 0, 0.022],
  reed: [0, 1, 0.24, 0.33, 0.09, 0.11, 0.047, 0.035],
  mist: [0, 1, 0.22, 0.134, 0.046, 0.05, 0.024, 0.012],
};
const instrumentCache = new WeakMap<BaseAudioContext, Map<Timbre, PeriodicWave>>();

function instrument(ctx: BaseAudioContext, timbre: Timbre): PeriodicWave {
  let bank = instrumentCache.get(ctx);
  if (!bank) instrumentCache.set(ctx, (bank = new Map()));
  let wave = bank.get(timbre);
  if (!wave) {
    const amplitudes = Float32Array.from(partials[timbre]);
    wave = ctx.createPeriodicWave(new Float32Array(amplitudes.length), amplitudes);
    bank.set(timbre, wave);
  }
  return wave;
}

function applyModulation(
  ctx: BaseAudioContext,
  modulation: MusicModulationConfig | undefined,
  target: AudioParam,
  baseValue: number,
  time: number,
  duration: number,
  depthScale = 1
): void {
  if (!modulation?.target || !modulation.depth || !modulation.rateHz) return;
  const waveform = modulation.waveform === 'random' ? 'triangle' : (modulation.waveform ?? 'sine');
  const lfo = ctx.createOscillator();
  const lfoGain = ctx.createGain();
  lfo.type = waveform;
  lfo.frequency.setValueAtTime(modulation.rateHz, time);
  lfoGain.gain.setValueAtTime(modulation.depth * depthScale, time);
  target.setValueAtTime(baseValue, time);
  lfo.connect(lfoGain);
  lfoGain.connect(target);
  lfo.start(time);
  lfo.stop(time + duration + 0.08);
}

function createPanner(
  ctx: BaseAudioContext,
  basePan: number,
  stereo: ProceduralMusicLayerExpressionConfig['stereo'],
  time: number,
  duration: number,
  intensityBlend: number,
  creativityDrive: number
): StereoPannerNode | null {
  if (!stereo || (Math.abs(basePan) < 0.001 && (stereo.width ?? 0) <= 0)) return null;
  const panner = ctx.createStereoPanner();
  const width = clamp((stereo.width ?? 0) * (0.62 + creativityDrive * 0.56), 0, 1);
  const phaseOffset = stereo.phaseOffset ?? 0;
  const startingPan = clamp(basePan + Math.sin(phaseOffset * Math.PI * 2) * width * 0.35, -1, 1);
  panner.pan.setValueAtTime(startingPan, time);
  if (width > 0 && (stereo.rateHz ?? 0) > 0) {
    const panLfo = ctx.createOscillator();
    const panDepth = ctx.createGain();
    panLfo.type = 'sine';
    panLfo.frequency.setValueAtTime(
      (stereo.rateHz ?? 0) * (0.72 + intensityBlend * 0.42 + creativityDrive * 0.3),
      time
    );
    panDepth.gain.setValueAtTime(width * (0.3 + intensityBlend * 0.45), time);
    panLfo.connect(panDepth);
    panDepth.connect(panner.pan);
    panLfo.start(time);
    panLfo.stop(time + duration + 0.08);
  }
  return panner;
}

function deriveToneVoicePlan({
  track,
  layer,
  frequency,
  stepIndex,
  time,
  duration,
  intensityBlend,
  creativityDrive,
  gainScale,
}: {
  track: ProceduralMusicTrackConfig;
  layer: ProceduralMusicLayerConfig;
  frequency: number;
  stepIndex: number;
  time: number;
  duration: number;
  intensityBlend: number;
  creativityDrive: number;
  gainScale: number;
}) {
  const expression = resolveLayerExpression(track.expression, layer.expression);
  const envelope = getEnvelopeShape(duration, layer.waveform, expression?.envelope);
  const accentScale = getAccentScale(stepIndex, expression?.accent) * (0.72 + creativityDrive * 0.38);
  const basePan = clamp(expression?.stereo?.pan ?? 0, -1, 1);
  const attackPeak = layer.gain * track.masterGain * gainScale * accentScale * (0.9 + intensityBlend * 0.18);
  const sustainGain = Math.max(attackPeak * envelope.sustain, 0.001);
  const attackEnd = time + envelope.attack;
  const decayEnd = attackEnd + envelope.decay;
  const releaseStart = Math.max(decayEnd, time + Math.max(duration - envelope.release, duration * 0.45));
  const stopTime = releaseStart + envelope.release + 0.04;
  const voiceCount = frequency > 180 && intensityBlend + creativityDrive * 0.26 > 0.45 ? 2 : 1;
  const voiceSpread = (voiceCount - 1) * (5 + intensityBlend * 5);
  const modulationDuration = duration + envelope.release;
  const needsFilter = Boolean(layer.filterHz) || expression?.modulation?.target === 'filter';
  const baseFilterHz = layer.filterHz ?? Math.max(frequency * 4, 900);
  const filterHz = baseFilterHz * (0.88 + intensityBlend * 0.35);
  const filterQ = 0.7 + intensityBlend * 1.4;
  return {
    expression,
    envelope,
    basePan,
    attackPeak,
    sustainGain,
    attackEnd,
    decayEnd,
    releaseStart,
    stopTime,
    voiceCount,
    voiceSpread,
    modulationDuration,
    needsFilter,
    filterHz,
    filterQ,
  };
}

function deriveNoisePlan({
  track,
  noiseLayer,
  stepIndex,
  stepDuration,
  intensityBlend,
  creativityDrive,
  gainScale,
}: {
  track: ProceduralMusicTrackConfig;
  noiseLayer: ProceduralNoiseLayerConfig;
  stepIndex: number;
  stepDuration: number;
  intensityBlend: number;
  creativityDrive: number;
  gainScale: number;
}): {
  expression: ProceduralNoiseLayerExpressionConfig | undefined;
  noiseColor: MusicNoiseCharacterConfig['color'] | undefined;
  duration: number;
  modulationDuration: number;
  peakGain: number;
  playbackRate: number;
  pannerBasePan: number;
  highpassHz: number;
  bandpassHz: number;
  filterQ: number;
} {
  const expression = resolveNoiseExpression(track.expression, noiseLayer.expression);
  const noiseCharacter = expression?.noiseCharacter;
  const accentScale = getAccentScale(stepIndex, expression?.accent) * (0.78 + creativityDrive * 0.34);
  const texture = noiseCharacter?.texture ?? 'smooth';
  const burst = (noiseCharacter?.burst ?? 0) + creativityDrive * 0.12;
  const drift = noiseCharacter?.drift ?? 0;
  const durationMultiplier = texture === 'shimmer' ? 0.55 : texture === 'grainy' ? 0.68 : 0.9;
  const duration = Math.max(stepDuration * noiseLayer.durationSteps * durationMultiplier, 0.04);
  return {
    expression,
    noiseColor: noiseCharacter?.color,
    duration,
    modulationDuration: stepDuration * noiseLayer.durationSteps,
    peakGain:
      noiseLayer.gain * track.masterGain * gainScale * accentScale * (0.8 + intensityBlend * 0.45 + burst * 0.8),
    playbackRate: 1 + burst * 0.06 + intensityBlend * 0.03,
    pannerBasePan: clamp(expression?.stereo?.pan ?? 0, -1, 1),
    highpassHz: texture === 'shimmer' ? 1800 : texture === 'grainy' ? 900 : 250,
    bandpassHz:
      noiseLayer.filterHz * (1 + drift * Math.sin(stepIndex * 0.65) + intensityBlend * 0.18 + creativityDrive * 0.12),
    filterQ: texture === 'shimmer' ? 1.8 : texture === 'grainy' ? 1.2 : 0.8,
  };
}

/** Root, fifth, ninth and tenth, counted in scale steps so each chord gets the third and fifth of its own scale. */
const PAD_VOICING_STEPS = [0, 4, 8, 9];
const PAD_RELEASE_SHARE = 0.55;
const PAD_DETUNE_CENTS = [-3, 3];

export function schedulePadChord({
  ctx,
  output,
  pad,
  scaleStepHz,
  time,
  seconds,
  gain,
  brightness,
}: {
  ctx: BaseAudioContext;
  output: AudioNode;
  pad: MusicPadConfig;
  scaleStepHz: (steps: number) => number;
  time: number;
  seconds: number;
  gain: number;
  brightness: number;
}): void {
  const release = seconds * PAD_RELEASE_SHARE;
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
  const wave = instrument(ctx, pad.timbre ?? 'mist');
  for (const cents of PAD_DETUNE_CENTS) {
    const side = ctx.createStereoPanner();
    side.pan.setValueAtTime(Math.sign(cents) * 0.56, time);
    side.connect(filter);
    for (const steps of PAD_VOICING_STEPS) {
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

interface ToneLayerArgs {
  ctx: BaseAudioContext;
  musicGain: AudioNode;
  track: ProceduralMusicTrackConfig;
  layer: ProceduralMusicLayerConfig;
  stepIndex: number;
  toneHz: (semitones: number) => number;
  time: number;
  stepDuration: number;
  intensityBlend: number;
  creativityDrive: number;
  gainScale?: number;
}

interface NoiseLayerArgs {
  ctx: BaseAudioContext;
  musicGain: AudioNode;
  track: ProceduralMusicTrackConfig;
  noiseLayer: ProceduralNoiseLayerConfig;
  stepIndex: number;
  time: number;
  stepDuration: number;
  intensityBlend: number;
  creativityDrive: number;
  gainScale?: number;
  getNoiseBuffer: (color?: MusicNoiseCharacterConfig['color']) => AudioBuffer | null;
}

function scheduleTone({
  ctx,
  musicGain,
  track,
  layer,
  frequency,
  stepIndex,
  time,
  duration,
  intensityBlend,
  creativityDrive,
  gainScale = 1,
}: ToneLayerArgs & { frequency: number; duration: number }): void {
  const tonePlan = deriveToneVoicePlan({
    track,
    layer,
    frequency,
    stepIndex,
    time,
    duration,
    intensityBlend,
    creativityDrive,
    gainScale,
  });
  const noteGain = ctx.createGain();
  const panner = createPanner(
    ctx,
    tonePlan.basePan,
    tonePlan.expression?.stereo,
    time,
    tonePlan.modulationDuration,
    intensityBlend,
    creativityDrive
  );

  noteGain.gain.setValueAtTime(0.001, time);
  if (tonePlan.envelope.curve === 'hard') {
    noteGain.gain.linearRampToValueAtTime(tonePlan.attackPeak, tonePlan.attackEnd);
  } else {
    noteGain.gain.exponentialRampToValueAtTime(Math.max(tonePlan.attackPeak, 0.001), tonePlan.attackEnd);
  }
  noteGain.gain.linearRampToValueAtTime(tonePlan.sustainGain, tonePlan.decayEnd);
  noteGain.gain.setValueAtTime(tonePlan.sustainGain, tonePlan.releaseStart);
  noteGain.gain.exponentialRampToValueAtTime(0.001, tonePlan.releaseStart + tonePlan.envelope.release);

  let filter: BiquadFilterNode | null = null;
  if (tonePlan.needsFilter) {
    filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(tonePlan.filterHz, time);
    filter.Q.setValueAtTime(tonePlan.filterQ, time);
    filter.connect(noteGain);
  }

  if (panner) {
    noteGain.connect(panner);
    panner.connect(musicGain);
  } else {
    noteGain.connect(musicGain);
  }

  for (let voiceIndex = 0; voiceIndex < tonePlan.voiceCount; voiceIndex++) {
    const osc = ctx.createOscillator();
    if (layer.timbre) osc.setPeriodicWave(instrument(ctx, layer.timbre));
    else osc.type = layer.waveform;
    osc.frequency.setValueAtTime(frequency, time);

    const centeredIndex = voiceIndex - (tonePlan.voiceCount - 1) / 2;
    const detune = (layer.detune ?? 0) + centeredIndex * tonePlan.voiceSpread;
    if (detune !== 0) {
      osc.detune.setValueAtTime(detune, time);
    }

    osc.connect(filter ?? noteGain);

    if (tonePlan.expression?.modulation?.target === 'pitch') {
      applyModulation(
        ctx,
        tonePlan.expression.modulation,
        osc.detune,
        detune,
        time,
        tonePlan.modulationDuration,
        1 + intensityBlend * 0.15 + creativityDrive * 0.3
      );
    }

    osc.start(time);
    osc.stop(tonePlan.stopTime);
  }

  if (tonePlan.expression?.modulation?.target === 'gain') {
    applyModulation(
      ctx,
      tonePlan.expression.modulation,
      noteGain.gain,
      tonePlan.sustainGain,
      Math.max(tonePlan.decayEnd, time + 0.01),
      Math.max(tonePlan.stopTime - tonePlan.decayEnd, 0.05),
      tonePlan.attackPeak * 0.45 * (0.52 + intensityBlend * 0.46 + creativityDrive * 0.3)
    );
  }

  if (filter && tonePlan.expression?.modulation?.target === 'filter') {
    applyModulation(
      ctx,
      tonePlan.expression.modulation,
      filter.frequency,
      filter.frequency.value,
      time,
      tonePlan.modulationDuration,
      1 + intensityBlend * 0.35 + creativityDrive * 0.32
    );
  }

  if (panner && tonePlan.expression?.modulation?.target === 'pan') {
    applyModulation(
      ctx,
      tonePlan.expression.modulation,
      panner.pan,
      panner.pan.value,
      time,
      tonePlan.modulationDuration,
      1
    );
  }
}

export function scheduleLayer(args: ToneLayerArgs): void {
  const note = args.layer.pattern[args.stepIndex % args.layer.pattern.length];
  if (note === null) {
    return;
  }

  const frequency = args.toneHz(note) * Math.pow(2, args.layer.octaveShift ?? 0);
  // Let a held note sing into the rests, but articulate a quick answer separately.
  const { pattern, durationSteps } = args.layer;
  let length = durationSteps;
  for (let i = 1; i < durationSteps; i++) {
    if (pattern[(args.stepIndex + i) % pattern.length] !== null) {
      length = i;
      break;
    }
  }
  const duration = Math.max(args.stepDuration * length * 0.96, 0.04);

  scheduleTone({ ...args, frequency, duration });
}

export function scheduleNoise({
  ctx,
  musicGain,
  track,
  noiseLayer,
  stepIndex,
  time,
  stepDuration,
  intensityBlend,
  creativityDrive,
  gainScale = 1,
  getNoiseBuffer,
}: NoiseLayerArgs): void {
  const shouldPlay = noiseLayer.pattern[stepIndex % noiseLayer.pattern.length] === 1;
  if (!shouldPlay) {
    return;
  }

  const noisePlan = deriveNoisePlan({
    track,
    noiseLayer,
    stepIndex,
    stepDuration,
    intensityBlend,
    creativityDrive,
    gainScale,
  });
  const expression = noisePlan.expression;
  const buffer = getNoiseBuffer(noisePlan.noiseColor);
  if (!buffer) {
    return;
  }

  const source = ctx.createBufferSource();
  source.buffer = buffer;

  const highpass = ctx.createBiquadFilter();
  highpass.type = 'highpass';

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(noiseLayer.filterHz * (0.9 + intensityBlend * 0.3), time);
  filter.Q.setValueAtTime(0.5, time);

  const gain = ctx.createGain();
  const panner = createPanner(
    ctx,
    noisePlan.pannerBasePan,
    expression?.stereo,
    time,
    noisePlan.modulationDuration,
    intensityBlend,
    creativityDrive
  );

  source.playbackRate.setValueAtTime(noisePlan.playbackRate, time);
  highpass.frequency.setValueAtTime(noisePlan.highpassHz, time);
  filter.frequency.setValueAtTime(Math.max(noisePlan.bandpassHz, noisePlan.highpassHz + 40), time);
  filter.Q.setValueAtTime(noisePlan.filterQ, time);

  // Closed until the burst starts, for the same reason as the drums.
  gain.gain.value = 0;
  gain.gain.setValueAtTime(0.001, time);
  gain.gain.linearRampToValueAtTime(noisePlan.peakGain, time + Math.min(0.02, noisePlan.duration * 0.35));
  gain.gain.exponentialRampToValueAtTime(0.001, time + noisePlan.duration);

  source.connect(highpass);
  highpass.connect(filter);
  filter.connect(gain);
  if (panner) {
    gain.connect(panner);
    panner.connect(musicGain);
  } else {
    gain.connect(musicGain);
  }

  if (expression?.modulation?.target === 'filter') {
    applyModulation(
      ctx,
      expression.modulation,
      filter.frequency,
      filter.frequency.value,
      time,
      noisePlan.duration,
      1 + intensityBlend * 0.35 + creativityDrive * 0.32
    );
  }

  if (panner && expression?.modulation?.target === 'pan') {
    applyModulation(ctx, expression.modulation, panner.pan, panner.pan.value, time, noisePlan.duration, 1);
  }

  source.start(time);
  source.stop(time + noisePlan.duration + 0.02);
}
