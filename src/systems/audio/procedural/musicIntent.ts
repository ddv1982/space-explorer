import type {
  MusicArrangementConfig,
  MusicArrangementSectionConfig,
  MusicEnergyProfileConfig,
  ProceduralMusicIntentConfig,
  ProceduralMusicTrackConfig,
} from '@/config/LevelsConfig';
import { seedHash } from '@/utils/seededRandom';
import { clamp } from './expression';

const NO_ARRANGEMENT: MusicArrangementSectionConfig = { phase: 'intro', barsDuration: 1, density: 1, energyLift: 0 };

/**
 * The arrangement section a bar falls in. A looping arrangement wraps; otherwise the last section
 * holds once the arrangement has played through.
 */
export function resolveArrangementForBar(
  config: MusicArrangementConfig | undefined,
  barIndex: number
): MusicArrangementSectionConfig {
  const sections = config?.sections ?? [];
  if (sections.length === 0) return NO_ARRANGEMENT;
  const cycleBars = sections.reduce((total, section) => total + section.barsDuration, 0);
  const bar = Math.max(0, Math.floor(barIndex));
  let remaining = config?.loop ? bar % cycleBars : Math.min(bar, cycleBars - 1);
  for (const section of sections) {
    if (remaining < section.barsDuration) return section;
    remaining -= section.barsDuration;
  }
  return sections[sections.length - 1];
}

interface MusicMeterStepContext {
  stepsPerBar: number;
  barIndex: number;
  stepInBar: number;
  barProgress: number;
  deterministicPulse: number;
}

function getDeterministicPulse(intent: ProceduralMusicIntentConfig, barIndex: number, stepInBar: number): number {
  const key = `${intent.deterministicSeed}:${barIndex}:${stepInBar}`;
  return seedHash(key) / 0xffffffff;
}

export function getTrackStepsPerBar(track: ProceduralMusicTrackConfig): number {
  const beatsPerBar = Math.max(1, Math.round(track.intent.timeSignature.beatsPerBar));
  const quarterNotesPerBar = beatsPerBar * (4 / track.intent.timeSignature.beatUnit);
  return Math.max(1, Math.round(track.stepsPerBeat * quarterNotesPerBar));
}

export function getMeterStepContext(track: ProceduralMusicTrackConfig, stepIndex: number): MusicMeterStepContext {
  const stepsPerBar = getTrackStepsPerBar(track);
  const barIndex = Math.floor(stepIndex / stepsPerBar);
  const stepInBar = ((stepIndex % stepsPerBar) + stepsPerBar) % stepsPerBar;

  return {
    stepsPerBar,
    barIndex,
    stepInBar,
    barProgress: stepInBar / stepsPerBar,
    deterministicPulse: getDeterministicPulse(track.intent, barIndex, stepInBar),
  };
}

export function resolveIntentEnergy(
  profile: MusicEnergyProfileConfig,
  barProgress: number,
  deterministicPulse: number
): number {
  const baseline = clamp(profile.baseline);
  const peak = Math.max(baseline, clamp(profile.peak));
  const delta = peak - baseline;
  const t = clamp(barProgress);

  if (delta === 0) {
    return baseline;
  }

  switch (profile.curve) {
    case 'steady':
      return baseline;
    case 'build':
      return baseline + delta * t;
    case 'build-release': {
      const triangle = t < 0.5 ? t * 2 : (1 - t) * 2;
      return baseline + delta * triangle;
    }
    case 'surge':
      return baseline + delta * clamp(t * 0.7 + deterministicPulse * 0.3);
    default:
      return baseline;
  }
}
