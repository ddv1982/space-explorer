import { describe, expect, mock, test } from 'bun:test';
import { mockPhaserModule } from './helpers/phaserMock';

mockPhaserModule();

const { Player } = await import('../src/entities/Player');
const { arcadeScene } = await import('./helpers/arcadeScene');

const idleKeys = {
  isLeft: () => false,
  isRight: () => false,
  isDown: () => false,
  isUp: () => false,
  getTouchDesiredVelocity: () => null,
};

function createPlayer() {
  const { scene } = arcadeScene();
  const player = new Player(scene, 0, 0);
  player.setPosition(0, 0);
  return player;
}

describe('Player', () => {
  test('a shield absorbs damage and protects the hull for 800 ms', () => {
    const player = createPlayer();
    player.shields = 2;
    const hit = () => player.takeDamage({ amount: 3, source: 'bomb' });
    expect(hit()).toEqual({ outcome: 'absorbed', source: 'bomb', hullDamage: 0 });
    expect(player.setTint).toHaveBeenCalledTimes(1);
    player.update(idleKeys, 799);
    expect(hit().outcome).toBe('ignored');
    expect(player.shields).toBe(1);
    player.update(idleKeys, 1);
    expect(hit().outcome).toBe('absorbed');
    expect(player.shields).toBe(0);
    expect(player.hp).toBe(5);
    expect(player.isAlive).toBe(true);
  });

  describe('momentum flight', () => {
    let touchVelocity: { vx: number; vy: number } | null = null;
    const touchCalls: number[] = [];
    const idle = {
      ...idleKeys,
      getTouchDesiredVelocity: (_x: number, _y: number, generation: number) => {
        touchCalls.push(generation);
        return touchVelocity;
      },
    };
    const right = { ...idle, isRight: () => true };

    function createMomentumPlayer() {
      const player = createPlayer();
      touchVelocity = null;
      touchCalls.length = 0;
      return {
        player,
        velocity: player.body!.velocity,
        setAcceleration: player.setAcceleration,
        setVelocity: player.setVelocity,
      };
    }

    test('a second rapid-fire pickup refreshes eight gameplay seconds without stacking', () => {
      const { player } = createMomentumPlayer();
      const base = player.fireRate;
      player.boostFireRate();
      player.update(idle, 7000);
      player.boostFireRate();
      player.update(idle, 7999);
      expect(player.fireRate).toBeCloseTo(base * 0.7);
      player.update(idle, 1);
      expect(player.fireRate).toBe(base);
    });

    test('a hard left bank selects the outer frame instead of Phaser’s default frame', () => {
      const { player } = createMomentumPlayer();
      player.update({ ...idle, isLeft: () => true }, 500);
      expect(player.setFrame).toHaveBeenCalledWith('0', false, false);
    });

    test('sets body velocity from the flight model with zero acceleration', () => {
      const { player, setAcceleration, setVelocity } = createMomentumPlayer();
      player.update(right, 1000 / 60);
      expect(setAcceleration).toHaveBeenCalledWith(0, 0);
      const { x: vx, y: vy } = player.body!.velocity;
      expect(setVelocity).toHaveBeenCalledWith(vx, vy);
      expect(vx).toBeGreaterThan(0);
      expect(vx).toBeLessThan(480);
      expect(vy).toBe(0);
      expect(player.rotation).toBeGreaterThan(0);
    });

    test('small keyboard taps settle sooner without changing acceleration', () => {
      const { player, velocity } = createMomentumPlayer();
      player.update(right, 100);
      expect(velocity.x).toBeCloseTo(160);
      player.update(idle, 100);
      expect(velocity.x).toBeCloseTo(40);
      player.update(idle, 40);
      expect(velocity.x).toBe(0);
    });

    test('glides after release instead of stopping dead', () => {
      const { player, velocity } = createMomentumPlayer();
      for (let i = 0; i < 60; i++) player.update(right, 1000 / 60);
      player.update(idle, 1000 / 60);
      expect(velocity.x).toBeGreaterThan(300);
    });

    test('paused update with delta 0 leaves velocity and bank unchanged', () => {
      const { player, velocity } = createMomentumPlayer();
      for (let i = 0; i < 10; i++) player.update(right, 1000 / 60);
      const before = { vx: velocity.x, vy: velocity.y, rotation: player.rotation };
      player.update(idle, 0);
      expect({ vx: velocity.x, vy: velocity.y, rotation: player.rotation }).toEqual(before);
    });

    test('spawn resets bank and drag override so the new ship starts at rest', () => {
      const { player, setVelocity } = createMomentumPlayer();
      for (let i = 0; i < 30; i++) player.update(right, 1000 / 60);
      player.update(idle, 1000 / 60);
      const generationBeforeSpawn = touchCalls.at(-1);
      player.spawn(10, 20);
      player.update(idle, 1000 / 60);
      expect(player.rotation).toBe(0);
      expect(setVelocity).toHaveBeenLastCalledWith(0, 0);
      // A held finger must re-anchor to the respawned ship rather than steer it back.
      expect(touchCalls.at(-1)).toBe(generationBeforeSpawn! + 1);
    });

    test('opposing inputs cancel and each direction is read once per update', () => {
      const { player, setVelocity } = createMomentumPlayer();
      const input = {
        ...idle,
        isLeft: mock(() => true),
        isRight: mock(() => true),
        isUp: mock(() => true),
        isDown: mock(() => true),
      };
      player.update(input, 1000 / 60);
      expect(setVelocity).toHaveBeenLastCalledWith(0, 0);
      expect(player.isMovingUp).toBe(false);
      for (const direction of [input.isLeft, input.isRight, input.isUp, input.isDown]) {
        expect(direction).toHaveBeenCalledTimes(1);
      }
    });

    test('keyboard steering re-anchors a held touch drag so releasing the key never pulls the ship back', () => {
      const { player } = createMomentumPlayer();
      touchVelocity = { vx: 0, vy: 0 };
      player.update(idle, 1000 / 60);
      const anchoredGeneration = touchCalls.at(-1)!;
      for (let i = 0; i < 10; i++) player.update(right, 1000 / 60);
      player.update(idle, 1000 / 60);
      expect(touchCalls.at(-1)).not.toBe(anchoredGeneration);
    });

    test('keyboard input takes priority over touch drag steering', () => {
      const { player, velocity } = createMomentumPlayer();
      touchVelocity = { vx: -480, vy: 0 };
      player.update(right, 1000 / 60);
      const keyboardVx = velocity.x;
      expect(keyboardVx).toBeGreaterThan(0);
      // Releasing the key hands thrust back to the drag.
      for (let i = 0; i < 45; i++) player.update(idle, 1000 / 60);
      expect(velocity.x).toBeLessThan(-470);
    });
  });
});
