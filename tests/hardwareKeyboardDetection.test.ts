import { afterEach, describe, expect, test } from 'bun:test';
import {
  initHardwareKeyboardDetection,
  isHardwareKeyboardDetected,
  onHardwareKeyboardDetected,
  onKeyboardHints,
  resetHardwareKeyboardDetection,
  shouldShowTouchHints,
} from '../src/systems/hardwareKeyboardDetection';

afterEach(() => {
  resetHardwareKeyboardDetection();
});

describe('hardwareKeyboardDetection', () => {
  test('starts undetected', () => {
    expect(isHardwareKeyboardDetected()).toBe(false);
    expect(shouldShowTouchHints(true)).toBe(true);
    expect(shouldShowTouchHints(false)).toBe(false);
  });

  test('a consumed Escape reveals hints once but leaves takeover armed for the first bubbling key', () => {
    const target = new EventTarget();
    let projections = 0;
    let flightHints = 0;
    let takeovers = 0;
    initHardwareKeyboardDetection(target, () => projections++);
    onKeyboardHints(() => flightHints++);
    onHardwareKeyboardDetected(() => takeovers++);
    target.addEventListener('keydown', (event) => event.stopImmediatePropagation(), { capture: true, once: true });

    target.dispatchEvent(Object.assign(new Event('keydown'), { code: 'Escape' }));
    expect(shouldShowTouchHints(true)).toBe(false);
    expect(projections).toBe(1);
    expect(flightHints).toBe(1);
    onKeyboardHints(() => flightHints++);
    expect(flightHints).toBe(2);
    expect(isHardwareKeyboardDetected()).toBe(false);
    expect(takeovers).toBe(0);

    target.dispatchEvent(new Event('pointerdown'));
    expect(shouldShowTouchHints(true)).toBe(false);
    target.dispatchEvent(new Event('keydown'));
    expect(projections).toBe(1);
    expect(takeovers).toBe(1);
    expect(flightHints).toBe(2);
  });

  test('teardown disarms both phases and clears pending takeover handlers', () => {
    const target = new EventTarget();
    let calls = 0;
    initHardwareKeyboardDetection(target, () => calls++);
    onHardwareKeyboardDetected(() => calls++);
    resetHardwareKeyboardDetection();
    target.dispatchEvent(new Event('keydown'));
    expect(shouldShowTouchHints(true)).toBe(true);
    expect(isHardwareKeyboardDetected()).toBe(false);
    initHardwareKeyboardDetection(target);
    target.dispatchEvent(new Event('keydown'));
    expect(calls).toBe(0);
    expect(shouldShowTouchHints(true)).toBe(false);
  });

  test('detects the first keydown and notifies subscribers exactly once', () => {
    const target = new EventTarget();
    initHardwareKeyboardDetection(target);

    let calls = 0;
    onHardwareKeyboardDetected(() => {
      calls += 1;
    });

    target.dispatchEvent(new Event('keydown'));
    expect(isHardwareKeyboardDetected()).toBe(true);
    expect(calls).toBe(1);

    target.dispatchEvent(new Event('keydown'));
    expect(calls).toBe(1);
  });

  test('runs late subscribers immediately once already detected', () => {
    const target = new EventTarget();
    initHardwareKeyboardDetection(target);
    target.dispatchEvent(new Event('keydown'));

    let calls = 0;
    const unsubscribe = onHardwareKeyboardDetected(() => {
      calls += 1;
    });

    expect(calls).toBe(1);
    expect(typeof unsubscribe).toBe('function');
    unsubscribe();
  });

  test('unsubscribed handlers are not notified', () => {
    const target = new EventTarget();
    initHardwareKeyboardDetection(target);

    let calls = 0;
    const unsubscribe = onHardwareKeyboardDetected(() => {
      calls += 1;
    });
    unsubscribe();

    target.dispatchEvent(new Event('keydown'));
    expect(isHardwareKeyboardDetected()).toBe(true);
    expect(calls).toBe(0);
  });

  test('init arms only the first target', () => {
    const first = new EventTarget();
    const second = new EventTarget();
    initHardwareKeyboardDetection(first);
    initHardwareKeyboardDetection(second);

    second.dispatchEvent(new Event('keydown'));
    expect(isHardwareKeyboardDetected()).toBe(false);

    first.dispatchEvent(new Event('keydown'));
    expect(isHardwareKeyboardDetected()).toBe(true);
  });

  test('reset clears detection so a later session can re-arm', () => {
    const target = new EventTarget();
    initHardwareKeyboardDetection(target);
    target.dispatchEvent(new Event('keydown'));
    expect(isHardwareKeyboardDetected()).toBe(true);

    resetHardwareKeyboardDetection();
    expect(isHardwareKeyboardDetected()).toBe(false);
    expect(shouldShowTouchHints(true)).toBe(true);

    initHardwareKeyboardDetection(target);
    target.dispatchEvent(new Event('keydown'));
    expect(isHardwareKeyboardDetected()).toBe(true);
  });
});
