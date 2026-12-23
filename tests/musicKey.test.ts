import { describe, expect, test } from 'bun:test';

import type { ProceduralMusicTrackConfig } from '../src/config/LevelsConfig';
import { surfaces } from '../src/config/surfaces';
import { surfaceScore } from '../src/scenes/surface/music';
import { LEVELS } from '../src/config/levels/registry';
import { resolveHarmonicContext } from '../src/systems/audio/procedural/harmony';
import { getTrackStepsPerBar } from '../src/systems/audio/procedural/musicIntent';
import { scheduleTrackStep } from '../src/systems/audio/procedural/scheduleStep';

/** Stands in for an AudioContext and records the pitch of every audible oscillator (LFOs run below 20 Hz). */
function createRecordingContext(): { ctx: BaseAudioContext; pitches: number[] } {
  const pitches: number[] = [];
  const param = { value: 0 };
  const node = (onPitch?: (hz: number) => void): unknown =>
    new Proxy(
      {},
      {
        get: (_target, key) => {
          if (key === 'frequency' && onPitch) {
            return new Proxy(param, { get: () => (hz: number) => onPitch(hz) });
          }
          return key === 'setPeriodicWave' || key === 'connect' || key === 'start' || key === 'stop'
            ? () => undefined
            : new Proxy(param, { get: (target, name) => (name === 'value' ? target.value : () => undefined) });
        },
        set: () => true,
      }
    );
  const ctx = new Proxy(
    {},
    {
      get: (_target, key) => {
        if (key === 'currentTime') return 0;
        if (key === 'createOscillator') return () => node((hz) => hz >= 20 && pitches.push(hz));
        return () => node();
      },
    }
  ) as BaseAudioContext;
  return { ctx, pitches };
}

function pitchClassesOf(track: ProceduralMusicTrackConfig, bars: number): Set<number> {
  const { ctx, pitches } = createRecordingContext();
  const output = { ctx, dry: {} as AudioNode, space: {} as AudioNode, getNoiseBuffer: () => null };
  // Drums are un-pitched; without them every oscillator is a bass, arpeggio, lead or pad note.
  const pitched = { ...track, drums: undefined };
  for (let step = 0; step < bars * getTrackStepsPerBar(track); step++) {
    scheduleTrackStep(output, pitched, step, step * 0.1, 1.2);
  }

  expect(pitches.length).toBeGreaterThan(bars);
  return new Set(
    pitches.map((hz) => {
      const semitones = 12 * Math.log2(hz / track.rootHz);
      expect(Math.abs(semitones - Math.round(semitones))).toBeLessThan(1e-6);
      return ((Math.round(semitones) % 12) + 12) % 12;
    })
  );
}

const MODES: Record<string, number[]> = {
  ionian: [0, 2, 4, 5, 7, 9, 11],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  aeolian: [0, 2, 3, 5, 7, 8, 10],
  locrian: [0, 1, 3, 5, 6, 8, 10],
  'phrygian-dominant': [0, 1, 4, 5, 7, 8, 10],
  ultralocrian: [0, 1, 3, 4, 6, 8, 10],
};

