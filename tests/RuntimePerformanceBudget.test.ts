import { describe, expect, test } from 'bun:test';
import { densityRange, renderScale } from '../src/config/visualQuality';
import { RuntimePerformanceBudget } from '../src/systems/RuntimePerformanceBudget';

function sampleWindow(budget: RuntimePerformanceBudget, delta: number, frames = 120): void {
  for (let index = 0; index < frames; index += 1) budget.sampleFrame(delta);
}

/** Feeds frames until one full sampling window has evaluated (passing any post-resize settle first). */
function evaluateWindow(budget: RuntimePerformanceBudget, delta: number): void {
  let started = false;
  for (let i = 0; i < 400; i += 1) {
    budget.sampleFrame(delta);
    const count = budget.getSnapshot().sampleCount;
    if (count > 0) started = true;
    else if (started) return;
  }
  throw new Error('Expected performance window to evaluate');
}

function evaluateWindows(budget: RuntimePerformanceBudget, count: number, delta: number): void {
  for (let i = 0; i < count; i += 1) evaluateWindow(budget, delta);
}

describe('RuntimePerformanceBudget', () => {
  test('stays inert when adaptive quality is not selected', () => {
    const budget = new RuntimePerformanceBudget(() => false);
    sampleWindow(budget, 40);
    expect(budget.getSnapshot()).toMatchObject({ enabled: false, pressureLevel: 0, particleScale: 1 });
  });

  test('degrades one stable step per pressured window and clamps at the floor', () => {
    const budget = new RuntimePerformanceBudget(() => true);
    for (let level = 0; level < 6; level += 1) evaluateWindow(budget, 30);
    expect(budget.getSnapshot()).toMatchObject({
      pressureLevel: 3,
      particleScale: 0.42,
      trailIntervalScale: 2.25,
    });
  });

  test('time-caps overloaded windows so severe stalls protect within ~2.4s instead of waiting 120 frames', () => {
    const budget = new RuntimePerformanceBudget(() => true);
    // 40 frames at 60 ms = 2.4 s triggers pressure 1 without waiting 7.2 s (120 frames).
    for (let i = 0; i < 40; i += 1) budget.sampleFrame(60);
    expect(budget.pressure).toBe(1);
    for (let i = 0; i < 40; i += 1) budget.sampleFrame(60);
    expect(budget.pressure).toBe(2);
  });

  test('requires four healthy windows before restoring a single pressure step', () => {
    const budget = new RuntimePerformanceBudget(() => true);
    evaluateWindows(budget, 2, 30);
    expect(budget.pressure).toBe(2);
    evaluateWindows(budget, 3, 16);
    expect(budget.pressure).toBe(2);
    evaluateWindow(budget, 16);
    expect(budget.pressure).toBe(1);
  });

  test('sustained 30 fps sheds effects before pixels without waiting nearly five seconds', () => {
    const budget = new RuntimePerformanceBudget(() => true);
    sampleWindow(budget, 1000 / 30, 40);
    expect(budget.pressure).toBe(1);
    expect(budget.settling).toBe(false);
    sampleWindow(budget, 1000 / 30, 40);
    expect(budget.pressure).toBe(2);
    expect(budget.settling).toBe(true);
  });

  test.each([60, 90, 100, 120, 144])('detects missed refreshes at %i Hz without reacting to isolated jitter', (hz) => {
    const budget = new RuntimePerformanceBudget(() => true);
    const interval = 1000 / hz;
    for (let i = 0; i < 120; i++) budget.sampleFrame(i === 0 ? 6 : interval);
    expect(budget.getSnapshot().frameBudgetMs).toBeCloseTo(interval);
    expect(budget.pressure).toBe(0);
    for (let i = 0; i < 120; i++) budget.sampleFrame(i % 6 === 0 ? 2 * interval : interval);
    expect(budget.pressure).toBe(1);
    expect(budget.getSnapshot().droppedFrameRatio).toBeCloseTo(1 / 6);
    evaluateWindows(budget, 4, interval);
    expect(budget.pressure).toBe(0);
  });

  test.each([60, 90, 120, 144])('healthy %i Hz reaches 4K despite isolated upload stalls', (hz) => {
    const budget = new RuntimePerformanceBudget(() => true);
    const { base, steps } = densityRange({ width: 1920, height: 1080 }, 2, 4096);
    budget.fitDensity(steps);
    const levels: number[] = [];
    budget.subscribe(({ pressureLevel }) => levels.push(pressureLevel));
    for (let i = 0; i < 4; i++) {
      for (let frame = 0; budget.settling && frame < hz; frame++) budget.sampleFrame(1000 / hz);
      // Only the 60 Hz runs have recorded neighbouring frames for Lumen Gate.
      const upload = hz !== 60 ? [80.7] : i % 2 ? [16.7, 17, 33.7, 0.5, 16.3] : [18.1, 16.1, 39.6, 1.4, 8.1];
      for (const delta of upload) budget.sampleFrame(delta);
      sampleWindow(budget, 1000 / hz, 120 - upload.length);
    }
    expect(levels).toEqual([0, 0]);
    expect(renderScale(base, budget.getSnapshot())).toBe(2);
  });

  test('ignores an isolated hitch and repeated first-use hitches only degrade when sustained', () => {
    const budget = new RuntimePerformanceBudget(() => true);
    const { base, steps } = densityRange({ width: 1920, height: 1080 }, 2, 4096);
    budget.fitDensity(steps);

    // One isolated 180 ms hitch inside a clean 60 Hz sequence must not cut effects or resolution.
    for (let i = 0; i < 120; i++) budget.sampleFrame(i === 35 ? 180 : 16.6);
    expect(budget.pressure).toBe(0);
    expect(renderScale(base, budget.getSnapshot())).toBe(1.5);

    // Repeated first-use expensive effect bursts (3 hitches) remain below the 12% degrade line.
    for (let i = 0; i < 120; i++) budget.sampleFrame(i === 20 || i === 60 || i === 100 ? 45 : 16.6);
    expect(budget.pressure).toBe(0);
    expect(renderScale(base, budget.getSnapshot())).toBe(1.75);

    // Absorb post-resize settle, including a backbuffer reallocation spike right after stepping up.
    expect(budget.settling).toBe(true);
    budget.sampleFrame(48);
    for (let i = 0; i < 36; i++) budget.sampleFrame(16.6);
    expect(budget.settling).toBe(false);
    expect(budget.pressure).toBe(0);
    expect(renderScale(base, budget.getSnapshot())).toBe(1.75);

    // Sustained expensive effect load (>12% missed frames) sheds decorative costs first before pixels.
    for (let i = 0; i < 120; i++) budget.sampleFrame(i % 5 === 0 ? 34 : 16.6);
    expect(budget.pressure).toBe(1);
    expect(renderScale(base, budget.getSnapshot())).toBe(1.75);

    // Continued sustained load then cuts resolution.
    for (let i = 0; i < 120; i++) budget.sampleFrame(i % 5 === 0 ? 34 : 16.6);
    expect(budget.pressure).toBe(2);
    expect(renderScale(base, budget.getSnapshot())).toBe(1.25);
  });

  test('mixed 120 and 60 Hz cadence preserves lighting and render density', () => {
    const budget = new RuntimePerformanceBudget(() => true);
    for (let i = 0; i < 600; i++) budget.sampleFrame(i % 2 ? 1000 / 60 : 1000 / 120);
    expect(budget.pressure).toBe(1);
    evaluateWindow(budget, 30);
    expect(budget.pressure).toBe(2);
    for (let i = 0; i < 540; i++) budget.sampleFrame(i % 2 ? 1000 / 60 : 1000 / 120);
    expect(budget.pressure).toBe(1);
  });

  test('a change from a high refresh display to 60 Hz settles without a permanent quality cut', () => {
    const budget = new RuntimePerformanceBudget(() => true);
    sampleWindow(budget, 1000 / 120);
    for (let i = 0; i < 5; i++) sampleWindow(budget, 1000 / 60);
    expect(budget.pressure).toBe(0);
    expect(budget.getSnapshot().frameBudgetMs).toBeCloseTo(1000 / 60);
  });

  test('Auto starts higher on 4K desktop and ramps quickly to native 4K (8.3MP) on capable systems', () => {
    const budget = new RuntimePerformanceBudget(() => true);
    const { base, steps } = densityRange({ width: 1920, height: 1080 }, 2, 4096);
    budget.fitDensity(steps);
    const scale = () => renderScale(base, budget.getSnapshot());
    expect(scale()).toBe(1.5);
    // Quicker initial ramp: 2 clean windows per step instead of 4.
    evaluateWindows(budget, 2, 16);
    expect(scale()).toBe(1.75);
    evaluateWindows(budget, 2, 16);
    expect(scale()).toBe(2);
    // 1920x1080 * 2 = 3840x2160 native 4K.
    expect(1920 * scale()).toBe(3840);
    expect(1080 * scale()).toBe(2160);
  });

  test('dense phones earn native detail, shed effects before pixels and recover gradually', () => {
    const budget = new RuntimePerformanceBudget(() => true);
    const { base, steps } = densityRange({ width: 390, height: 844 }, 3, 4096);
    budget.fitDensity(steps);
    const scale = () => renderScale(base, budget.getSnapshot());
    expect(scale()).toBe(2);
    for (const step of [2.25, 2.5, 2.75, 3]) {
      evaluateWindows(budget, 2, 16);
      expect(scale()).toBe(step);
    }
    for (const expected of [3, 1.5, 1]) {
      evaluateWindow(budget, 30);
      expect(scale()).toBe(expected);
    }
    for (const expected of [1.5, 2, 2, 2.25]) {
      evaluateWindows(budget, 4, 16);
      expect(scale()).toBe(expected);
    }
  });

  test('protected Ultra starts at native 4K, sheds decorative costs before pixels, and caps failing top density', () => {
    const budget = new RuntimePerformanceBudget(
      () => true,
      () => true
    );
    const { base, steps } = densityRange({ width: 1920, height: 1080 }, 2, 4096);
    budget.fitDensity(steps);
    const scale = () => renderScale(base, budget.getSnapshot());

    // Starts immediately at native 4K (2.0x = 3840x2160).
    expect(scale()).toBe(2);
    expect(budget.pressure).toBe(0);

    // First overload window sheds decorative effects while keeping 4K resolution.
    evaluateWindow(budget, 26);
    expect(budget.pressure).toBe(1);
    expect(scale()).toBe(2);

    // Continued overload drops resolution to protect frame pacing and records step 2 failure.
    evaluateWindow(budget, 26);
    expect(budget.pressure).toBe(2);
    expect(scale()).toBe(1.25);

    // Recover smoothly back to base (1.5x) and cautiously climb to 1.75x then retry 2.0x once.
    evaluateWindows(budget, 4, 16);
    expect(budget.pressure).toBe(1);
    expect(scale()).toBe(1.5);
    evaluateWindows(budget, 4, 16);
    expect(budget.pressure).toBe(0);
    expect(scale()).toBe(1.5);
    evaluateWindows(budget, 4, 16);
    expect(scale()).toBe(1.75);
    evaluateWindows(budget, 4, 16);
    expect(scale()).toBe(2);

    // Second failure at 2.0x permanently caps densityLimit below 2.0x to prevent thrash.
    evaluateWindows(budget, 2, 26);
    expect(budget.pressure).toBe(2);
    expect(scale()).toBe(1.25);

    // Recovers to 1.75x and stays stable there without ever re-attempting 2.0x.
    evaluateWindows(budget, 12, 16);
    expect(budget.pressure).toBe(0);
    expect(scale()).toBe(1.75);
    evaluateWindows(budget, 24, 16);
    expect(scale()).toBe(1.75);
  });

  test('steady 50 fps cannot earn extra pixels, and repeated failed promotions back off', () => {
    const budget = new RuntimePerformanceBudget(() => true);
    const { base, steps } = densityRange({ width: 1920, height: 1080 }, 2, 4096);
    budget.fitDensity(steps);
    const scale = () => renderScale(base, budget.getSnapshot());
    evaluateWindows(budget, 4, 20);
    expect(budget.pressure).toBe(0);
    expect(scale()).toBe(1.5);

    // First failure at step 2 (2.0x): initial ramp takes 2 windows per step.
    evaluateWindows(budget, 4, 16);
    expect(scale()).toBe(2);
    evaluateWindows(budget, 2, 20);
    expect(scale()).toBe(1.25);
    evaluateWindows(budget, 8, 16);
    expect(scale()).toBe(1.5);

    // After a failure, re-promotion uses cautious 4-window cadence; fail step 1 once and step 2 twice.
    evaluateWindows(budget, 4, 16);
    expect(scale()).toBe(1.75);
    evaluateWindows(budget, 2, 20);
    expect(scale()).toBe(1.25);
    evaluateWindows(budget, 8, 16);
    expect(scale()).toBe(1.5);

    evaluateWindows(budget, 8, 16);
    expect(scale()).toBe(2);
    evaluateWindows(budget, 2, 20);
    expect(scale()).toBe(1.25);
    evaluateWindows(budget, 8, 16);
    expect(scale()).toBe(1.5);

    evaluateWindows(budget, 24, 16);
    expect(scale()).toBe(1.75);
  });

  test('relapse backoff prevents dense-to-light oscillation when base density is too heavy', () => {
    const budget = new RuntimePerformanceBudget(() => true);
    const { base, steps } = densityRange({ width: 1440, height: 810 }, 2, 4096);
    budget.fitDensity(steps);
    const scale = () => renderScale(base, budget.getSnapshot());
    expect(scale()).toBe(2);

    // Sustained overload drops 2.0x -> pressure 1 (2.0x) -> pressure 2 (1.5x).
    evaluateWindows(budget, 2, 26);
    expect(budget.pressure).toBe(2);
    expect(scale()).toBe(1.5);

    // First recovery takes 4 windows.
    evaluateWindows(budget, 4, 16);
    expect(budget.pressure).toBe(1);
    expect(scale()).toBe(2);

    // Immediate relapse doubles the next recovery wait to 8 windows.
    evaluateWindow(budget, 26);
    expect(budget.pressure).toBe(2);
    evaluateWindows(budget, 7, 16);
    expect(budget.pressure).toBe(2);
    evaluateWindow(budget, 16);
    expect(budget.pressure).toBe(1);

    // Once recovery holds cleanly back to pressure 0, backoff resets.
    evaluateWindows(budget, 8, 16);
    expect(budget.pressure).toBe(0);
    evaluateWindow(budget, 16);
    evaluateWindows(budget, 2, 26);
    expect(budget.pressure).toBe(2);
    evaluateWindows(budget, 4, 16);
    expect(budget.pressure).toBe(1);
  });

  test('one clean window at restored base density cannot erase relapse protection', () => {
    const budget = new RuntimePerformanceBudget(() => true);
    evaluateWindows(budget, 2, 30);
    evaluateWindows(budget, 5, 16);
    expect(budget.pressure).toBe(1);
    evaluateWindow(budget, 30);
    expect(budget.pressure).toBe(2);
    evaluateWindows(budget, 7, 16);
    expect(budget.pressure).toBe(2);
    evaluateWindow(budget, 16);
    expect(budget.pressure).toBe(1);
  });

  test('ignores invalid, paused, and debugger-sized deltas', () => {
    const budget = new RuntimePerformanceBudget(() => true);
    for (const delta of [0, -1, Number.NaN, Number.POSITIVE_INFINITY, 251, 1000]) {
      budget.sampleFrame(delta);
    }
    expect(budget.getSnapshot().sampleCount).toBe(0);
  });

  test('notifies subscribers only when the pressure level or density changes', () => {
    const budget = new RuntimePerformanceBudget(() => true);
    const levels: number[] = [];
    const unsubscribe = budget.subscribe((snapshot) => levels.push(snapshot.pressureLevel));
    evaluateWindow(budget, 30);
    unsubscribe();
    evaluateWindow(budget, 30);
    expect(levels).toEqual([1]);
  });
});
