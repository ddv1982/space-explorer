import { getLevelConfig } from '../src/config/LevelsConfig';
import { mockPhaserModule } from './helpers/phaserMock';
import type { PlayerDeathFlowOutcome } from '../src/scenes/gameScene/GameSceneFlowController';
import { EventEmitter } from 'node:events';
import { GAME_SCENE_EVENTS } from '../src/systems/GameSceneEvents';
import { describe, expect, mock, test } from 'bun:test';

const { audioManager } = await import('../src/systems/AudioManager');
const playSfx = mock();
const startMusic = mock();
Object.assign(audioManager, {
  playSfx,
  startMusic,
  stopMusic: mock(),
});
const trySpawnRandomPowerUp = mock();
const spawnGuaranteedPowerUp = mock();
mock.module('../src/systems/powerUps', () => ({ trySpawnRandomPowerUp, spawnGuaranteedPowerUp }));
mock.module('../src/utils/layout', () => ({
  getCombatBounds: () => ({ centerX: 400 }),
  stereoPan: () => 0,
}));
mockPhaserModule();
const { default: Phaser } = await import('phaser');
const { arcadeScene } = await import('./helpers/arcadeScene');
const { Player } = await import('../src/entities/Player');
const { bindSceneEvents, createCombatHandlers } = await import('../src/scenes/gameScene/combatFeedbackHandlers');
const { runBestEffort } = await import('../src/utils/runBestEffort');
const { HIT_STOP_MS } = await import('../src/systems/HitStop');

describe('runBestEffort', () => {
  test('swallows effect errors', () => {
    let called = false;

    expect(() => {
      runBestEffort(() => {
        called = true;
        throw new Error('boom');
      });
    }).not.toThrow();

    expect(called).toBe(true);
  });
});

function createCombatFeedbackHarness(
  options: {
    late?: 'overdrive' | 'bulwark' | 'salvager';
    playerDeathOutcome?: PlayerDeathFlowOutcome;
    boss?: { x: number; y: number } | null;
    persistHelperWingState?: () => void;
    suspendForTransition?: () => void;
    suspendPicketsForTransition?: () => void;
    queueLevelComplete?: () => void;
    registerKill?: (score: number) => number;
    enemies?: unknown[];
    spawnedBoss?: unknown;
  } = {}
) {
  const onPlayerHit = mock();
  const { scene } = arcadeScene();
  const player = new Player(scene, 24, 48);
  player.setPosition(24, 48);
  const playDeathAnimation = mock();
  player.playDeathAnimation = playDeathAnimation;
  const powerUpGroup = new Phaser.Physics.Arcade.Group(scene.physics.world, scene);
  const clearBulletsAround = mock(() => 3);
  const handlePlayerDeath = mock(
    (): PlayerDeathFlowOutcome =>
      options.playerDeathOutcome ?? {
        status: 'respawn-started',
        levelCompleteQueued: false,
        remainingLives: 1,
      }
  );
  const queueLevelComplete = mock(() => options.queueLevelComplete?.());
  const createExplosion = mock();
  const createScorePopup = mock();
  const createFastKillPopup = mock();
  const addScore = mock();
  const registerKill = mock(options.registerKill ?? ((score: number) => score));
  const hideBossBar = mock();
  const markBossDefeated = mock();
  const setBoss = mock();
  const persistHelperWingState = mock(() => options.persistHelperWingState?.());
  const suspendForTransition = mock(() => options.suspendForTransition?.());
  const suspendPicketsForTransition = mock(() => options.suspendPicketsForTransition?.());
  const syncLastLifeHelperWingState = mock();
  const markBossSpawned = mock();
  const clearPlayerHazards = mock();
  const showBossWarning = mock();
  const showBossBar = mock();
  const hitStop = mock();
  const recordGunChargeKill = mock();
  const resetGunCharge = mock();

  const hud = {
    showBossWarning,
    showBossBar,
    hideBossBar,
    showBossPhaseAnnouncement: mock(),
    showHelperWingAnnouncement: mock(),
    showHelperWingDepletedAnnouncement: mock(),
    showEliteWaveAnnouncement: mock(),
    showPicketOnlineAnnouncement: mock(),
  };
  const handlers = createCombatHandlers({
    scene,
    player,
    shipSystems: {
      getSystems: () => ({ support: null, late: options.late ?? null }),
      recordKill: recordGunChargeKill,
      resetGunCharge,
    },
    scoreManager: {
      addScore,
      registerKill,
      onPlayerHit,
      onPlayerDeath: mock(),
    },
    effectsManager: {
      createScorePopup,
      createFastKillPopup,
      createExplosion,
      splitHull: mock(),
      createSurgePulse: mock(),
      pulseCameraColor: mock(),
      createBulletTrail: mock(),
      createEnemyBulletTrail: mock(),
      createEngineExhaust: mock(),
      createSpawnWarning: mock(),
      createWormholeTelegraph: mock(),
    },
    handlePlayerDeath,
    isPlayerDeathTransitionActive: mock(() => false),
    queueLevelComplete,
    levelManager: {
      markBossDefeated,
      markBossSpawned,
      getLevelConfig: () => getLevelConfig(6),
    },
    collisionManager: { clearPlayerHazards },
    waveManager: { applyDeathRelief: mock() },
    grazeSurge: { clearBulletsAround, setBossActive: mock(), getGaugeRatio: () => 0.5 },
    enemyPool: { getAllEnemies: () => options.enemies ?? [], spawnBoss: mock(() => options.spawnedBoss) } as never,
    hud,
    landscape: { arrive: mock() },
    getBoss: () => (options.boss ?? null) as never,
    setBoss,
    lastLifeHelperWing: { suspendForTransition },
    picketTurrets: { suspendForTransition: suspendPicketsForTransition },
    powerUpGroup,
    persistHelperWingState,
    syncLastLifeHelperWingState,
    getGameplayNow: () => 1000,
    hitStop,
  });

  return {
    hitStop,
    recordGunChargeKill,
    resetGunCharge,
    clearBulletsAround,
    handlers,
    onPlayerHit,
    player,
    powerUpGroup,
    handlePlayerDeath,
    queueLevelComplete,
    createExplosion,
    createScorePopup,
    createFastKillPopup,
    addScore,
    registerKill,
    hideBossBar,
    markBossDefeated,
    setBoss,
    persistHelperWingState,
    suspendForTransition,
    suspendPicketsForTransition,
    syncLastLifeHelperWingState,
    markBossSpawned,
    clearPlayerHazards,
    showBossWarning,
    showBossBar,
  };
}

