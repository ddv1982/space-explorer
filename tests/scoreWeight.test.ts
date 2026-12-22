import { afterEach, beforeEach, expect, mock, test } from 'bun:test';
import { AudioContextManager } from '../src/systems/audio/AudioContextManager';

type Change = [kind: 'set' | 'target' | 'cancel', value: number, at: number, seconds?: number];
class Param {
  changes: Change[] = [];
  private level = 0;
  get value() {
    return this.level;
  }
  set value(level: number) {
    this.level = level;
    this.changes.push(['set', level, clock.now]);
  }
  setTargetAtTime(value: number, at: number, seconds: number) {
    this.changes.push(['target', value, at, seconds]);
  }
  cancelScheduledValues(at: number) {
    this.changes.push(['cancel', 0, at]);
  }
}
const clock = { now: 4, state: 'running' };
let gains: Param[], filter: Param;
class Context {
  destination = {};
  get currentTime() {
    return clock.now;
  }
  get state() {
    return clock.state;
  }
  createGain() {
    const gain = new Param();
    gains.push(gain);
    return { gain, connect: mock() };
  }
  createBiquadFilter() {
    filter = new Param();
    return { type: '', frequency: filter, connect: mock() };
  }
  createDynamicsCompressor() {
    const param = { value: 0 };
    return { threshold: param, knee: param, ratio: param, attack: param, release: param, connect: mock() };
  }
}
const saved = Object.getOwnPropertyDescriptor(globalThis, 'window');
let audio: AudioContextManager, duck: Param;
beforeEach(() => {
  Object.assign(clock, { now: 4, state: 'running' });
  gains = [];
  Object.defineProperty(globalThis, 'window', { configurable: true, value: { AudioContext: Context } });
  audio = new AudioContextManager();
  audio.init();
  duck = gains[1]!;
  duck.changes = [];
  filter.changes = [];
});
afterEach(() => {
  if (saved) Object.defineProperty(globalThis, 'window', saved);
  else Reflect.deleteProperty(globalThis, 'window');
});

test('a hush holds the score down, and a hit during its return cannot snap it back up', () => {
  audio.hush(2);
  expect(duck.changes).toEqual([
    ['cancel', 0, 4],
    ['target', 0.02, 4, 0.07],
    ['target', 1, 6, 0.5],
  ]);
  duck.changes = [];
  clock.now = 7;
  audio.duckMusic(0.3, 1);
  expect(duck.changes).toHaveLength(0);
  clock.now = 7.6;
  audio.duckMusic(0.3, 1);
  expect(duck.changes.length).toBeGreaterThan(0);
});

test('ending a hush early lets the next hit duck the score at once', () => {
  audio.hush(3);
  audio.hush(0);
  expect(duck.changes.at(-1)).toEqual(['target', 1, 4, 0.1]);
  duck.changes = [];
  audio.duckMusic(0.2, 1);
  expect(duck.changes.length).toBeGreaterThan(0);
});

test('a sleeping context takes no hush, and always gets its score back', () => {
  clock.state = 'suspended';
  audio.hush(2);
  expect(duck.changes).toHaveLength(0);
  audio.hush(0);
  expect(duck.value).toBe(1);
});

test('the score loses its weight slowly and gets it back in a breath, or at once while asleep', () => {
  audio.thinScore(true);
  const thin = filter.changes.at(-1)!;
  audio.thinScore(false);
  const full = filter.changes.at(-1)!;
  expect(thin[1]).toBeGreaterThan(full[1] * 5);
  expect(thin[3]!).toBeGreaterThan(full[3]! * 3);
  clock.state = 'suspended';
  audio.thinScore(true);
  audio.thinScore(false);
  expect(filter.value).toBe(full[1]);
});
