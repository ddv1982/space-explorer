import { describe, expect, mock, test } from 'bun:test';
import { mockPhaserModule } from './helpers/phaserMock';
import { GameplayClock, runGameSceneUpdateFrame } from '../src/scenes/gameScene/updateFrame';

mockPhaserModule();

mock.module('../src/systems/AudioManager', () => ({
  audioManager: {
    playSfx: () => {},
    startMusic: () => {},
    setMusicIntensity: () => {},
  },
}));

const { PLAYER_CONFIG } = await import('../src/config/playerConfig');
const { isMaxChainMultiplier, OVERDRIVE_COOLDOWN_SCALE, resolvePlayerFireCooldownMs } =
  await import('../src/systems/chainOverdrive');
const { CHAIN_MAX_MULTIPLIER, ScoreManager } = await import('../src/systems/ScoreManager');
const { getLevelConfig } = await import('../src/config/LevelsConfig');
const { createGameplayFrame } = await import('../src/scenes/gameScene/gameplayFrameBehavior');

describe('resolvePlayerFireCooldownMs', () => {
  test('leaves the cooldown untouched below the max chain multiplier', () => {
    expect(resolvePlayerFireCooldownMs(150, 1)).toBe(150);
    expect(resolvePlayerFireCooldownMs(150, CHAIN_MAX_MULTIPLIER - 1)).toBe(150);
  });

  test('tightens the cooldown by about fifteen percent exactly at the x5 cap', () => {
    expect(OVERDRIVE_COOLDOWN_SCALE).toBe(0.85);
    expect(CHAIN_MAX_MULTIPLIER).toBe(5);
    expect(resolvePlayerFireCooldownMs(150, CHAIN_MAX_MULTIPLIER)).toBe(127.5);
    expect(resolvePlayerFireCooldownMs(100, CHAIN_MAX_MULTIPLIER)).toBe(85);
  });

  test('retains the existing absolute minimum safeguard at the floor', () => {
    expect(PLAYER_CONFIG.absoluteMinFireRate).toBe(40);
    expect(resolvePlayerFireCooldownMs(45, CHAIN_MAX_MULTIPLIER)).toBe(40);
    expect(resolvePlayerFireCooldownMs(40, CHAIN_MAX_MULTIPLIER)).toBe(40);
  });

  test('isMaxChainMultiplier matches the cap boundary', () => {
    expect(isMaxChainMultiplier(4)).toBe(false);
    expect(isMaxChainMultiplier(5)).toBe(true);
  });
});

describe('ScoreManager overdrive chain state', () => {
  test('reports the max multiplier that drives overdrive once the chain tops out', () => {
    const scoreManager = new ScoreManager();

    for (let i = 0; i < 32; i++) {
      scoreManager.registerKill(100, 1000 + i * 50);
    }

    const state = scoreManager.getChainState(1000 + 31 * 50);
    expect(state.multiplier).toBe(CHAIN_MAX_MULTIPLIER);
    expect(isMaxChainMultiplier(state.multiplier)).toBe(true);

    // The benefit must drop with the chain: after the window lapses the
    // multiplier falls back to one and the cooldown returns to normal.
    const decayed = scoreManager.getChainState(1000 + 31 * 50 + 2600);
    expect(decayed.multiplier).toBe(1);
    expect(isMaxChainMultiplier(decayed.multiplier)).toBe(false);
  });
});

type GameplayDelegate = Parameters<typeof createGameplayFrame>[0];

