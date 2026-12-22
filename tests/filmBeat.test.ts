import { expect, test } from 'bun:test';
import { filmBeat } from '../src/systems/narrative/dialogue';

test('extra opening voices share the first shot and leave the others on their own lines', () => {
  expect([0, 0.5, 1, 7.25, 8].map((beat) => filmBeat(beat, 0))).toEqual([0, 0.5, 1, 7.25, 8]);
  expect([0, 2, 3.99].map((beat) => Math.floor(filmBeat(beat, 3)))).toEqual([0, 0, 0]);
  expect(filmBeat(2, 3)).toBe(0.5);
  expect([4, 5.5, 11].map((beat) => filmBeat(beat, 3))).toEqual([1, 2.5, 8]);
});
