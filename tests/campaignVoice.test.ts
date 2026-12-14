import { expect, test } from 'bun:test';
import { chapters, opening, script, type Line } from '../src/config/story/chapters';
import { recordings } from '../src/config/story/recordings';
import { getTotalLevels } from '../src/config/LevelsConfig';
import { finalReply } from '../src/systems/narrative/consequences';
import { surveyBit } from '../src/config/expedition';
import { getPlayerState, resetPlayerState, updatePlayerState } from '../src/systems/PlayerState';
import { loadAudioVolumes } from '../src/config/audioSettings';

test('campaign dialogue has portraits and audio for every voiced line, with explicit caption-only cues', async () => {
  expect(chapters).toHaveLength(getTotalLevels());
  const story = [...opening, ...chapters.flatMap((c) => [c.call, c.reprise, ...(c.film?.lines ?? [])])];
  expect(new Set(story).size).toBe(story.length);
  const captions: Line[] = [];
  for (const id of Object.keys(script) as Line[]) {
    const [speaker] = script[id];
    const [take, ms] = recordings[id];
    expect(ms).toBeGreaterThan(400);
    expect(await Bun.file('public/assets/radio/' + speaker + '.svg').exists()).toBe(true);
    if (take === null) {
      captions.push(id);
      continue;
    }
    const asset = Bun.file('public/assets/voice/' + id + '.mp3');
    expect(await asset.exists()).toBe(true);
    // All approved dialogue masters are mono 80 kbps. A truncated track can still decode.
    expect(Math.abs(asset.size - ms * 10)).toBeLessThan(1600);
  }
  expect(captions.sort()).toEqual([
    'counting',
    'debt',
    'defector',
    'dinner',
    'emptySeat',
    'foundry',
    'landing',
    'larkSafe',
    'lights',
    'noReply',
    'promise',
    'rematch',
    'respect',
    'rollCall',
    'standDown',
    'twoShips',
    'worried',
    'wreckLog',
  ]);
});

test('older volume settings retain their mix and an explicit voice mute survives reload', () => {
  const settings = { music: 0.4, effects: 0.8 };
  const load = (extra: object) =>
    loadAudioVolumes({ getItem: () => JSON.stringify({ ...settings, ...extra }), setItem: () => {} });
  expect(load({})).toMatchObject(settings);
  expect(load({}).voice).toBeGreaterThan(0);
  expect(load({ voice: 0 }).voice).toBe(0);
});

test('only crews who made it through the campaign can call after Kestrel', () => {
  const cut = surveyBit(14, 0),
    watch = surveyBit(14, 1);
  expect(finalReply({})).toBeUndefined();
  expect(finalReply({ rescues: 32 })).toBe('fleetHome');
  expect(finalReply({ passages: cut, rescues: 256 })).toBe('broken');
  expect(finalReply({ passages: watch, veyra: 'withdrew' })).toBeUndefined();
  expect(finalReply({ passages: watch, veyra: 'towed' })).toBe('watch');
  expect(finalReply({ passages: cut + watch + surveyBit(5, 2), rescues: 34, freed: 3 })).toBe('dawnFleet');
});

test('an ace and a tow survive campaign checkpoints without leaking into other modes', () => {
  const registry = new Map<string, unknown>();
  resetPlayerState(registry, 14);
  updatePlayerState(registry, { korven: 'wounded', veyra: 'towed' });
  expect(getPlayerState(registry)).toMatchObject({ korven: 'wounded', veyra: 'towed' });
  updatePlayerState(registry, { voyage: { mode: 'frontier', seed: 14, leg: 2 } });
  expect(getPlayerState(registry).veyra).toBeUndefined();
  expect(getPlayerState(registry).korven).toBeUndefined();
});
