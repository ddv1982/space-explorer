import { describe, expect, test } from 'bun:test';
import { renderScale } from '../src/config/visualQuality';
import { RuntimePerformanceBudget } from '../src/systems/RuntimePerformanceBudget';

function sampleWindow(budget: RuntimePerformanceBudget, delta: number): void {
  for (let index = 0; index < 120; index += 1) budget.sampleFrame(delta);
}

describe('RuntimePerformanceBudget', () => {
  test('stays inert when adaptive quality is not selected', () => {
    const budget = new RuntimePerformanceBudget(() => false);
    sampleWindow(budget, 40);
    expect(budget.getSnapshot()).toMatchObject({ enabled: false, pressureLevel: 0, particleScale: 1 });
  });

  test('degrades one stable step per pressured window and clamps at the floor', () => {
    const budget = new RuntimePerformanceBudget(() => true);
    for (let level = 0; level < 6; level += 1) sampleWindow(budget, 30);
    expect(budget.getSnapshot()).toMatchObject({
      pressureLevel: 3,
      particleScale: 0.42,
      trailIntervalScale: 2.25,
    });
  });

  test('requires four healthy windows before restoring a single step', () => {
    const budget = new RuntimePerformanceBudget(() => true);
    sampleWindow(budget, 30);
    sampleWindow(budget, 30);
    for (let window = 0; window < 3; window += 1) sampleWindow(budget, 16);
    expect(budget.getSnapshot().pressureLevel).toBe(2);
    sampleWindow(budget, 16);
    expect(budget.getSnapshot().pressureLevel).toBe(1);
  });

  test.each([60, 100, 120, 144])('detects missed refreshes at %i Hz without reacting to isolated jitter', (hz) => {
    const budget = new RuntimePerformanceBudget(() => true);
    const interval = 1000 / hz;
    for (let i = 0; i < 120; i++) budget.sampleFrame(i === 0 ? 6 : interval);
    expect(budget.getSnapshot().frameBudgetMs).toBeCloseTo(interval);
    expect(budget.pressure).toBe(0);
    for (let i = 0; i < 120; i++) budget.sampleFrame(i % 6 === 0 ? 2 * interval : interval);
    expect(budget.pressure).toBe(1);
    expect(budget.getSnapshot().droppedFrameRatio).toBeCloseTo(1 / 6);
    for (let i = 0; i < 4; i++) sampleWindow(budget, interval);
    expect(budget.pressure).toBe(0);
  });

  test('mixed 120 and 60 Hz cadence preserves lighting and render density', () => {
    const budget = new RuntimePerformanceBudget(() => true);
    for (let i = 0; i < 600; i++) budget.sampleFrame(i % 2 ? 1000 / 60 : 1000 / 120);
    expect(budget.pressure).toBe(1);
    sampleWindow(budget, 30);
    expect(budget.pressure).toBe(2);
    for (let i = 0; i < 480; i++) budget.sampleFrame(i % 2 ? 1000 / 60 : 1000 / 120);
    expect(budget.pressure).toBe(1);
  });

  test('a change from a high refresh display to 60 Hz settles without a permanent quality cut', () => {
    const budget = new RuntimePerformanceBudget(() => true);
    sampleWindow(budget, 1000 / 120);
    for (let i = 0; i < 5; i++) sampleWindow(budget, 1000 / 60);
    expect(budget.pressure).toBe(0);
    expect(budget.getSnapshot().frameBudgetMs).toBeCloseTo(1000 / 60);
  });

  test('dense displays earn native detail, shed effects before pixels and recover gradually', () => {
    const budget = new RuntimePerformanceBudget(() => true);
    const scale = () => renderScale({ width: 390, height: 844 }, 3, 'auto', budget.getSnapshot(), 4096);
    expect(scale()).toBe(2);
    for (let i = 0; i < 4; i++) sampleWindow(budget, 16);
    expect(scale()).toBe(3);
    for (const expected of [3, 1.5, 1]) {
      sampleWindow(budget, 30);
      expect(scale()).toBe(expected);
    }
    for (const expected of [1.5, 2, 2, 3]) {
      for (let i = 0; i < 4; i++) sampleWindow(budget, 16);
      expect(scale()).toBe(expected);
    }
  });

  test('ignores invalid, paused, and debugger-sized deltas', () => {
    const budget = new RuntimePerformanceBudget(() => true);
    for (const delta of [0, -1, Number.NaN, Number.POSITIVE_INFINITY, 251, 1000]) {
      budget.sampleFrame(delta);
    }
    expect(budget.getSnapshot().sampleCount).toBe(0);
  });

  test('notifies subscribers only when the pressure level changes', () => {
    const budget = new RuntimePerformanceBudget(() => true);
    const levels: number[] = [];
    const unsubscribe = budget.subscribe((snapshot) => levels.push(snapshot.pressureLevel));
    sampleWindow(budget, 30);
    unsubscribe();
    sampleWindow(budget, 30);
    expect(levels).toEqual([1]);
  });

  test('primes large canvases and reduced-motion environments without user-agent detection', () => {
    const largeCanvas = new RuntimePerformanceBudget(() => true);
    largeCanvas.primeForEnvironment({ backingPixelCount: 2_000_001, reducedMotion: false });
    expect(largeCanvas.getSnapshot().pressureLevel).toBe(1);

    const reducedMotion = new RuntimePerformanceBudget(() => true);
    reducedMotion.primeForEnvironment({ backingPixelCount: 1, reducedMotion: true });
    expect(reducedMotion.getSnapshot().pressureLevel).toBe(1);
  });
});
