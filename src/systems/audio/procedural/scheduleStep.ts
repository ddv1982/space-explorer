import type {
  MusicNoiseCharacterConfig,
  ProceduralMusicLayerConfig,
  ProceduralMusicTrackConfig,
} from '@/config/LevelsConfig';
import { scheduleDrum } from './drums';
import { getIntensityBlend } from './expression';
import { resolveHarmonicContext } from './harmony';
import { getMeterStepContext, resolveArrangementForBar, resolveIntentEnergy } from './musicIntent';
import { resolveLayerRhythmScheduling } from './rhythm';
import { scheduleLayer, scheduleNoise, schedulePadChord } from './synthesis';

export const MINIMUM_MUSIC_INTENSITY = 0.2;
export const MAXIMUM_MUSIC_INTENSITY = 1.2;
/** How far to push the dynamics and modulation. */
const MUSIC_CREATIVITY_DRIVE = 1.2;

/** Intensity range over which a layer fades in below its `enterAt`. */
const ENTRY_FADE = 0.15;
const DRUM_ENTRY = { kick: 0.2, hat: 0.35, snare: 0.55 } as const;

export interface MusicStepOutput {
  ctx: BaseAudioContext;
  /** Bass and kick: straight to the mix. */
  dry: AudioNode;
  /** Everything else: also feeds the reverb and echo. */
  space: AudioNode;
  getNoiseBuffer: (color?: MusicNoiseCharacterConfig['color']) => AudioBuffer | null;
}

