import type {
  MusicNoiseCharacterConfig,
  ProceduralMusicLayerConfig,
  ProceduralMusicTrackConfig,
} from '@/config/LevelsConfig';
import { scheduleDrum } from './drums';
import { clamp, getIntensityBlend } from './expression';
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

function stepDynamics(
  track: ProceduralMusicTrackConfig,
  meter: ReturnType<typeof getMeterStepContext>,
  intensity: number
) {
  const { descriptors } = track.intent;
  const arrangement = resolveArrangementForBar(descriptors.arrangement, meter.barIndex);
  const energy = resolveIntentEnergy(descriptors.energyProfile, meter.barProgress, meter.deterministicPulse);
  const shapedEnergy = clamp(energy * (1 + (arrangement.density - 1) * 0.35) + arrangement.energyLift);
  const shapedIntensity = clamp(
    intensity * (0.78 + shapedEnergy * 0.44),
    MINIMUM_MUSIC_INTENSITY,
    MAXIMUM_MUSIC_INTENSITY
  );
  return {
    density: clamp(arrangement.density),
    intensityBlend: getIntensityBlend(shapedIntensity, MINIMUM_MUSIC_INTENSITY, MAXIMUM_MUSIC_INTENSITY),
    creativityDrive: MUSIC_CREATIVITY_DRIVE * (0.9 + meter.deterministicPulse * 0.2),
    gains: arrangement.layerGainMultipliers,
  };
}

/** 0 while the music is calmer than the layer's entry point, rising to 1 at `enterAt`. */
export function getLayerPresence(intensityBlend: number, enterAt = 0): number {
  if (enterAt <= 0) return 1;
  return clamp((intensityBlend - (enterAt - ENTRY_FADE)) / ENTRY_FADE);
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
  const { ctx } = out;
  const meter = getMeterStepContext(track, stepIndex);
  const harmony = resolveHarmonicContext(track, meter.barIndex);
  const stepDuration = getMusicStepSeconds(track);
  const { intensityBlend, creativityDrive, density, gains } = stepDynamics(track, meter, musicIntensity);

  const tones: Array<[ProceduralMusicLayerConfig | undefined, number, AudioNode]> = [
    [track.bass, gains?.bass ?? 1, out.dry],
    [track.pulse, (gains?.pulse ?? 1) * accompaniment, out.space],
    [track.lead, gains?.lead ?? 1, out.space],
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
      toneHz: layer === track.lead ? harmony.keyToneHz : harmony.chordToneHz,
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
      gainMultiplier: gains?.noise ?? 1,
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
      scaleStepHz: harmony.scaleStepHz,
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
