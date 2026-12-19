import { expect, mock, test } from 'bun:test';
import type { Flight } from '../src/scenes/gameScene/gameplaySession';
import { recordings } from '../src/config/story/recordings';

const node = { hidden: true, toggleAttribute: mock((_name: string, _on: boolean) => {}) };
function show() {
  node.hidden = false;
}
const speak = mock(show);
const tip = mock(show);
const speech = { preload() {}, speaking: false, stop: mock(() => {}), clear() {} };
mock.module('../src/scenes/cinematics/radio', () => ({
  flightReceiver: () => ({ node, bounds: () => ({ right: 400, top: 600 }), speak, tip, show, destroy() {} }),
  preloadPortrait() {},
}));
mock.module('../src/systems/AudioManager', () => ({ audioManager: { speech } }));
const { transmissions } = await import('../src/scenes/gameScene/transmissions');

function setup(currentLevel: number) {
  const levelManager = { currentLevel, travelSeconds: 7 };
  speak.mockClear();
  tip.mockClear();
  speech.stop.mockClear();
  node.toggleAttribute.mockClear();
  const ship = { enable: false, left: 100, bottom: 690 };
  const traffic = { beams: 0, bullets: 0 };
  const calls = transmissions({
    campaign: true,
    levelManager,
    scene: {
      registry: { get: () => undefined },
      scale: { width: 1280, height: 720 },
      physics: { world: { bodies: [ship] } },
    },
    enemyPool: { getEnemyBulletGroup: () => ({ countActive: () => traffic.bullets }) },
    hazardBeamSystem: { getGroup: () => ({ countActive: () => traffic.beams }) },
  } as unknown as Flight)!;
  const tick = (ms: number) => calls.update(ms, false, false);
  return { calls, tick, levelManager, ship, traffic };
}

test('hazards soften the backdrop once without interrupting the caption, and urgent traffic waits for the last syllable', () => {
  const { calls, tick, ship, traffic } = setup(1);
  tick(0);
  expect(speak).toHaveBeenLastCalledWith('sector1', Infinity);
  speech.speaking = true;
  ship.enable = true;
  tick(400);
  expect(node.hidden).toBe(false);
  ship.enable = false;
  // A beam telegraph is already visible while its physics body is disabled.
  traffic.beams = 1;
  tick(100);
  expect(node.hidden).toBe(false);
  traffic.beams = 0;
  traffic.bullets = 13;
  tick(100);
  expect(node.hidden).toBe(false);
  traffic.bullets = 0;
  tick(200);
  expect(node.hidden).toBe(false);
  expect(node.toggleAttribute.mock.calls).toEqual([
    ['data-clear', false],
    ['data-clear', true],
  ]);
  calls.post('grid', 3200, true);
  tick(recordings.sector1[1]);
  expect(speech.stop).not.toHaveBeenCalled();
  expect(speak).toHaveBeenCalledTimes(1);
  calls.post('drive', 8000, true);
  tick(400);
  expect(speech.stop).not.toHaveBeenCalled();
  speech.speaking = false;
  traffic.beams = 1;
  tick(16);
  expect(node.hidden).toBe(false);
  expect(speak).toHaveBeenCalledTimes(1);
  traffic.beams = 0;
  tick(16);
  expect(node.hidden).toBe(false);
  expect(speak).toHaveBeenCalledTimes(2);
  expect(speak).toHaveBeenLastCalledWith('drive', 8000 - 432 - recordings.drive[1]);
  expect(node.toggleAttribute).toHaveBeenLastCalledWith('data-clear', false);
  tick(recordings.drive[1] + 1000);
  expect(node.hidden).toBe(false);
  calls.update(4000, true, false);
  expect(node.hidden).toBe(true);
  tick(16);
  expect(node.hidden).toBe(false);
  tick(1100);
  expect(node.hidden).toBe(true);
  calls.destroy();
});

test('flight tips expire behind traffic, run once and yield to urgent calls', () => {
  const { calls, tick, levelManager, traffic } = setup(8);
  tick(0);
  tick(10000);
  traffic.beams = 1;
  levelManager.travelSeconds = 19;
  tick(3000);
  traffic.beams = 0;
  levelManager.travelSeconds = 26;
  tick(7000);
  expect(tip).not.toHaveBeenCalled();
  levelManager.travelSeconds = 51;
  tick(25000);
  expect(tip).toHaveBeenCalledWith(expect.stringContaining('shadow'));
  calls.post('drive', 8000, true);
  tick(16);
  expect(speak).toHaveBeenLastCalledWith('drive', 8000 - 16 - recordings.drive[1]);
  tick(10000);
  tick(2000);
  expect(tip).toHaveBeenCalledTimes(1);
  calls.destroy();
});
