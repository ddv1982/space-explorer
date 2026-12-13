import { describe, expect, test } from 'bun:test';
import { mockPhaserModule } from './helpers/phaserMock';
import { GameplayClock, runGameSceneUpdateFrame } from '../src/scenes/gameScene/updateFrame';

mockPhaserModule();
const { escortFixture } = await import('./helpers/escort');

function deployed() {
  const {
    create,
    context: { player, bulletPool, effectsManager },
  } = escortFixture();
  const helper = create();
  helper.configure({ maxHp: 4, lives: 2, fireRateMs: 100, respawnDelayMs: 500, followOffsetX: 10, followOffsetY: 16 });
  helper.deployNearPlayer(player, 0);
  const update = (time: number, delta = 1000 / 60) =>
    helper.updateWithPlayer(player, time, delta, bulletPool, effectsManager);
  return { helper, player, bulletPool, effectsManager, update };
}

describe('HelperShip', () => {
  test('lethal damage disables the ship until respawn when lives remain', () => {
    const { helper, effectsManager, update } = deployed();
    expect(helper.takeDamage(4, 1234, effectsManager)).toBe('respawning');
    expect(helper.remainingLives).toBe(1);
    expect(effectsManager.createExplosion).toHaveBeenCalledWith(110, 216, 0.65);
    update(1733);
    expect(helper.active).toBe(false);
    update(1734);
    expect(helper.active).toBe(true);
    expect(helper.hp).toBe(4);
  });

  test('contact is rate-limited without throttling projectile damage', () => {
    const { helper, effectsManager } = deployed();
    expect(helper.takeContactDamage(1, 1000, effectsManager)).toBe('active');
    expect(helper.takeContactDamage(1, 1200, effectsManager)).toBe('ignored');
    expect(helper.takeDamage(1, 1300, effectsManager)).toBe('active');
    expect(helper.takeContactDamage(1, 1500, effectsManager)).toBe('active');
    expect(helper.hp).toBe(1);
    expect(effectsManager.createSparkBurst).toHaveBeenCalledTimes(3);
    expect(helper.setTint).toHaveBeenCalledTimes(3);
    expect(helper.setTintMode).toHaveBeenCalledTimes(3);
  });

  test('respawns beside the pilot, follows and fires on cadence', () => {
    const { helper, player, bulletPool, effectsManager, update } = deployed();
    helper.takeDamage(4, 0, effectsManager);
    update(500);
    expect([helper.x, helper.y]).toEqual([110, 216]);
    player.x += 100;
    player.y += 50;
    update(599);
    expect(bulletPool.fire).not.toHaveBeenCalled();
    expect(helper.x).toBeCloseTo(128);
    expect(helper.y).toBeCloseTo(225);
    update(600);
    expect(bulletPool.fire).toHaveBeenCalledTimes(1);
  });

  test('pause preserves a real helper respawn deadline', () => {
    const { helper, effectsManager, update } = deployed();
    helper.takeDamage(4, 0, effectsManager);
    const clock = new GameplayClock();
    let paused = false;
    const frame = {
      handlePauseInput: () => {},
      isPausedOrLockedFrame: () => paused,
      updatePausedFrame: () => {},
      updateGameplayFrame: update,
      updateHud: () => {},
    };
    runGameSceneUpdateFrame(frame, 499, clock);
    expect(helper.active).toBe(false);
    paused = true;
    runGameSceneUpdateFrame(frame, 20000, clock);
    expect(helper.active).toBe(false);
    paused = false;
    runGameSceneUpdateFrame(frame, 1, clock);
    expect(helper.active).toBe(true);
  });

  test('follow damping reaches equivalent position and rotation over equal elapsed time', () => {
    function follow(frames: number, ms: number) {
      const { helper, update } = deployed();
      helper.setPosition(0, 0);
      for (let i = 1; i <= frames; i++) update((i * ms) / frames, ms / frames);
      return helper;
    }
    const a = follow(30, 1000),
      b = follow(120, 1000);
    expect(a.x).toBeCloseTo(b.x, 10);
    expect(a.y).toBeCloseTo(b.y, 10);
    expect(a.rotation).toBeCloseTo(b.rotation, 10);
    const throttled = follow(1, 60000);
    expect(throttled.x).toBeGreaterThanOrEqual(0);
    expect(throttled.x).toBeLessThanOrEqual(110);
  });
});