describe('music key', () => {
  const tracks = LEVELS.flatMap((level) => [
    [`${level.name}: stage`, level.music.stage] as const,
    [`${level.name}: boss`, level.music.boss] as const,
  ]);

  test.each(tracks)('%s plays every bass, arpeggio, lead and pad note in its own scale', (_name, track) => {
    const scale = MODES[track.intent.descriptors.mode];
    expect(scale).toBeDefined();
    for (const pitchClass of pitchClassesOf(track, 16)) {
      expect(scale).toContain(pitchClass);
    }
  });

  test('each surface phrase fits the local meter and its chimes agree with the lead scale', () => {
    for (const [i, world] of surfaces.entries()) {
      const { track } = surfaceScore(LEVELS[i].music.stage, world);
      const bar = getTrackStepsPerBar(track);
      const { keyToneHz } = resolveHarmonicContext(track, 0);
      for (const row of [...world.music.lead, ...world.music.pulse]) expect(row.length * 2).toBeLessThanOrEqual(bar);
      expect(track.lead?.pattern.length).toBe(8 * bar);
      for (const note of [...world.chord, ...track.lead!.pattern]) {
        if (note !== null) expect(keyToneHz(note), world.title).toBeCloseTo(track.rootHz * 2 ** (note / 12));
      }
    }
  });

  test('a parked visit keeps the score audible and swells on a discovery without changing the combat track', () => {
    const stage = LEVELS[1].music.stage,
      gain = stage.masterGain;
    const music = surfaceScore(stage, surfaces[1]);
    const night = { hour: 0, day: 0, dusk: 0, storm: 0 };
    const { ctx, pitches } = createRecordingContext();
    const out = { ctx, dry: {} as AudioNode, space: {} as AudioNode, getNoiseBuffer: () => null };
    music.update(15, night, true, false);
    scheduleTrackStep(out, music.track, 0, 0, 0.35);
    expect(pitches.length).toBeGreaterThan(0);
    const quiet = music.track.masterGain;
    expect(quiet).toBeGreaterThan(0);
    music.update(1, night, true, true);
    expect(music.track.masterGain).toBeGreaterThan(quiet);
    expect(stage.masterGain).toBe(gain);
  });

  test('after a replay the score takes up the quiet of the place, not the hush it left', () => {
    const music = surfaceScore(LEVELS[0].music.stage, surfaces[0]);
    const sky = { hour: 20, day: 0, dusk: 0, storm: 0 };
    music.update(5, { ...sky, aura: { hush: 1 } }, false, false);
    expect(music.track.masterGain).toBeLessThan(0.05);
    music.reprise();
    music.update(1 / 60, { ...sky, aura: { hush: 0 } }, false, false);
    expect(music.track.masterGain).toBeGreaterThan(0.7);
    music.reprise();
    music.update(1 / 60, { ...sky, shelter: 1 }, false, false);
    expect(music.track.masterGain).toBe(0);
  });

  test('the falls leave room for the ferry call and the score resumes outside', () => {
    const music = surfaceScore(LEVELS[0].music.stage, surfaces[0]);
    const sky = { hour: 12, day: 1, dusk: 0, storm: 0, shelter: 1 };
    const { ctx, pitches } = createRecordingContext();
    const out = { ctx, dry: {} as AudioNode, space: {} as AudioNode, getNoiseBuffer: () => null };
    music.update(3, sky, false, false);
    scheduleTrackStep(out, music.track, 0, 0, 0.35);
    expect(pitches).toHaveLength(0);
    music.update(1, { ...sky, shelter: 0 }, false, false);
    scheduleTrackStep(out, music.track, 0, 1, 0.35);
    expect(pitches.length).toBeGreaterThan(0);
  });

  test('the opening melody carries across a chord change and returns after eight bars', () => {
    const score = LEVELS[0].music.stage;
    const track = {
      ...score,
      bass: { ...score.bass, pattern: [null] },
      pulse: undefined,
      pad: undefined,
      drums: undefined,
    };
    const { ctx, pitches } = createRecordingContext();
    const out = { ctx, dry: {} as AudioNode, space: {} as AudioNode, getNoiseBuffer: () => null };
    // Two oscillators per note. The second bar answers E, B, C# with G#, A over a new bass.
    for (let step = 0; step < 32; step++) scheduleTrackStep(out, track, step, step * 0.1, 1);
    scheduleTrackStep(out, track, 8 * getTrackStepsPerBar(track), 13, 1);
    expect(pitches.filter((_, i) => i % 2 === 0).map((hz) => Math.round(12 * Math.log2(hz / 440)))).toEqual([
      -5, 2, 4, -1, 0, -5,
    ]);
  });

  test('a chord tone off the scale moves to the nearest scale tone, a tie going down', () => {
    const track = LEVELS[0].music.stage;
    const tone = (bar: number, semitones: number): number =>
      Math.round(12 * Math.log2(resolveHarmonicContext(track, bar).chordToneHz(semitones) / track.rootHz));

    // Ionian, bar 0 on the tonic: scale tones stay, the minor third and tritone drop a semitone.
    expect([0, 4, 7, 12, 16].map((semitones) => tone(0, semitones))).toEqual([0, 4, 7, 12, 16]);
    expect(tone(0, 3)).toBe(2);
    expect(tone(0, 6)).toBe(5);
    expect(tone(0, -1)).toBe(-1);
    // Bar 2 sits on the sixth degree, where the scale's own third above the root is minor.
    expect(tone(2, 4)).toBe(9 + 3);
  });

  test('the final boss pad takes its fifth, ninth and tenth from the altered scale', () => {
    const track = LEVELS[LEVELS.length - 1].music.boss;
    expect(track.intent.descriptors.mode).toBe('ultralocrian');
    const { ctx, pitches } = createRecordingContext();
    const out = { ctx, dry: {} as AudioNode, space: {} as AudioNode, getNoiseBuffer: () => null };
    const padOnly = {
      ...track,
      bass: { ...track.bass, pattern: [null] },
      pulse: undefined,
      lead: undefined,
      drums: undefined,
    };
    scheduleTrackStep(out, padOnly, 0, 0, 1);
    const root = track.rootHz * 2 ** (track.pad?.octaveShift ?? 1);
    const voicing = new Set(pitches.map((hz) => Math.round(12 * Math.log2(hz / root))));
    expect(voicing).toEqual(new Set([0, 6, 13, 15]));
  });

  test('the lead sings above the arpeggio in every key', () => {
    for (const level of LEVELS) {
      for (const track of [level.music.stage, level.music.boss]) {
        const leadRootHz = track.rootHz * Math.pow(2, track.lead?.octaveShift ?? 0);
        expect(leadRootHz).toBeGreaterThanOrEqual(330);
        expect(leadRootHz).toBeLessThan(660);
        expect(track.lead?.octaveShift ?? 0).toBeGreaterThan(track.pulse?.octaveShift ?? 0);
      }
    }
  });
});
