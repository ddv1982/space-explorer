import { describe, expect, mock, test } from 'bun:test';
import { mockPhaserModule } from './helpers/phaserMock';

mockPhaserModule();
const { escortFixture } = await import('./helpers/escort');
const { LastLifeHelperWing } = await import('../src/systems/LastLifeHelperWing');
const { GAME_SCENE_EVENTS } = await import('../src/systems/GameSceneEvents');
const { EnemyBullet } = await import('../src/entities/EnemyBullet');
const { Scout } = await import('../src/entities/enemies/Scout');

function deploy(count = 1) {
  const fixture = escortFixture();
  const wing = new LastLifeHelperWing(fixture.context);
  for (let i = 0; i < count; i++) wing.updateLastLifeState(1);
  return { ...fixture, wing };
}

describe('LastLifeHelperWing', () => {
  test('two grants deploy distinct ships and restore their independent hulls', () => {
    const { wing, ships, context } = deploy(2);
    expect(ships.map((h) => h.x)).toEqual([80, 120]);
    ships[0].takeDamage(1, 0, context.effectsManager);
    const save = wing.capturePersistentState();
    expect(save.slots.map((slot) => slot.hp)).toEqual([3, 4]);
    const restored = escortFixture(save);
    const next = new LastLifeHelperWing(restored.context);
    expect(next.capturePersistentState()).toEqual(save);
    expect(restored.ships.map((h) => h.hp)).toEqual([3, 4]);
  });

  test('depletion is announced once after the last life, never during respawn', () => {
    const { wing, ships, context, emit } = deploy();
    ships[0].takeDamage(4, 0, context.effectsManager);
    wing.update(500, 16);
    expect(ships[0].active).toBe(true);
    ships[0].takeDamage(4, 501, context.effectsManager);
    wing.update(1000, 16);
    wing.update(1016, 16);
    expect(emit.mock.calls).toEqual([
      [GAME_SCENE_EVENTS.helperWingActivated, 1],
      [GAME_SCENE_EVENTS.helperWingDepleted],
    ]);
  });

  test('both active ships follow and fire independently', () => {
    const { wing, ships, context } = deploy(2);
    context.player.x += 100;
    wing.update(500, 1000 / 60);
    expect(context.bulletPool.fire).toHaveBeenCalledTimes(2);
    expect(ships.map((h) => h.x)).toEqual([98, 138]);
  });

  test('destroy is idempotent even when Phaser has already disposed resources', () => {
    const { wing, ships, clear, destroy } = deploy();
    const disposed = () => {
      throw new TypeError('already destroyed');
    };
    const disable = mock(disposed),
      dispose = mock(disposed);
    Object.assign(ships[0], { disableBody: disable, destroy: dispose });
    clear.mockImplementation(disposed);
    destroy.mockImplementation(disposed);
    wing.destroy();
    wing.destroy();
    expect(disable).toHaveBeenCalledTimes(1);
    expect(dispose).toHaveBeenCalledTimes(1);
    expect(ships[1].destroy).toHaveBeenCalledTimes(1);
    expect(clear).toHaveBeenCalledWith(false, false);
    expect(destroy).toHaveBeenCalledTimes(3);
    expect(wing.capturePersistentState()).toEqual({ slots: [], grantedSlots: 0 });
  });

  test('registered contacts are paced independently from projectile hits', () => {
    const { wing, ships, overlaps, context } = deploy();
    const kill = mock();
    const bullet = Object.assign(new EnemyBullet(context.scene, 0, 0), { active: true, kill });
    const enemy = new Scout(context.scene, 0, 0);
    enemy.active = true;
    const [shot, , contact] = overlaps;
    wing.update(1234, 16);
    contact(enemy, ships[0]);
    contact(enemy, ships[0]);
    shot(bullet, ships[0]);
    expect(kill).toHaveBeenCalledTimes(1);
    expect(ships[0].hp).toBe(2);
  });
});