function createFiringHarness(chainMultiplier: number) {
  const levelConfig = getLevelConfig(1);
  const firedAt: number[] = [];
  let currentTime = 0;
  let paused = false;

  const vector = { x: 0, y: 0 } as GameplayDelegate['shotDirection'];
  const delegate: GameplayDelegate = {
    updateTactics: () => false,
    updateRoute: () => undefined,
    inputManager: {
      consumePauseToggleRequest: () => false,
      consumeGunSwapRequest: () => false,
      isFiring: () => true,
    },
    pauseStateController: null,
    flow: {
      isGameplayLocked: () => paused,
      isTerminalTransitionActive: () => false,
    },
    parallax: {
      update: () => {},
      setSectionAtmosphere: () => {},
    },
    player: {
      isAlive: true,
      x: 0,
      y: 0,
      fireRate: 100,
      getFireDirection: (out) => out,
      getMuzzlePosition: (_distance, out) => out,
      update: () => {},
    },
    lastLifeHelperWing: { update: () => {} },
    picketTurrets: { update: () => {} },
    grazeSurge: { update: () => {} },
    shipSystems: {
      wingman: null,
      getSystems: () => ({ support: null, late: null }),
      getGun: () => null,
      getHomeGun: () => 'lance',
      getGunCharge: () => 0,
      trySwapGun: () => 'unavailable',
      updateGunCharge: () => false,
      isSwapHintPending: () => false,
      update: () => {},
    },
    gunSwapFeedback: { swapped: () => {}, denied: () => {} },
    mobileControls: null,
    waveManager: {
      update: () => {},
      updateBossAdds: () => {},
      getDuelHull: () => null,
    },
    levelManager: {
      progress: 0,
      hasBossSpawned: () => false,
      isComplete: () => false,
      update: () => {},
      getLevelConfig: () => levelConfig,
      shouldSpawnBoss: () => false,
    },
    scoreManager: {
      getChainState: () => ({ chain: 40, multiplier: chainMultiplier }),
    },
    events: { emit: () => {} },
    hud: {
      showBossBar: () => undefined,
      hideBossBar: () => undefined,
      updateBossHp: () => {},
      setSwapHint: () => {},
    },
    findBulletTarget: () => null,
    bulletPool: {
      fire: () => {
        firedAt.push(currentTime);
      },
    },
    effectsManager: {
      createMuzzleFlash: () => {},
      createChargedMuzzle: () => {},
      createHeatVent: () => {},
      updateLighting: () => {},
    },
    getBoss: () => null,
    updateHud: () => {},
    shotDirection: vector,
    shotOrigin: { ...vector } as GameplayDelegate['shotOrigin'],
    muzzleFlashOrigin: { ...vector } as GameplayDelegate['muzzleFlashOrigin'],
  };

  const behavior = createGameplayFrame(delegate);
  return {
    behavior,
    firedAt,
    setPaused: (value: boolean) => {
      paused = value;
    },
    runFrame: (delta: number, clock: GameplayClock) => {
      currentTime = clock.now + delta;
      runGameSceneUpdateFrame(behavior, delta, clock);
    },
    update: (time: number) => {
      currentTime = time;
      behavior.updateGameplayFrame(time, 16);
    },
  };
}

describe('max-chain Overdrive firing cadence', () => {
  test('fires on the tightened cooldown while the chain sits at x5', () => {
    const harness = createFiringHarness(CHAIN_MAX_MULTIPLIER);

    harness.update(101);
    expect(harness.firedAt).toEqual([101]);

    harness.update(187);
    expect(harness.firedAt).toEqual([101, 187]);

    harness.update(272);
    expect(harness.firedAt).toEqual([101, 187]);

    harness.update(273);
    expect(harness.firedAt).toEqual([101, 187, 273]);
  });

  test('pause leaves the real firing cooldown intact and a new frame owner starts fresh', () => {
    const harness = createFiringHarness(1);
    const clock = new GameplayClock();
    harness.runFrame(101, clock);
    expect(harness.firedAt).toEqual([101]);
    harness.setPaused(true);
    harness.runFrame(20_000, clock);
    expect(harness.behavior.getLastFireTime()).toBe(101);
    harness.setPaused(false);
    harness.runFrame(100, clock);
    expect(harness.firedAt).toEqual([101]);
    harness.runFrame(1, clock);
    expect(harness.firedAt).toEqual([101, 202]);
    const restarted = createFiringHarness(1);
    expect(restarted.behavior.getLastFireTime()).toBe(0);
    restarted.update(101);
    expect(restarted.firedAt).toEqual([101]);
  });

  test('keeps the standard cooldown one tier below the cap', () => {
    const harness = createFiringHarness(CHAIN_MAX_MULTIPLIER - 1);

    harness.update(101);
    expect(harness.firedAt).toEqual([101]);

    harness.update(187);
    expect(harness.firedAt).toEqual([101]);

    harness.update(201);
    expect(harness.firedAt).toEqual([101]);

    harness.update(202);
    expect(harness.firedAt).toEqual([101, 202]);
  });
});
