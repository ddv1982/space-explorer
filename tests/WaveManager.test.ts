import { describe, expect, mock, test } from 'bun:test';

import type { AsteroidSpawnConfig } from '../src/entities/Asteroid';
import { mockPhaserModule } from './helpers/phaserMock';
import { getLevelConfig, type LevelConfig, type LevelSectionConfig } from '@/config/LevelsConfig';

// Wave choices always take the low end, so spawns are predictable in these tests.
mock.module('../src/systems/gameplayRandom', () => ({
  seedWaveRandom: () => {},
  waveRandom: { between: (min: number, _max: number) => min },
  asteroidRandom: { between: (min: number, _max: number) => min },
  wormholeRandom: { between: (min: number, _max: number) => min },
}));

mockPhaserModule();
const { default: Phaser } = await import('phaser');
const { arcadeScene } = await import('./helpers/arcadeScene');
const { EnemyPool } = await import('../src/systems/EnemyPool');
const { Scout } = await import('../src/entities/enemies/Scout');
const { HazardBeamSystem } = await import('../src/systems/HazardBeamSystem');
const { WaveManager } = await import('../src/systems/WaveManager');
const { GAME_SCENE_EVENTS } = await import('../src/systems/GameSceneEvents');
const { GameplayClock, runGameSceneUpdateFrame } = await import('../src/scenes/gameScene/updateFrame');

function createLevelConfig(overrides: Partial<Extract<LevelConfig, { boss: null }>> = {}): LevelConfig {
  return {
    name: 'Test Level',
    planetName: 'Test Planet',
    bgColor: '#000000',
    accentColor: 0xffffff,
    planetPalette: [0xffffff, 0x111111],
    enemies: [{ type: 'scout', weight: 1 }],
    encounterSize: { min: 1, max: 1 },
    spawnRateMultiplier: 1,
    levelDistance: 1000,
    terrain: 'aurora',
    boss: null,
    lastLifeHelperWing: null,
    bossTriggerProgress: 1,
    asteroidInterval: 500,
    sections: [],
    music: getLevelConfig(1).music,
    ...overrides,
  };
}

function createSection(overrides: Partial<LevelSectionConfig> = {}): LevelSectionConfig {
  return {
    id: 'section',
    startProgress: 0,
    endProgress: 1,
    phase: 'hazard',
    tensionArc: 'constant',
    ...overrides,
  };
}

function createWaveManagerHarness(levelConfig: LevelConfig) {
  const rocks: { x: number; y: number; speed: number; config: AsteroidSpawnConfig }[] = [];
  const emittedEvents: string[] = [];
  const spawnedEnemies: Array<{ type: string; x: number; y: number }> = [];
  const spawnedPowerUps: Array<{ x: number; y: number; type: string }> = [];
  const markedAces: Array<{ type: string; x: number; y: number }> = [];
  const { scene } = arcadeScene();
  const asteroidGroup = new Phaser.Physics.Arcade.Group(scene.physics.world, scene);
  asteroidGroup.getFirstDead = () => ({
    spawn(x: number, y: number, speed: number, config: AsteroidSpawnConfig) {
      rocks.push({ x, y, speed, config });
    },
  });
  const powerUpGroup = new Phaser.Physics.Arcade.Group(scene.physics.world, scene);
  Object.assign(powerUpGroup, {
    getFirstDead: () => ({
      spawn: (x: number, y: number, type: string) => {
        spawnedPowerUps.push({ x, y, type });
      },
    }),
    get: (): null => null,
  });
  scene.physics.add.group = () => asteroidGroup;
  scene.events.emit = (eventName, value) => {
    emittedEvents.push(`${String(eventName)}:${value}`);
    return true;
  };

  const enemyPool = new EnemyPool();
  enemyPool.spawnEnemy = (type, x, y) => {
    spawnedEnemies.push({ type, x, y });
    const enemy = new Scout(scene, x, y);
    enemy.active = true;
    enemy.markAsAce = () => {
      markedAces.push({ type, x, y });
    };
    return enemy;
  };

  const manager = new WaveManager(scene, enemyPool, levelConfig, false);
  manager.setPowerUpGroup(powerUpGroup);

  return {
    manager,
    asteroidGroup,
    emittedEvents,
    spawnedEnemies,
    spawnedPowerUps,
    markedAces,
    rocks,
  };
}

