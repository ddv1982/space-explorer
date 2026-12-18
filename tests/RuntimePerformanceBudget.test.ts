import { describe, expect, test } from 'bun:test';
import { densityRange, renderScale } from '../src/config/visualQuality';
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
    const { base, steps } = densityRange({ width: 390, height: 844 }, 3, 4096);
    budget.fitDensity(steps);
    const scale = () => renderScale(base, budget.getSnapshot());
    expect(scale()).toBe(2);
    for (const step of [2.25, 2.5, 2.75, 3]) {
      for (let i = 0; i < 4; i++) sampleWindow(budget, 16);
      expect(scale()).toBe(step);
    }
    for (const expected of [3, 1.5, 1]) {
      sampleWindow(budget, 30);
      expect(scale()).toBe(expected);
    }
    for (const expected of [1.5, 2, 2, 2.25]) {
      for (let i = 0; i < 4; i++) sampleWindow(budget, 16);
      expect(scale()).toBe(expected);
    }
  });

  test('steady 50 fps cannot earn extra pixels, and repeated failed promotions back off', () => {
    const budget = new RuntimePerformanceBudget(() => true);
    const { base, steps } = densityRange({ width: 1440, height: 810 }, 2, 4096);
    budget.fitDensity(steps);
    const scale = () => renderScale(base, budget.getSnapshot());
    const windows = (n: number, ms: number) => {
      for (let i = 0; i < n; i++) sampleWindow(budget, ms);
    };
    windows(4, 20);
    expect(budget.pressure).toBe(0);
    expect(scale()).toBe(1.5);
    for (const step of [2, 1, 2]) {
      windows(step * 4, 16);
      expect(scale()).toBe(1.5 + step / 4);
      windows(2, 20);
      expect(scale()).toBe(1.5);
      windows(8, 16);
    }
    windows(24, 16);
    expect(scale()).toBe(1.75);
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
});
