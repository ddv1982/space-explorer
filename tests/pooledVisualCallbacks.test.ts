import { describe, expect, mock, test } from 'bun:test';
import { mockPhaserModule } from './helpers/phaserMock';
mockPhaserModule();
const { arcadeScene } = await import('./helpers/arcadeScene');
const { Asteroid } = await import('../src/entities/Asteroid');
const { Fighter } = await import('../src/entities/enemies/Fighter');
const { Player } = await import('../src/entities/Player');

function flashScene() {
  const { scene } = arcadeScene();
  const callbacks: (() => void)[] = [];
  Object.assign(scene.time, {
    delayedCall: (_delay: number, fn: (token: number) => void, args: [number], scope: unknown) =>
      callbacks.push(() => fn.apply(scope, args)),
  });
  return { scene, finishFlash: () => callbacks.shift()!() };
}

describe('pooled visual callback guards', () => {
  test('reusing a fighter invalidates a hit flash, but a fresh hit still clears', () => {
    const { scene } = flashScene();
    const enemy = new Fighter(scene, 0, 0);
    enemy.spawn(0, 0);
    enemy.takeDamage(1);
    expect(enemy.setTint).toHaveBeenCalledWith(0xffffff);
    expect(enemy.setTintMode).toHaveBeenCalledWith(1);
    enemy.despawn();
    enemy.spawn(10, 20);
    const clear = mock();
    Object.assign(enemy, { clearTint: clear });
    enemy.preUpdate(100, 100);
    expect(clear).not.toHaveBeenCalled();
    enemy.takeDamage(1);
    enemy.preUpdate(200, 100);
    expect(clear).toHaveBeenCalledTimes(1);
  });
  test('an old collision flash cannot replace a reused asteroid’s tint', () => {
    const { scene } = arcadeScene();
    const rock = new Asteroid(scene, 0, 0);
    rock.spawn(0, 0, 80, { destroyOnPlayerImpact: false, blocksEnemyProjectiles: true, tint: 0x446688 });
    rock.onPlayerCollision();
    expect(rock.setTint).toHaveBeenLastCalledWith(0xffaa66);
    rock.clear();
    rock.spawn(20, 40, 80, { tint: 0x99ccff });
    expect(rock.blocksEnemyProjectiles()).toBe(false);
    rock.preUpdate(100, 100);
    expect(rock.setTint).toHaveBeenLastCalledWith(0x99ccff);
    expect(rock.clearTint).toHaveBeenCalledTimes(1);
    rock.takeDamage(1);
    expect(rock.setTint).toHaveBeenLastCalledWith(0xffffff);
    rock.preUpdate(200, 100);
    expect(rock.setTint).toHaveBeenLastCalledWith(0x99ccff);
  });
  test('a fresh cover rock survives five damage and breaks without a score or pickup event', () => {
    const { scene, emit } = arcadeScene();
    const rock = new Asteroid(scene, 0, 0);
    rock.spawn(0, 0, 120, { blocksEnemyProjectiles: true, hp: 6, scoreValue: 0 });
    rock.takeDamage(5);
    expect(rock.active).toBe(true);
    rock.takeDamage(1);
    expect(rock.active).toBe(false);
    expect(emit).not.toHaveBeenCalled();
  });
  test('a flash from a previous life cannot clear the new shield flash', () => {
    const { scene, finishFlash } = flashScene();
    const player = new Player(scene, 0, 0);
    player.takeDamage({ source: 'bomb', amount: 1 });
    player.spawn(50, 90, { shields: 1 });
    player.takeDamage({ source: 'bomb', amount: 1 });
    expect(player.setTint).toHaveBeenLastCalledWith(0x44aaff);
    finishFlash();
    expect(player.clearTint).toHaveBeenCalledTimes(1);
    finishFlash();
    expect(player.clearTint).toHaveBeenCalledTimes(2);
  });
});