describe('WaveManager', () => {
  test('update spawns configured encounter batches and asteroid updates once the interval gate opens', () => {
    const levelConfig = createLevelConfig();
    const harness = createWaveManagerHarness(levelConfig);

    harness.manager.update(2500, 2500, 0.4);

    expect(harness.manager.asteroidGroup).toBe(harness.asteroidGroup);
    expect(harness.rocks).toEqual([{ x: 20, y: -50, speed: 60, config: { tint: expect.any(Number) } }]);
    expect(harness.spawnedEnemies).toEqual([
      {
        type: 'scout',
        x: 50,
        y: -100,
      },
    ]);
    expect(harness.emittedEvents).toEqual([`${GAME_SCENE_EVENTS.enemySpawnWarning}:120`]);
  });

  test('update triggers gravity-well hazards with mirrored asteroids and preferred hazard encounters', () => {
    const activeSection = createSection({
      id: 'gravity-well-section',
      hazardEvents: [
        {
          type: 'gravity-well',
          intensity: 0.75,
          cadenceMs: 500,
        },
      ],
      enemyFocus: [
        { type: 'fighter', weight: 1 },
        { type: 'gunship', weight: 1 },
      ],
    });
    const levelConfig = createLevelConfig({
      enemies: activeSection.enemyFocus ?? [],
      sections: [activeSection],
    });
    const harness = createWaveManagerHarness(levelConfig);

    harness.manager.update(0, 0, 0.2);
    harness.manager.update(600, 600, 0.2);

    const [left, right] = harness.rocks;
    expect([left.speed, right.speed]).toEqual([110, 110]);
    expect(left.x + right.x).toBe(800);
    expect(left.config.velocityX).toBeGreaterThan(0);
    expect(right.config.velocityX).toBe(-left.config.velocityX!);
    expect(harness.spawnedEnemies).toEqual([
      { type: 'fighter', x: 100, y: -80 },
      { type: 'fighter', x: 100, y: -80 },
      { type: 'fighter', x: 100, y: -80 },
    ]);
    expect(harness.emittedEvents).toEqual([`${GAME_SCENE_EVENTS.enemySpawnWarning}:120`]);
  });

  test('update routes solar-flare and laser-lattice hazards to the hazard beam system', () => {
    const activeSection = createSection({
      id: 'beam-section',
      hazardEvents: [
        { type: 'solar-flare', intensity: 0.6, cadenceMs: 400 },
        { type: 'laser-lattice', intensity: 0.4, cadenceMs: 400 },
      ],
    });
    const levelConfig = createLevelConfig({ sections: [activeSection] });
    const harness = createWaveManagerHarness(levelConfig);

    const beamCalls: Array<{ kind: string; intensity: number }> = [];
    const beams = new HazardBeamSystem();
    Object.assign(beams, {
      spawnSolarFlare: (intensity: number) => beamCalls.push({ kind: 'solar-flare', intensity }),
      spawnLaserLattice: (intensity: number) => beamCalls.push({ kind: 'laser-lattice', intensity }),
    } satisfies Pick<InstanceType<typeof HazardBeamSystem>, 'spawnSolarFlare' | 'spawnLaserLattice'>);
    harness.manager.setHazardBeamSystem(beams);

    harness.manager.update(0, 0, 0.2);
    harness.manager.update(500, 500, 0.2);

    expect(beamCalls).toEqual([
      { kind: 'solar-flare', intensity: 0.6 },
      { kind: 'laser-lattice', intensity: 0.4 },
    ]);
  });

  test('update telegraphs wormhole-spawn portals and reframes queued packs before they materialize', () => {
    const activeSection = createSection({
      id: 'wormhole-section',
      hazardEvents: [
        { type: 'wormhole-spawn', intensity: 0.5, cadenceMs: 500, durationMs: 600, enemyTypes: ['dodger'] },
      ],
      enemyFocus: [
        { type: 'scout', weight: 1 },
        { type: 'dodger', weight: 1 },
      ],
    });
    const levelConfig = createLevelConfig({
      enemies: activeSection.enemyFocus ?? [],
      sections: [activeSection],
    });
    const harness = createWaveManagerHarness(levelConfig);

    harness.manager.update(0, 0, 0.2);
    harness.manager.update(600, 600, 0.2);

    expect(harness.emittedEvents).toEqual([
      `${GAME_SCENE_EVENTS.wormholeTelegraph}:80`,
      `${GAME_SCENE_EVENTS.wormholeTelegraph}:80`,
    ]);
    expect(harness.spawnedEnemies).toEqual([]);

    // Wall-clock jumps do not advance the portal: only active gameplay delta does.
    harness.manager.reframePendingSpawns(0.5, 0.8);
    harness.manager.update(600, 599, 0.2);
    expect(harness.spawnedEnemies).toEqual([]);
    harness.manager.update(600, 1, 0.2);

    expect(harness.spawnedEnemies).toEqual([
      { type: 'dodger', x: 14, y: 120 },
      { type: 'dodger', x: 40, y: 120 },
      { type: 'dodger', x: 66, y: 120 },
      { type: 'dodger', x: 14, y: 120 },
      { type: 'dodger', x: 40, y: 120 },
      { type: 'dodger', x: 66, y: 120 },
    ]);
  });

  test('section changes cancel pending wormhole packs', () => {
    const wormholeSection = createSection({
      id: 'wormhole-section',
      startProgress: 0,
      endProgress: 0.5,
      hazardEvents: [{ type: 'wormhole-spawn', intensity: 0, cadenceMs: 500 }],
    });
    const nextSection = createSection({ id: 'next-section', startProgress: 0.5, endProgress: 1 });
    const harness = createWaveManagerHarness(
      createLevelConfig({
        sections: [wormholeSection, nextSection],
      })
    );

    harness.manager.update(0, 0, 0.2);
    harness.manager.update(600, 600, 0.2);
    harness.manager.update(1200, 600, 0.8);

    expect(harness.spawnedEnemies).toEqual([]);
  });

  test('death relief cancels pending wormhole packs', () => {
    const activeSection = createSection({
      hazardEvents: [{ type: 'wormhole-spawn', intensity: 0, cadenceMs: 500 }],
    });
    const harness = createWaveManagerHarness(createLevelConfig({ sections: [activeSection] }));

    harness.manager.update(0, 0, 0.2);
    harness.manager.update(600, 600, 0.2);
    harness.manager.applyDeathRelief();
    harness.manager.update(600, 600, 0.2);

    expect(harness.spawnedEnemies).toEqual([]);
  });

  test('update triggers lane-based signature waves once when section progress crosses the threshold', () => {
    const activeSection = createSection({
      signatureWaves: [
        {
          id: 'lane-read-check',
          triggerProgress: 0.5,
          enemies: [
            { type: 'scout', lane: 'left', y: -70 },
            { type: 'fighter', lane: 'center' },
            { type: 'bomber', lane: 'right', y: -90 },
          ],
        },
      ],
    });
    const harness = createWaveManagerHarness(createLevelConfig({ sections: [activeSection] }));

    harness.manager.update(100, 16, 0.4);
    harness.manager.update(200, 16, 0.6);
    harness.manager.update(300, 16, 0.7);

    expect(harness.spawnedEnemies).toEqual([
      { type: 'scout', x: 80, y: -70 },
      { type: 'fighter', x: 400, y: -80 },
      { type: 'bomber', x: 720, y: -90 },
    ]);
    expect(harness.emittedEvents).toEqual([
      `${GAME_SCENE_EVENTS.enemySpawnWarning}:80`,
      `${GAME_SCENE_EVENTS.enemySpawnWarning}:400`,
      `${GAME_SCENE_EVENTS.enemySpawnWarning}:720`,
    ]);
  });

  test('update gilds only the authored ace entries of a signature wave', () => {
    const activeSection = createSection({
      signatureWaves: [
        {
          id: 'ace-priority-check',
          triggerProgress: 0.5,
          enemies: [
            { type: 'splitter', lane: 'left', ace: true },
            { type: 'gunship', lane: 'right' },
          ],
        },
      ],
    });
    const harness = createWaveManagerHarness(createLevelConfig({ sections: [activeSection] }));

    harness.manager.update(100, 16, 0.4);
    harness.manager.update(200, 16, 0.6);

    expect(harness.spawnedEnemies).toEqual([
      { type: 'splitter', x: 80, y: -80 },
      { type: 'gunship', x: 720, y: -80 },
    ]);
    expect(harness.markedAces).toEqual([{ type: 'splitter', x: 80, y: -80 }]);
  });

  test('update gilds the lead members of a choreographed wave up to its aceCount', () => {
    const activeSection = createSection({
      waves: [
        {
          atMs: 300,
          formation: 'line',
          type: 'gunship',
          count: 3,
          lane: 3,
          aceCount: 1,
        },
      ],
    });
    const harness = createWaveManagerHarness(createLevelConfig({ sections: [activeSection], enemies: [] }));

    harness.manager.update(0, 300, 0.1);

    expect(harness.spawnedEnemies).toEqual([
      { type: 'gunship', x: 344, y: -60 },
      { type: 'gunship', x: 400, y: -60 },
      { type: 'gunship', x: 456, y: -60 },
    ]);
    expect(harness.markedAces).toEqual([{ type: 'gunship', x: 344, y: -60 }]);
  });

  test('update triggers authored recovery drops once through the configured power-up group', () => {
    const activeSection = createSection({
      recoveryDrops: [
        {
          id: 'recover-after-climax',
          triggerProgress: 0.45,
          type: 'shield',
          lane: 'center',
        },
      ],
    });
    const harness = createWaveManagerHarness(createLevelConfig({ sections: [activeSection] }));

    harness.manager.update(100, 16, 0.44);
    harness.manager.update(200, 16, 0.45);
    harness.manager.update(300, 16, 0.8);

    expect(harness.spawnedPowerUps).toEqual([{ x: 400, y: -40, type: 'shield' }]);
  });

  test('update fires choreographed section waves on accumulated gameplay delta, ignoring wall-clock jumps', () => {
    const activeSection = createSection({
      waves: [{ atMs: 300, formation: 'line', type: 'scout', count: 3, lane: 3 }],
    });
    const harness = createWaveManagerHarness(createLevelConfig({ sections: [activeSection], enemies: [] }));

    harness.manager.update(0, 100, 0.1);
    // A wall-clock jump with an ordinary frame delta (e.g. resuming after a
    // pause) must not compress the wave schedule into a burst.
    harness.manager.update(50000, 100, 0.2);
    expect(harness.spawnedEnemies).toEqual([]);

    harness.manager.update(50100, 100, 0.3);
    expect(harness.spawnedEnemies).toEqual([
      { type: 'scout', x: 344, y: -60 },
      { type: 'scout', x: 400, y: -60 },
      { type: 'scout', x: 456, y: -60 },
    ]);
    expect(harness.emittedEvents).toEqual([
      `${GAME_SCENE_EVENTS.enemySpawnWarning}:344`,
      `${GAME_SCENE_EVENTS.enemySpawnWarning}:400`,
      `${GAME_SCENE_EVENTS.enemySpawnWarning}:456`,
    ]);
  });

  test('encounter and hazard cadence receive only accumulated gameplay time across pause', () => {
    const activeSection = createSection({
      // Keep ordinary rocks out of the way so only the timed bursts reach the pool.
      asteroidInterval: 5000,
      hazardEvents: [{ type: 'ambient-asteroids', cadenceMs: 500, durationMs: 1200 }],
    });
    const harness = createWaveManagerHarness(createLevelConfig({ sections: [activeSection] }));
    let paused = false;
    const delegate = {
      handlePauseInput: () => {},
      isPausedOrLockedFrame: () => paused,
      updatePausedFrame: () => {},
      updateGameplayFrame: (time: number, delta: number) => harness.manager.update(time, delta, 0.2),
      updateHud: () => {},
    };

    const clock = new GameplayClock();
    runGameSceneUpdateFrame(delegate, 0, clock);
    runGameSceneUpdateFrame(delegate, 400, clock);
    paused = true;
    runGameSceneUpdateFrame(delegate, 49_600, clock);
    paused = false;
    runGameSceneUpdateFrame(delegate, 100, clock);

    expect(harness.rocks).toEqual([]);
    expect(harness.spawnedEnemies).toEqual([]);

    runGameSceneUpdateFrame(delegate, 1, clock);
    expect(harness.rocks).toHaveLength(3);

    runGameSceneUpdateFrame(delegate, 500, clock);
    expect(harness.rocks).toHaveLength(3);
    runGameSceneUpdateFrame(delegate, 1, clock);
    expect(harness.rocks).toHaveLength(6);

    // The duration window also excludes paused wall time, then closes on gameplay time.
    runGameSceneUpdateFrame(delegate, 200, clock);
    runGameSceneUpdateFrame(delegate, 501, clock);
    expect(harness.rocks).toHaveLength(6);
  });

  test('updateBossAdds trickles scout lines on the configured interval when the level enables them', () => {
    const harness = createWaveManagerHarness(createLevelConfig({ bossAddWaves: true }));

    harness.manager.updateBossAdds(13000);
    expect(harness.spawnedEnemies).toEqual([
      { type: 'scout', x: 60, y: -50 },
      { type: 'scout', x: 112, y: -50 },
      { type: 'scout', x: 164, y: -50 },
    ]);

    harness.manager.updateBossAdds(7000);
    expect(harness.spawnedEnemies).toHaveLength(3);

    harness.manager.updateBossAdds(6000);
    expect(harness.spawnedEnemies).toHaveLength(6);
  });

  test('updateBossAdds is a no-op when the level does not enable boss add-waves', () => {
    const harness = createWaveManagerHarness(createLevelConfig());

    harness.manager.updateBossAdds(13000);

    expect(harness.spawnedEnemies).toEqual([]);
  });

  test('applyDeathRelief stretches the encounter interval while relief is active', () => {
    const harness = createWaveManagerHarness(createLevelConfig());

    harness.manager.applyDeathRelief();
    harness.manager.update(100_000, 16, 0.4);
    expect(harness.spawnedEnemies).toHaveLength(1);

    // A large scene-clock advance with only one gameplay frame does not consume relief.
    harness.manager.update(102_100, 16, 0.4);
    expect(harness.spawnedEnemies).toHaveLength(1);

    harness.manager.update(102_100, 8000, 0.4);
    expect(harness.spawnedEnemies).toHaveLength(2);
  });
});
