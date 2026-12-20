import { expect, test } from 'bun:test';
import { surveyBit } from '../src/config/expedition';
import { flags } from '../src/config/discoveries';
import { story } from '../src/config/story/catalog';
import { chapters } from '../src/config/story/chapters';
import { chapterLines, openingCall } from '../src/systems/narrative/dialogue';
import { closingShots } from '../src/systems/narrative/epilogue';
import { resolution } from '../src/systems/narrative/consequences';
import {
  getPlayerState,
  getRunSummary,
  resetPlayerState,
  updatePlayerState,
  type PlayerStateData,
} from '../src/systems/PlayerState';
import { finishRun } from '../src/systems/expedition/records';
import { departure, readVoyage } from '../src/systems/expedition/modes';
import { finishCrossing } from '../src/systems/expedition/progression';
import { createSaveSlotRecord } from '../src/systems/SaveSlotStorage';

function flight(changes: Partial<PlayerStateData>) {
  const registry = new Map<string, unknown>();
  resetPlayerState(registry, 18);
  const state = updatePlayerState(registry, changes);
  return { registry, state };
}

test('crew calls depend on who made it out, including the memory ECHO shares with Kestrel', () => {
  const film = (level: number, changes: Partial<PlayerStateData>) =>
    chapterLines(chapters[level - 1].film!.lines, flight({ level, ...changes }).state);
  const both = { rescues: 34, ferry: 'safe' as const };
  expect(film(7, both).slice(0, 3)).toEqual(['changed', 'lift', 'ward']);
  expect(film(7, { rescues: 2, ferry: 'missing' })).not.toContain('lift');
  expect(film(10, { korven: 'defeated' })).not.toContain('thanks');
  expect(film(10, { korven: 'ally' }).slice(0, 2)).toEqual(['thanks', 'remember']);
  expect(film(12, both).slice(-3)).toEqual(['larkMemory', 'why', 'earned']);
  expect(film(12, { ferry: 'missing' }).slice(-3)).toEqual(['missingMemory', 'why', 'disputed']);
  expect(film(12, {})).not.toContain('crewMemory');
});

const passages = surveyBit(14, 0) + surveyBit(14, 1) + surveyBit(5, 2);
test('keeping watch follows Veyra’s rescue and the earlier fold, with her reply before the last image', () => {
  const { registry, state } = flight({ level: 14, passages, rescues: 34, freed: 1, veyra: 'rescued' });
  expect(finishCrossing(registry, state)).toBe('Epilogue');
  const end = getPlayerState(registry);
  expect(end.passages).toBe(passages);
  expect(resolution(end).id).toBe('guardian');
  expect(
    closingShots(end)
      .map((shot) => shot.voice)
      .filter(Boolean)
  ).toEqual(['keeperCall', 'guardian', 'launch5', 'stay', 'watch', 'future']);
});

test('every ending closes the opening call before the last watch, silence or homecoming', () => {
  for (const changes of [
    {},
    { freed: 3 },
    { passages, veyra: 'rescued' as const },
    { freed: 3, passages, rescues: 34 },
  ]) {
    const { state } = flight({ level: 14, ...changes });
    const end = closingShots(state);
    const result = resolution(state);
    expect(end.slice(0, 2).map((s) => s.voice)).toEqual([result.call, result.reply]);
    expect(end[2].text).toContain('six days back');
    expect(end[3].voice).toBe(story.opening[4]);
    expect(end[3].text).toBe(story.script.launch5[1]);
    expect(end.findIndex((s) => s.text === result.last)).toBeGreaterThan(3);
    if (result.id === 'signal') expect(end.slice(-2).map((s) => s.view)).toEqual(['silent', 'silent']);
  }
});

test('only earned sightings return, even after New Game+ or a late-sector survey', () => {
  const memories = (changes: Partial<PlayerStateData>) =>
    closingShots(flight({ level: 14, ...changes }).state).filter((shot) => shot.view === 'shore');
  const voyage = {
    mode: 'plus',
    seed: 33,
    leg: 14,
    memory: { ending: 'guardian', ferry: 'missing', korven: true },
  } as const;
  expect(memories({ voyage })).toEqual([]);
  expect(memories({ surveys: surveyBit(14, 2) })[0]).toMatchObject({ level: 14, wildlife: false });
  const claims = [flags.wonder, 0, 0, 0, flags.wildlife, 0, flags.station];
  const fieldwork = { claims };
  const pair = memories({ fieldwork, ferry: 'safe', voyage });
  expect(pair.map((s) => s.level)).toEqual([6, 5]);
  expect(pair[0].text).toContain('Last time');
  expect(pair[1].label).toContain('Lantern ray');
  expect(memories({ fieldwork, ferry: 'missing' })[0].text).not.toBe(pair[0].text);
  expect(memories({ fieldwork }).map((s) => s.level)).toEqual([5, 1]);
  expect(memories({ fieldwork: { claims: [flags.station] } })[0].label).not.toContain('Veil of glass');
  for (const [i, shore] of story.harbour.shores.entries()) {
    const claims = Array(i).fill(0).concat(flags.wildlife);
    const [shot] = memories({ fieldwork: { claims } });
    expect(shot.label).toContain(shore.species);
    expect(shot.text.length).toBeLessThan(85);
    expect(shot.wildlife).toBe(true);
  }
});

test('New Game+ remembers one victory, freezes that memory in a slot and keeps it out of other modes', () => {
  const { state } = flight({ level: 14, passages, freed: 3, ferry: 'missing', korven: 'ally' });
  finishRun(state, 8000, true);
  finishRun({ ...state, freed: 0 }, 200, false);
  const plus = flight(departure('plus', 19));
  const saved = createSaveSlotRecord('slot-1', plus.state, getRunSummary(plus.registry));
  finishRun({ ...state, freed: 0 }, 9000, true);
  const v = readVoyage(saved.playerState.voyage);
  expect(v?.memory).toEqual({ ending: 'signal', ferry: 'missing', korven: true });
  expect(openingCall(1, chapters[0], v)).toBe('againCut');
  expect(openingCall(6, chapters[5], v)).toBe('againLark');
  expect(readVoyage({ ...v, mode: 'daily' })?.memory).toBeUndefined();
  expect(readVoyage({ ...v, memory: { ending: 'invented' } })?.memory).toBeUndefined();
  expect(openingCall(1, chapters[0], { mode: 'plus', seed: 42, leg: 1 })).toBe('reprise1');
});
