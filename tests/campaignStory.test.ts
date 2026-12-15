import { expect, test } from 'bun:test';
import { surveyBit } from '../src/config/expedition';
import { chapters } from '../src/config/story/chapters';
import { chapterLines, openingCall } from '../src/systems/narrative/dialogue';
import { closingShots } from '../src/systems/narrative/epilogue';
import { routes, resolution } from '../src/systems/narrative/consequences';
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
test('confirming an earlier route keeps both discoveries and the personal reply before the last image', () => {
  const { registry, state } = flight({ level: 14, passages, rescues: 34, freed: 3, veyra: 'rescued' });
  expect(routes(state)).toEqual(['home', 'signal', 'guardian', 'dawn']);
  state.decision = 'guardian';
  expect(finishCrossing(registry, state)).toBe('Epilogue');
  const end = getPlayerState(registry);
  expect(end.passages).toBe(passages);
  expect(resolution(end).id).toBe('guardian');
  expect(
    closingShots(end)
      .map((shot) => shot.voice)
      .filter(Boolean)
  ).toEqual(['guardian', 'stay', 'watch', 'future']);
  expect(resolution({ ...end, decision: 'dawn', freed: 0 }).id).toBe('guardian');
});

test('New Game+ remembers one victory, freezes that memory in a slot and keeps it out of other modes', () => {
  const { state } = flight({ level: 14, passages, decision: 'signal', ferry: 'missing', korven: 'ally' });
  finishRun(state, 8000, true);
  finishRun({ ...state, decision: 'home' }, 200, false);
  const plus = flight(departure('plus', 19));
  const saved = createSaveSlotRecord('slot-1', plus.state, getRunSummary(plus.registry));
  finishRun({ ...state, decision: 'home' }, 9000, true);
  const v = readVoyage(saved.playerState.voyage);
  expect(v?.memory).toEqual({ ending: 'signal', ferry: 'missing', korven: true });
  expect(openingCall(1, chapters[0], v)).toBe('againCut');
  expect(openingCall(6, chapters[5], v)).toBe('againLark');
  expect(readVoyage({ ...v, mode: 'daily' })?.memory).toBeUndefined();
  expect(readVoyage({ ...v, memory: { ending: 'invented' } })?.memory).toBeUndefined();
  expect(openingCall(1, chapters[0], { mode: 'plus', seed: 42, leg: 1 })).toBe('reprise1');
});
