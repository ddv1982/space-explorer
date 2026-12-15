import { expect, mock, test } from 'bun:test';
import type { Flight } from '../src/scenes/gameScene/gameplaySession';
import { recordings } from '../src/config/story/recordings';

const node = { hidden: true };
function show() {
  node.hidden = false;
}
const speak = mock(show);
const speech = { preload() {}, speaking: false, stop: mock(() => {}), clear() {} };
mock.module('../src/scenes/cinematics/radio', () => ({
  flightReceiver: () => ({ node, bounds: () => ({ right: 400, top: 600 }), speak, show, destroy() {} }),
  preloadPortrait() {},
}));
mock.module('../src/systems/AudioManager', () => ({ audioManager: { speech } }));
const { transmissions } = await import('../src/scenes/gameScene/transmissions');

test('hazards hide the caption without chopping speech, and urgent traffic waits for the last syllable', () => {
  const ship = { enable: false, left: 100, bottom: 690 };
  let beams = 0,
    bullets = 0;
  const calls = transmissions({
    campaign: true,
    levelManager: { currentLevel: 1, travelSeconds: 7 },
    scene: { scale: { width: 1280, height: 720 }, physics: { world: { bodies: [ship] } } },
    enemyPool: { getEnemyBulletGroup: () => ({ countActive: () => bullets }) },
    hazardBeamSystem: { getGroup: () => ({ countActive: () => beams }) },
  } as unknown as Flight)!;
  const tick = (ms: number) => calls.update(ms, false, false);
  tick(0);
  expect(speak).toHaveBeenLastCalledWith('sector1', Infinity);
  speech.speaking = true;
  ship.enable = true;
  tick(400);
  expect(node.hidden).toBe(true);
  ship.enable = false;
  // A beam telegraph is already visible while its physics body is disabled.
  beams = 1;
  tick(100);
  expect(node.hidden).toBe(true);
  beams = 0;
  bullets = 13;
  tick(100);
  expect(node.hidden).toBe(true);
  bullets = 0;
  tick(200);
  expect(node.hidden).toBe(false);
  calls.post('grid', 3200, true);
  tick(recordings.sector1[1]);
  expect(speech.stop).not.toHaveBeenCalled();
  expect(speak).toHaveBeenCalledTimes(1);
  calls.post('drive', 8000, true);
  tick(400);
  expect(speech.stop).not.toHaveBeenCalled();
  speech.speaking = false;
  tick(16);
  tick(16);
  expect(speak).toHaveBeenCalledTimes(2);
  expect(speak).toHaveBeenLastCalledWith('drive', 8000 - 432 - recordings.drive[1]);
  calls.destroy();
});
