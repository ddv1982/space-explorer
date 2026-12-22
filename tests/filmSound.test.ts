import { expect, mock, test } from 'bun:test';
import { soundtrack } from '../src/films/cast';
import type { AudioContextManager } from '../src/systems/audio/AudioContextManager';
import { FilmSound, type FilmCue } from '../src/systems/audio/FilmSound';

type Event = [value: number, at: number];
function param() {
  const events: Event[] = [];
  const add = (value: number, at: number) => void events.push([value, at]);
  return {
    events,
    value: 0,
    setValueAtTime: add,
    linearRampToValueAtTime: add,
    exponentialRampToValueAtTime: add,
    setTargetAtTime: add,
    cancelScheduledValues() {
      events.length = 0;
    },
  };
}
function studio() {
  const pans: ReturnType<typeof param>[] = [];
  const gains: ReturnType<typeof param>[] = [];
  const outputs: unknown[] = [];
  const sources: { stop: ReturnType<typeof mock>; onended?: () => void }[] = [];
  const node = (extra = {}) => ({
    context: ctx,
    gain: param(),
    pan: param(),
    frequency: param(),
    Q: param(),
    connect: (to: unknown) => (outputs.push(to), to),
    disconnect: mock(),
    ...extra,
  });
  const source = () => {
    const made = node({ start: mock(), stop: mock() }) as unknown as (typeof sources)[0];
    sources.push(made);
    return made;
  };
  const ctx = {
    currentTime: 10,
    createGain() {
      const made = node();
      gains.push(made.gain);
      return made;
    },
    createStereoPanner() {
      const made = node();
      pans.push(made.pan);
      return made;
    },
    createBiquadFilter: () => node(),
    createOscillator: source,
    createBufferSource: source,
  };
  const mix = { engines: node(), environment: node() };
  const audio = { getCtx: () => ctx, getLandscape: () => mix, getNoiseBuffer: () => ({}), hush: mock() };
  return { film: new FilmSound(audio as unknown as AudioContextManager), audio, mix, pans, gains, outputs, sources };
}

test('a ship crosses the picture from side to side on the engine channel and leaves silence', () => {
  const { film, mix, pans, gains, outputs, sources } = studio();
  film.play({ at: 0, pass: [-0.8, 0.4], seconds: 3, size: 1 });
  expect(outputs).toContain(mix.engines);
  expect(outputs).not.toContain(mix.environment);
  expect(pans[0]!.events).toEqual([
    [-0.8, 10],
    [0.4, 13],
  ]);
  const loudest = Math.max(...gains[0]!.events.map(([value]) => value));
  expect(loudest).toBeLessThan(0.7);
  expect(gains[0]!.events.at(-1)).toEqual([0.0001, 13]);
  for (const { stop } of sources) expect(stop).toHaveBeenCalledWith(13);
});

test('a swell belongs to the surroundings, and a hush only to the score', () => {
  const { film, audio, mix, outputs } = studio();
  film.play({ at: 0, hush: 1.5 });
  expect(audio.hush).toHaveBeenCalledWith(1.5);
  expect(outputs).toHaveLength(0);
  film.play({ at: 0, swell: 1 });
  expect(outputs).toContain(mix.environment);
});

test('stopping fades what is still sounding and gives the score back', () => {
  const { film, audio, gains, sources } = studio();
  film.play({ at: 0, swell: 0.4 });
  sources[0]!.onended!();
  film.play({ at: 0, swell: 1 });
  film.stop();
  expect(audio.hush).toHaveBeenLastCalledWith(0);
  expect(gains[1]!.events).toEqual([[0, 10]]);
  expect(sources[0]!.stop).toHaveBeenCalledTimes(1);
  expect(sources[2]!.stop).toHaveBeenLastCalledWith(10.3);
});

test('without motion nothing flies past, so nothing sounds as if it did', () => {
  const cues: FilmCue[] = [
    { at: 0, hush: 1 },
    { at: 1, pass: [0, 1], seconds: 2, size: 0.5 },
    { at: 2, swell: 1 },
  ];
  const options = { still: true } as Parameters<typeof soundtrack>[0];
  expect(soundtrack(options, cues)).toEqual([cues[0]!, cues[2]!]);
  expect(soundtrack({ ...options, still: false }, cues)).toEqual(cues);
});