export function getMusicStepSeconds(track: ProceduralMusicTrackConfig): number {
  return 60 / track.tempo / track.stepsPerBeat;
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function buildSchedulingStepPlan(params: {
  readonly track: ProceduralMusicTrackConfig;
  readonly stepIndex: number;
  readonly creativityDrive: number;
  readonly musicIntensity: number;
  readonly minimumMusicIntensity: number;
  readonly maximumMusicIntensity: number;
}) {
  const meterStepContext = getMeterStepContext(params.track, params.stepIndex);
  const harmonicContext = resolveHarmonicContext(params.track, meterStepContext.barIndex);
  const arrangement = resolveArrangementForBar(params.track.intent.descriptors.arrangement, meterStepContext.barIndex);
  const stepDuration = getMusicStepSeconds(params.track);
  const intentEnergy = resolveIntentEnergy(
    params.track.intent.descriptors.energyProfile,
    meterStepContext.barProgress,
    meterStepContext.deterministicPulse
  );
  const arrangementEnergy = clamp01(intentEnergy * (1 + (arrangement.density - 1) * 0.35) + arrangement.energyLift);
  const shapedIntensity = Math.min(
    params.maximumMusicIntensity,
    Math.max(params.minimumMusicIntensity, params.musicIntensity * (0.78 + arrangementEnergy * 0.44))
  );
  return {
    meterStepContext,
    chordToneHz: harmonicContext.chordToneHz,
    keyToneHz: harmonicContext.keyToneHz,
    scaleStepHz: harmonicContext.scaleStepHz,
    stepDuration,
    density: clamp01(arrangement.density),
    intensityBlend: getIntensityBlend(shapedIntensity, params.minimumMusicIntensity, params.maximumMusicIntensity),
    creativityDrive: params.creativityDrive * (0.9 + meterStepContext.deterministicPulse * 0.2),
    gainMultipliers: {
      bass: arrangement.layerGainMultipliers?.bass ?? 1,
      pulse: arrangement.layerGainMultipliers?.pulse ?? 1,
      lead: arrangement.layerGainMultipliers?.lead ?? 1,
      noise: arrangement.layerGainMultipliers?.noise ?? 1,
    },
  };
}

/** 0 while the music is calmer than the layer's entry point, rising to 1 at `enterAt`. */
export function getLayerPresence(intensityBlend: number, enterAt = 0): number {
  if (enterAt <= 0) return 1;
  return Math.min(1, Math.max(0, (intensityBlend - (enterAt - ENTRY_FADE)) / ENTRY_FADE));
}

/** Schedules every voice that sounds on one sequencer step. */
export function scheduleTrackStep(
  out: MusicStepOutput,
  track: ProceduralMusicTrackConfig,
  stepIndex: number,
  time: number,
  musicIntensity: number,
  accompaniment = 1
): void {
  if (!track.masterGain) return;
  const plan = buildSchedulingStepPlan({
    track,
    stepIndex,
    creativityDrive: MUSIC_CREATIVITY_DRIVE,
    musicIntensity,
    minimumMusicIntensity: MINIMUM_MUSIC_INTENSITY,
    maximumMusicIntensity: MAXIMUM_MUSIC_INTENSITY,
  });
  const { ctx } = out;
  const { meterStepContext: meter, intensityBlend, creativityDrive, stepDuration, density } = plan;

  const tones: Array<[ProceduralMusicLayerConfig | undefined, number, AudioNode]> = [
    [track.bass, plan.gainMultipliers.bass, out.dry],
    [track.pulse, plan.gainMultipliers.pulse * accompaniment, out.space],
    [track.lead, plan.gainMultipliers.lead, out.space],
  ];
  for (const [layer, gainMultiplier, output] of tones) {
    if (!layer) continue;
    const presence = getLayerPresence(intensityBlend, layer.enterAt);
    // Thin the accompaniment without cutting holes in the melody or losing the downbeat.
    const rhythm = resolveLayerRhythmScheduling(layer.rhythm, meter, {
      density: layer === track.pulse ? density : 1,
      gainMultiplier,
    });
    if (gainMultiplier === 0 || presence <= 0 || !rhythm.shouldTrigger) continue;

    scheduleLayer({
      ctx,
      musicGain: output,
      track,
      layer,
      stepIndex: rhythm.patternStepIndex,
      toneHz: layer === track.lead ? plan.keyToneHz : plan.chordToneHz,
      time,
      stepDuration,
      intensityBlend,
      creativityDrive,
      gainScale: rhythm.gainScale * presence,
    });
  }

  if (track.noise) {
    const presence = getLayerPresence(intensityBlend, track.noise.enterAt);
    const rhythm = resolveLayerRhythmScheduling(track.noise.rhythm, meter, {
      density,
      gainMultiplier: plan.gainMultipliers.noise,
    });
    if (presence > 0 && rhythm.shouldTrigger) {
      scheduleNoise({
        ctx,
        musicGain: out.space,
        track,
        noiseLayer: track.noise,
        stepIndex: rhythm.patternStepIndex,
        time,
        stepDuration,
        intensityBlend,
        creativityDrive,
        gainScale: rhythm.gainScale * presence,
        getNoiseBuffer: out.getNoiseBuffer,
      });
    }
  }

  if (track.pad && meter.stepInBar === 0) {
    schedulePadChord({
      ctx,
      output: out.space,
      pad: track.pad,
      scaleStepHz: plan.scaleStepHz,
      time,
      seconds: stepDuration * meter.stepsPerBar,
      gain: track.pad.gain * track.masterGain,
      brightness: intensityBlend,
    });
  }

  if (track.drums) {
    const { drums } = track;
    const noise = out.getNoiseBuffer('white');
    for (const voice of ['kick', 'snare', 'hat'] as const) {
      const pattern = drums[voice];
      if (voice === 'hat' && accompaniment < 0.5) continue;
      const velocity = pattern.length > 0 ? pattern[meter.stepInBar % pattern.length] : 0;
      const presence = getLayerPresence(intensityBlend, DRUM_ENTRY[voice]);
      if (velocity <= 0 || presence <= 0) continue;

      scheduleDrum(voice, {
        ctx,
        output: voice === 'kick' ? out.dry : out.space,
        noise,
        kit: drums.kit,
        time,
        gain:
          drums.gain *
          track.masterGain *
          velocity *
          presence *
          (voice === 'hat' ? 0.5 : voice === 'snare' ? 0.6 * (0.4 + 0.6 * accompaniment) : 1),
      });
    }
  }
}
