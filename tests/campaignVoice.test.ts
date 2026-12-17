import { expect, test } from 'bun:test';
import { chapters, opening, script, type Line } from '../src/config/story/chapters';
import { recordings } from '../src/config/story/recordings';
import { getTotalLevels } from '../src/config/LevelsConfig';
import { finalReply } from '../src/systems/narrative/consequences';
import { surveyBit } from '../src/config/expedition';
import { getPlayerState, resetPlayerState, updatePlayerState } from '../src/systems/PlayerState';
import { loadAudioVolumes } from '../src/config/audioSettings';

test('both campaigns, chapter cuts and conditional calls ship with real audio and portraits', async () => {
  expect(chapters).toHaveLength(getTotalLevels());
  const story = [...opening, ...chapters.flatMap((c) => [c.call, c.reprise, ...(c.film?.lines ?? [])])];
  expect(new Set(story).size).toBe(story.length);
  for (const id of Object.keys(script) as Line[]) {
    const [speaker] = script[id];
    const [, ms] = recordings[id];
    expect(ms).toBeGreaterThan(400);
    const asset = Bun.file('public/assets/voice/' + id + '.mp3');
    expect(await asset.exists()).toBe(true);
    // MPEG-1 Layer III. Read the actual constant bitrate after the optional ID3 header
    // so a truncated legacy 80 kbps take cannot pass as a complete 64 kbps mix.
    const bytes = new Uint8Array(await asset.slice(0, 512).arrayBuffer());
    const start = bytes[0] === 73 ? 10 + bytes.slice(6, 10).reduce((n, b) => n * 128 + b, 0) : 0;
    expect(bytes[start]).toBe(255);
    const rate = bytes[start + 2] >> 4;
    expect([5, 6]).toContain(rate);
    expect(Math.abs(asset.size - ms * (rate === 5 ? 8 : 10))).toBeLessThan(1600);
    expect(await Bun.file('public/assets/radio/' + speaker + '.webp').exists()).toBe(true);
  }
});

test('older volume settings retain their mix and an explicit voice mute survives reload', () => {
  const settings = { music: 0.4, effects: 0.8 };
  const load = (extra: object) =>
    loadAudioVolumes({ getItem: () => JSON.stringify({ ...settings, ...extra }), setItem: () => {} });
  expect(load({})).toMatchObject({ ...settings, engines: 0.8, environment: 0.8 });
  expect(load({ effects: 0 })).toMatchObject({ engines: 0, environment: 0 });
  expect(load({ environment: 0, engines: 0.3 })).toMatchObject({ effects: 0.8, engines: 0.3, environment: 0 });
  expect(load({}).voice).toBeGreaterThan(0);
  expect(load({ voice: 0 }).voice).toBe(0);
});

test('only crews who made it through the campaign can call after Kestrel', () => {
  const fold = surveyBit(5, 2);
  expect(finalReply({})).toBeUndefined();
  expect(finalReply({ rescues: 32 })).toBe('fleetHome');
  expect(finalReply({ freed: 3, rescues: 256 })).toBe('broken');
  expect(finalReply({ passages: fold, veyra: 'withdrew' })).toBeUndefined();
  expect(finalReply({ passages: fold, veyra: 'towed' })).toBe('watch');
  expect(finalReply({ passages: fold, rescues: 34, freed: 3 })).toBe('dawnFleet');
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
