import { expect, mock, test } from 'bun:test';
import type { Flight } from '../src/scenes/gameScene/gameplaySession';
import { recordings } from '../src/config/story/recordings';

const node = { hidden: true };
const speak = mock(() => {
  node.hidden = false;
});
mock.module('../src/scenes/cinematics/radio', () => ({
  flightReceiver: () => ({ node, bounds: () => ({ right: 400, top: 600 }), speak, destroy() {} }),
}));
mock.module('../src/systems/AudioManager', () => ({
  audioManager: { speech: { preload() {}, hold: () => 1.25, stop() {}, clear() {} } },
}));
const { transmissions } = await import('../src/scenes/gameScene/transmissions');

test('urgent traffic yields back to the interrupted story at the held playhead when the corner clears', () => {
  const ship = { enable: false, left: 100, bottom: 690 };
  const quiet = () => ({ countActive: () => 0 });
  const calls = transmissions({
    campaign: true,
    levelManager: { currentLevel: 1, travelSeconds: 7 },
    scene: { scale: { width: 1280, height: 720 }, physics: { world: { bodies: [ship] } } },
    enemyPool: { getEnemyBulletGroup: quiet },
    hazardBeamSystem: { getGroup: quiet },
  } as unknown as Flight)!;
  const tick = (ms: number) => calls.update(ms, false, false);
  tick(0);
  tick(1250);
  calls.post('grid', 3200, true);
  tick(0);
  tick(3000);
  ship.enable = true;
  tick(2000);
  expect(speak).toHaveBeenCalledTimes(2);
  expect(speak).toHaveBeenLastCalledWith('grid');
  ship.enable = false;
  tick(16);
  expect(speak).toHaveBeenLastCalledWith('sector1', 1.25);
  tick(recordings.sector1[1] + 850 - 1250);
  expect(node.hidden).toBe(true);
  calls.destroy();
});
