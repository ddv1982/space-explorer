import { describe, expect, mock, test } from 'bun:test';

// Wave choices always take the low end, so spawns are predictable in these tests.
mock.module('../src/systems/gameplayRandom', () => ({
  seedWaveRandom: () => {},
  waveRandom: { between: (min: number, _max: number) => min },
  asteroidRandom: { between: (min: number, _max: number) => min },
  wormholeRandom: { between: (min: number, _max: number) => min },
}));

mock.module('phaser', () => {
  return {
    default: {
      Math: {
        Between: (min: number, _max: number) => min,
        Clamp: (value: number, min: number, max: number) => Math.max(min, Math.min(max, value)),
      },
    },
  };
});

const { WaveAsteroidSpawner } = await import('../src/systems/wave/WaveAsteroidSpawner');

type SpawnCall = {
  x: number;
  y: number;
  speed: number;
  config: Record<string, unknown>;
};

function createHarness(width = 800, height = 600) {
  const spawnCalls: SpawnCall[] = [];
  const pooledAsteroid = {
    spawn: (x: number, y: number, speed: number, config: Record<string, unknown>) => {
      spawnCalls.push({ x, y, speed, config });
    },
  };

  const group = {
    getFirstDead: () => pooledAsteroid,
    get: (): null => null,
  };

  const scene = { scale: { getViewPort: () => ({ x: 0, y: 0, width, height }) } };
  const helper = new WaveAsteroidSpawner(scene as never, group as never);

  return {
    helper,
    spawnCalls,
  };
}

describe('WaveAsteroidSpawner', () => {
  test('spawnAsteroids keeps interval gating and returns updated timestamp', () => {
    const { helper, spawnCalls } = createHarness();

    const skippedTimestamp = helper.spawnAsteroids(600, null, { asteroidInterval: 500 } as never, 200);
    expect(skippedTimestamp).toBe(200);
    expect(spawnCalls).toHaveLength(0);

    const spawnedTimestamp = helper.spawnAsteroids(1000, null, { asteroidInterval: 500 } as never, 200);

    expect(spawnedTimestamp).toBe(1000);
    expect(spawnCalls).toHaveLength(1);
    expect(spawnCalls[0]).toEqual({
      x: 20,
      y: -50,
      speed: 60,
      config: {},
    });
  });

  test('corridor walls cover both panoramic flanks while the opening stays in combat', () => {
    const { helper, spawnCalls } = createHarness(3440, 1440);
    helper.spawnEdgeAsteroids({ type: 'rock-corridor', corridorWidth: 190 });
    const xs = spawnCalls.map(({ x }) => x);
    expect(Math.min(...xs)).toBeLessThan(-40);
    expect(Math.max(...xs)).toBeGreaterThan(1320);
    expect(xs.every((x) => Math.abs(x - 640) > 90)).toBe(true);
  });

  test('spawnEdgeAsteroids applies corridor asteroid config', () => {
    const { helper, spawnCalls } = createHarness();

    helper.spawnEdgeAsteroids({
      type: 'rock-corridor',
      laneCount: 2,
      corridorWidth: 190,
      damage: 3,
    });

    // Both walls run from the 190 px corridor out to the screen edges with no ship-sized hole.
    const left = spawnCalls.filter((call) => call.x < 400).map((call) => call.x);
    const right = spawnCalls.filter((call) => call.x > 400).map((call) => call.x);
    expect(left.length).toBeGreaterThanOrEqual(4);
    expect(right.length).toBeGreaterThanOrEqual(4);
    expect(Math.min(...left)).toBeLessThan(40);
    expect(Math.max(...right)).toBeGreaterThan(760);
    // The corridor itself (which drifts a little each trigger) stays open.
    expect(Math.min(...right) - Math.max(...left)).toBeGreaterThanOrEqual(190 + 60);
    for (const wall of [left, right]) {
      const sorted = [...wall].sort((a, b) => a - b);
      for (let index = 1; index < sorted.length; index++) {
        // Smallest corridor rock (scale 1.7) has a 68 px round hitbox; holes stay under the ship's 24 px.
        expect(sorted[index]! - sorted[index - 1]! - 68).toBeLessThan(24);
      }
    }
    for (const call of spawnCalls) {
      expect(call.y).toBe(-50);
      expect(call.config.destroyOnPlayerImpact).toBe(false);
      expect(call.config.indestructible).toBe(true);
      expect(call.config.scoreValue).toBe(0);
      expect(call.config.collisionDamage).toBe(3);
      expect(call.config.blocksEnemyProjectiles).toBe(false);
    }
  });

  test('every Eclipse Narrows wall stops shots and survives a fully upgraded bolt', async () => {
    const { getLevelConfig } = await import('../src/config/LevelsConfig');
    const { helper, spawnCalls } = createHarness();
    const walls = getLevelConfig(8).sections.flatMap(
      (section) => section.hazardEvents?.filter((hazard) => hazard.type === 'rock-corridor') ?? []
    );
    expect(walls).toHaveLength(3);
    for (const wall of walls) helper.spawnEdgeAsteroids(wall);
    expect(spawnCalls.length).toBeGreaterThan(0);
    for (const call of spawnCalls) {
      expect(call.config.blocksEnemyProjectiles).toBe(true);
      expect(call.config.hp).toBe(6);
      expect(call.config.indestructible).toBe(false);
      expect(call.config.scoreValue).toBe(0);
    }
  });

  test('mirrored rocks cross ahead of the spawn row, including on short phones', () => {
    for (const height of [320, 390, 600, 720]) {
      const { helper, spawnCalls } = createHarness(800, height);
      helper.spawnMirroredAsteroids(100, 140);
      expect(spawnCalls).toHaveLength(2);
      for (const call of spawnCalls) {
        const seconds = (400 - call.x) / (call.config.velocityX as number);
        const row = call.y + seconds * call.speed;
        expect(row).toBeLessThanOrEqual(height - 80 - 69);
        expect(row).toBeGreaterThan(height * 0.5);
        if (height === 600) expect(row).toBeCloseTo(450);
      }
    }
  });
});
