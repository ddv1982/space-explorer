import { expect, test } from 'bun:test';
import { focusTarget } from '../src/ui/focus';

const box = (x: number, y: number, height = 44) => ({ x, y, height });

test('horizontal movement stays in the row, skipping gaps and stopping at its edge', () => {
  const launch = box(224, 402, 55),
    saved = box(155, 459),
    fresh = box(293, 459),
    settings = box(428, 402);
  const layout = [launch, saved, fresh, settings];
  expect(focusTarget(launch, layout, 'ArrowRight')).toBe(settings);
  expect(focusTarget(fresh, layout, 'ArrowRight')).toBeUndefined();
  expect(focusTarget(saved, layout, 'ArrowLeft')).toBeUndefined();
  expect(focusTarget(settings, layout, 'ArrowLeft')).toBe(launch);
});

test('move through the adjacent row even if a more distant button is directly aligned', () => {
  const launch = box(195, 644, 56),
    saved = box(104, 710),
    fresh = box(285.8, 710),
    lower = box(195, 770);
  expect(focusTarget(launch, [saved, fresh, lower], 'ArrowDown')).toBe(saved);
  expect(focusTarget(launch, [fresh, lower], 'ArrowDown')).toBe(fresh);
  expect(focusTarget(launch, [], 'ArrowDown')).toBeUndefined();
});

test('different heights in the same refit row do not pull focus sideways', () => {
  const fire = box(744, 425, 72),
    picket = box(744, 509, 72),
    support = box(993, 498, 50);
  expect(focusTarget(fire, [support, picket], 'ArrowDown')).toBe(picket);
  expect(focusTarget(picket, [fire, support], 'ArrowRight')).toBe(support);
});
