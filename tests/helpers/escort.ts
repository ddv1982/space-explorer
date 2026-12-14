import { mock } from 'bun:test';
import Phaser from 'phaser';
import { arcadeScene } from './arcadeScene';
import { HelperShip } from '../../src/entities/HelperShip';
import type { LastLifeHelperWing } from '../../src/systems/LastLifeHelperWing';
import type { PersistentHelperWingState } from '../../src/systems/PlayerState';

type Context = ConstructorParameters<typeof LastLifeHelperWing>[0];

/** Let the real ship own its loadout, damage, firing and respawn timers. Stub only Phaser's host calls. */
export function escortFixture(persistentState?: PersistentHelperWingState) {
  const { scene, emit } = arcadeScene();
  const ships: HelperShip[] = [];
  const group = new Phaser.Physics.Arcade.Group(scene.physics.world, scene);
  const clear = mock();
  const destroy = mock();
  const overlaps: Array<(a: unknown, b: unknown) => void> = [];
  const create = () => {
    const ship = new HelperShip(scene, 0, 0);
    ships.push(ship);
    return ship;
  };
  Object.assign(group, { create, get: () => ships.find((ship) => !ship.active) ?? create(), clear });
  Object.assign(scene.physics.add, {
    group: () => group,
    overlap(_target: unknown, _group: unknown, callback: (a: unknown, b: unknown) => void) {
      overlaps.push(callback);
      return { destroy };
    },
  });
  const context = {
    scene,
    persistentState,
    config: {
      shipCount: 2,
      helperLives: 2,
      hpScaleFromPlayer: 0.5,
      fireRateMs: 100,
      respawnDelayMs: 500,
      spacing: 40,
      followOffsetY: 16,
    },
    player: { x: 100, y: 200, rotation: 0.4, isAlive: true, maxHp: 8 },
    bulletPool: { fire: mock(() => null) },
    effectsManager: { createExplosion: mock(), createSparkBurst: mock(), createMuzzleFlash: mock() },
    enemyPool: {
      getEnemyBulletGroup: () => group,
      getBombGroup: () => group,
      getEnemyGroupRegistry: () => [{ group, key: 'impact', playerCollisionBehavior: 'impact' }],
    },
  } satisfies Context;
  return { context, ships, create, overlaps, emit, clear, destroy };
}