describe('createCombatHandlers', () => {
  test('shield and hull cues differ while both preserve the existing score penalty', () => {
    const harness = createCombatFeedbackHarness();
    harness.handlers.playerHit({ outcome: 'absorbed', source: 'mine', hullDamage: 0 });
    expect(playSfx).toHaveBeenLastCalledWith('hitShield');
    // A shield block keeps the flow; a hull hit holds for a moment.
    expect(harness.hitStop).not.toHaveBeenCalled();
    harness.handlers.playerHit({ outcome: 'damaged', source: 'beam', hullDamage: 1.25 });
    expect(playSfx).toHaveBeenLastCalledWith('hitHull');
    expect(harness.hitStop).toHaveBeenCalledWith(HIT_STOP_MS.playerHullHit);
    expect(harness.onPlayerHit).toHaveBeenCalledTimes(2);
  });

  test('enemy deaths award points and feedback only for the lifetime of the session', () => {
    playSfx.mockClear();
    trySpawnRandomPowerUp.mockClear();
    spawnGuaranteedPowerUp.mockClear();
    const harness = createCombatFeedbackHarness();

    const events = new EventEmitter();
    const observer = mock();
    events.on(GAME_SCENE_EVENTS.enemyDeath, observer);
    const detach = bindSceneEvents(events, harness.handlers);
    events.emit(GAME_SCENE_EVENTS.enemyDeath, 500, 12, 34);
    detach();
    events.emit(GAME_SCENE_EVENTS.enemyDeath, 500, 12, 34);
    expect(observer).toHaveBeenCalledTimes(2);

    expect(harness.registerKill).toHaveBeenCalledWith(500, 1000);
    expect(harness.createScorePopup).toHaveBeenCalledWith(12, 34, 500);
    expect(playSfx).toHaveBeenCalledWith('explosionSmall', expect.any(Number));
    expect(trySpawnRandomPowerUp).toHaveBeenCalledWith(harness.powerUpGroup, 12, 34);
    expect(spawnGuaranteedPowerUp).not.toHaveBeenCalled();
    expect(harness.hitStop).not.toHaveBeenCalled();
    expect(harness.recordGunChargeKill).toHaveBeenCalledTimes(1);
  });

  test('uncredited impacts cannot grow a chain or recharge guns, but preserve guaranteed drops', () => {
    const harness = createCombatFeedbackHarness();
    trySpawnRandomPowerUp.mockClear();
    spawnGuaranteedPowerUp.mockClear();
    harness.handlers.enemyDeath(0, 20, 40, false);
    harness.handlers.enemyDeath(0, 20, 50, true);
    expect(harness.registerKill).not.toHaveBeenCalled();
    expect(harness.recordGunChargeKill).not.toHaveBeenCalled();
    expect(harness.createScorePopup).not.toHaveBeenCalled();
    expect(trySpawnRandomPowerUp).not.toHaveBeenCalled();
    expect(spawnGuaranteedPowerUp).toHaveBeenCalledTimes(1);
    expect(spawnGuaranteedPowerUp).toHaveBeenCalledWith(harness.powerUpGroup, 20, 50);
  });

  test('handleEnemyDeath grants a marked ace exactly one guaranteed drop and skips the random roll', () => {
    trySpawnRandomPowerUp.mockClear();
    spawnGuaranteedPowerUp.mockClear();
    const harness = createCombatFeedbackHarness({ registerKill: (score) => score * 4 });

    harness.handlers.enemyDeath(1000, 12, 34, true);

    expect(harness.registerKill).toHaveBeenCalledWith(1000, 1000);
    expect(harness.createScorePopup).toHaveBeenCalledWith(12, 34, 4000);
    expect(spawnGuaranteedPowerUp).toHaveBeenCalledTimes(1);
    expect(spawnGuaranteedPowerUp).toHaveBeenCalledWith(harness.powerUpGroup, 12, 34);
    expect(trySpawnRandomPowerUp).not.toHaveBeenCalled();
    expect(harness.hitStop).toHaveBeenCalledWith(HIT_STOP_MS.aceKill);
  });

  test('handlePlayerDeath syncs helper wing after an ordinary gameplay respawn starts', () => {
    playSfx.mockClear();
    const harness = createCombatFeedbackHarness({
      playerDeathOutcome: {
        status: 'respawn-started',
        levelCompleteQueued: false,
        remainingLives: 1,
      },
    });

    harness.handlers.playerDeath({ outcome: 'fatal', source: 'unknown', hullDamage: 1 });

    expect(harness.player.playDeathAnimation).toHaveBeenCalledTimes(1);
    expect(playSfx).toHaveBeenCalledWith('explosionLarge', expect.any(Number));
    expect(harness.createExplosion).toHaveBeenCalledWith(24, 48, 2.2, 0.6);
    expect(harness.handlePlayerDeath).toHaveBeenCalledWith('unknown');
    expect(harness.syncLastLifeHelperWingState).toHaveBeenCalledTimes(1);
    expect(harness.resetGunCharge).toHaveBeenCalledTimes(1);
  });

  test('handlePlayerDeath suppresses helper wing sync when level completion remains queued', () => {
    const harness = createCombatFeedbackHarness({
      playerDeathOutcome: {
        status: 'respawn-started',
        levelCompleteQueued: true,
        remainingLives: 1,
      },
    });

    harness.handlers.playerDeath({ outcome: 'fatal', source: 'unknown', hullDamage: 1 });

    expect(harness.handlePlayerDeath).toHaveBeenCalledWith('unknown');
    expect(harness.syncLastLifeHelperWingState).not.toHaveBeenCalled();
  });

  test('handlePlayerDeath suppresses helper wing sync for game-over and active-terminal outcomes', () => {
    const gameOverHarness = createCombatFeedbackHarness({
      playerDeathOutcome: {
        status: 'game-over-started',
        levelCompleteQueued: false,
        remainingLives: 0,
      },
    });
    const terminalHarness = createCombatFeedbackHarness({
      playerDeathOutcome: {
        status: 'ignored-terminal-active',
        levelCompleteQueued: false,
        remainingLives: 1,
      },
    });

    gameOverHarness.handlers.playerDeath({ outcome: 'fatal', source: 'unknown', hullDamage: 1 });
    playSfx.mockClear();
    terminalHarness.handlers.playerDeath({ outcome: 'fatal', source: 'unknown', hullDamage: 1 });

    expect(gameOverHarness.syncLastLifeHelperWingState).not.toHaveBeenCalled();
    expect(gameOverHarness.resetGunCharge).not.toHaveBeenCalled();
    expect(terminalHarness.syncLastLifeHelperWingState).not.toHaveBeenCalled();
    expect(terminalHarness.handlePlayerDeath).toHaveBeenCalledWith('unknown');
    expect(terminalHarness.player.playDeathAnimation).not.toHaveBeenCalled();
    expect(terminalHarness.createExplosion).not.toHaveBeenCalled();
    expect(playSfx).not.toHaveBeenCalled();
  });

  test('handleBossDeath persists, suspends, then queues level completion', () => {
    playSfx.mockClear();
    const order: string[] = [];
    const harness = createCombatFeedbackHarness({
      boss: { x: 320, y: 96 },
      persistHelperWingState: () => order.push('persist'),
      suspendForTransition: () => order.push('suspend'),
      suspendPicketsForTransition: () => order.push('suspend-pickets'),
      queueLevelComplete: () => order.push('queue'),
    });

    harness.handlers.bossDeath(2000, 320, 96, 0);

    expect(harness.createExplosion).toHaveBeenCalledWith(320, 96, 3);
    expect(playSfx).toHaveBeenCalledWith('explosionBoss', expect.any(Number));
    expect(harness.hideBossBar).toHaveBeenCalledTimes(1);
    expect(harness.setBoss).toHaveBeenCalledWith(null);
    expect(harness.markBossDefeated).toHaveBeenCalledTimes(1);
    expect(order).toEqual(['persist', 'suspend', 'suspend-pickets', 'queue']);
    expect(harness.persistHelperWingState).toHaveBeenCalledTimes(1);
    expect(harness.suspendForTransition).toHaveBeenCalledTimes(1);
    expect(harness.suspendPicketsForTransition).toHaveBeenCalledTimes(1);
    expect(harness.queueLevelComplete).toHaveBeenCalledWith();
    expect(harness.addScore).not.toHaveBeenCalled();
    expect(harness.createFastKillPopup).not.toHaveBeenCalled();
  });

  test('a boss killed under par adds its fast-kill bonus to the score and shows it', () => {
    const harness = createCombatFeedbackHarness({ boss: { x: 320, y: 96 } });

    harness.handlers.bossDeath(2000, 320, 96, 1800);

    expect(harness.addScore).toHaveBeenCalledWith(1800);
    expect(harness.createFastKillPopup).toHaveBeenCalledWith(320, 96, 1800);
  });

  test('handleBossSpawn clears hazards, hides active enemies, starts boss music, and shows the boss bar', () => {
    startMusic.mockClear();
    const boss = { setPlayer: mock() };
    const activeEnemy = {
      active: true,
      body: { enable: true },
      despawn() {
        this.active = false;
        this.body.enable = false;
      },
    };
    const inactiveEnemy = { active: false, body: { enable: false }, despawn: mock() };
    const harness = createCombatFeedbackHarness({ enemies: [activeEnemy, inactiveEnemy], spawnedBoss: boss });

    harness.handlers.bossSpawn();

    expect(harness.markBossSpawned).toHaveBeenCalledTimes(1);
    expect(harness.clearPlayerHazards).toHaveBeenCalledTimes(1);
    expect(activeEnemy.active).toBe(false);
    expect(activeEnemy.body.enable).toBe(false);
    expect(inactiveEnemy.despawn).not.toHaveBeenCalled();
    expect(inactiveEnemy.active).toBe(false);
    expect(inactiveEnemy.body.enable).toBe(false);
    expect(harness.showBossWarning).toHaveBeenCalledWith(getLevelConfig(6).boss!.name);
    expect(startMusic).toHaveBeenCalledWith(getLevelConfig(6).music.boss, 1 / 3);
    expect(boss.setPlayer).toHaveBeenCalledWith(harness.player);
    expect(harness.setBoss).toHaveBeenCalledWith(boss);
    expect(harness.showBossBar).not.toHaveBeenCalled();
  });

  test('Bulwark clears nearby shots when a shield absorbs a hit, and only then', () => {
    const plain = createCombatFeedbackHarness();
    plain.handlers.playerHit({ outcome: 'absorbed', source: 'mine', hullDamage: 0 });
    expect(plain.clearBulletsAround).not.toHaveBeenCalled();

    const bulwark = createCombatFeedbackHarness({ late: 'bulwark' });
    bulwark.handlers.playerHit({ outcome: 'damaged', source: 'beam', hullDamage: 1 });
    expect(bulwark.clearBulletsAround).not.toHaveBeenCalled();
    bulwark.handlers.playerHit({ outcome: 'absorbed', source: 'mine', hullDamage: 0 });
    expect(bulwark.clearBulletsAround).toHaveBeenCalledTimes(1);
  });

  test('Salvager makes an ace drop two pickups', () => {
    spawnGuaranteedPowerUp.mockClear();
    const harness = createCombatFeedbackHarness({ late: 'salvager' });
    harness.handlers.enemyDeath(1000, 12, 34, true);
    expect(spawnGuaranteedPowerUp).toHaveBeenCalledTimes(2);
  });
});
