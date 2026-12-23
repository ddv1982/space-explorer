import type { ProceduralMusicLayerConfig, ProceduralMusicTrackConfig } from '@/config/LevelsConfig';
import type { Surface } from '@/config/surfaces';
import { getTrackStepsPerBar } from '@/systems/audio/procedural/musicIntent';
import { grid } from '@/config/levels/music/grid';

type Voice = NonNullable<ProceduralMusicLayerConfig['timbre']>;

// Leave each pluck room to decay. Bowed and breathy voices enter more gradually.
function phrase(
  timbre: Voice,
  pattern: ProceduralMusicLayerConfig['pattern'],
  octaveShift: number,
  gain: number,
  pan: number
): ProceduralMusicLayerConfig {
  const plucked = timbre === 'harp' || timbre === 'felt' || timbre === 'glass' || timbre === 'bell';
  return {
    waveform: 'sine',
    timbre,
    pattern,
    octaveShift,
    gain,
    durationSteps: plucked ? 7 : 11,
    filterHz: plucked ? 2700 : 1550,
    expression: {
      envelope: plucked
        ? { attack: 0.018, decay: 0.4, sustain: 0.26, release: 0.84, curve: 'hard' }
        : { attack: 0.39, decay: 0.23, sustain: 0.71, release: 0.82, curve: 'hard' },
      stereo: { pan },
    },
  };
}

// Each visit owns its mix. The scheduler reads new gains at the next onset,
// preserving the transport, ringing notes and reverb when the weather changes.
export function surfaceScore(stage: ProceduralMusicTrackConfig, world: Surface) {
  const cue = world.music;
  const steps = getTrackStepsPerBar(stage);
  const lead = phrase(cue.voice, grid(steps, cue.lead), cue.register, 0.021, -0.17);
  const pulse = phrase(cue.answer, grid(steps, cue.pulse), cue.register === 2 ? 1 : 2, 0.01, 0.25);
  const bass: ProceduralMusicLayerConfig = {
    waveform: 'sine',
    timbre: 'warm',
    pattern: grid(steps, [[0]]),
    durationSteps: steps * 0.78,
    gain: 0.047,
    octaveShift: -1,
    expression: { envelope: { attack: 0.22, sustain: 0.65, release: 0.9, curve: 'hard' } },
  };
  const pad = { gain: 0.012, filterHz: 980 };
  const track: ProceduralMusicTrackConfig = {
    intent: stage.intent,
    tempo: cue.tempo,
    stepsPerBeat: stage.stepsPerBeat,
    rootHz: 110,
    masterGain: 0.8,
    space: { reverb: 0.62, delay: 0.19 },
    pad,
    bass,
    lead,
    pulse,
  };
  let rest = 0,
    hush = 0,
    resumed = false;
  return {
    track,
    update(
      dt: number,
      light: {
        day: number;
        dusk: number;
        hour: number;
        storm: number;
        returning?: boolean;
        resonance?: number;
        shelter?: number;
        aura?: { hush: number };
      },
      idle: boolean,
      swell: boolean
    ) {
      const { day, dusk, storm, hour } = light;
      const dawn = hour < 12 ? dusk : 0;
      rest = idle && !swell ? Math.min(12, rest + dt) : Math.max(0, rest - 12 * dt);
      // Leave the ferryman and the water alone at the heart of the grotto.
      // Duck melodic voices in a squall while the original bass keeps time.
      // After a show, take up the quiet of the place as it is now, not as it was.
      const quiet = Math.max(light.shelter ?? 0, light.aura?.hush ?? 0);
      hush += (quiet - hush) * (resumed ? 1 : 1 - Math.exp(-dt * 2));
      resumed = false;
      const echo = light.returning ? 0.005 : 0;
      const resonance = world.event === 'choir' ? (light.resonance ?? 0) : 0;
      track.masterGain = hush > 0.99 ? 0 : 0.8 * (1 - hush) * (1 - (0.54 * Math.max(0, rest - 4)) / 8);
      bass.gain = 0.041 + 0.022 * storm;
      pad.filterHz = 580 + 460 * day + 380 * dawn;
      pad.gain = 0.01 + 0.003 * day + 0.003 * dusk + 0.003 * Number(swell);
      lead.gain = (0.015 + 0.006 * day + 0.004 * dawn + 0.006 * Number(swell)) * (1 - 0.88 * storm);
      pulse.gain = (0.006 + echo + 0.014 * resonance + 0.007 * (1 - day) + 0.007 * Number(swell)) * (1 - storm);
    },
    reprise() {
      rest = 0;
      resumed = true;
      track.masterGain = 0.86;
    },
  };
}
