import { describe, expect, mock, test } from 'bun:test';

const musicIntensities: number[] = [];
const startMusic = mock();

mock.module('phaser', () => ({
  default: {
    Math: {
      Vector2: class {
        x = 0;
        y = 0;
      },
    },
  },
}));

mock.module('../src/systems/AudioManager', () => ({
  audioManager: {
    playSfx: () => {},
    startMusic,
    setMusicIntensity: (intensity: number) => {
      musicIntensities.push(intensity);
    },
  },
}));

const { getLevelConfig } = await import('../src/config/LevelsConfig');
const { createGameplayFrame } = await import('../src/scenes/gameScene/gameplayFrameBehavior');

type GameplayDelegate = Parameters<typeof createGameplayFrame>[0];

function createHarness(level = 1): {
  input: GameplayDelegate['inputManager'];
  behavior: ReturnType<typeof createGameplayFrame>;
  atmosphereCalls: Array<{ sectionId: string | null; progress: number }>;
  setProgress(progress: number): void;
  setBossSpawned(spawned: boolean): void;
  lightingDeltas: number[];
  parallaxDeltas: number[];
  setPaused(paused: boolean): void;
  setLocked(locked: boolean): void;
  waveCalls: string[];
} {
  const levelConfig = getLevelConfig(level);
  const atmosphereCalls: Array<{ sectionId: string | null; progress: number }> = [];
  let progress = 0;
  let bossSpawned = false;
  let paused = false;
  let locked = false;
  const lightingDeltas: number[] = [];
  const parallaxDeltas: number[] = [];
  const waveCalls: string[] = [];

  const vector = { x: 0, y: 0 } as GameplayDelegate['shotDirection'];
  const delegate: GameplayDelegate = {
    updateRoute: () => undefined,
    inputManager: {
      consumePauseToggleRequest: () => false,
      consumePrecisionToggleRequest: () => false,
      consumeGunSwapRequest: () => false,
      isFiring: () => false,
    },
    pauseStateController: {
      togglePauseRequest: () => {
        paused = !paused;
      },
      isGameplayPaused: () => paused,
    },
    flow: {
      isGameplayLocked: () => locked,
      sampleRespawnTransitionFrame: () => {},
      isTerminalTransitionActive: () => false,
    },
    parallax: {
      update: (delta) => parallaxDeltas.push(delta),
      setSectionAtmosphere: (section, sectionProgress) => {
        atmosphereCalls.push({ sectionId: section?.id ?? null, progress: sectionProgress });
      },
    },
    player: {
      isAlive: true,
      fireRate: 100,
      getFireDirection: (out) => out,
      getMuzzlePosition: (_distance, out) => out,
      update: () => {},
    },
    lastLifeHelperWing: { update: () => {} },
    picketTurrets: { update: () => {} },
    grazeSurge: { update: () => {} },
    shipSystems: {
      getSystems: () => ({ support: null, late: null }),
      getGun: () => null,
      getGunCharge: () => 0,
      trySwapGun: () => 'unavailable',
      updateGunCharge: () => false,
      isSwapHintPending: () => false,
      update: () => {},
    },
    gunSwapFeedback: { swapped: () => {}, denied: () => {} },
    mobileControls: null,
    waveManager: {
      update: () => waveCalls.push('waves'),
      updateBossAdds: () => waveCalls.push('boss-adds'),
      getDuelHull: () => null,
    },
    levelManager: {
      get progress() {
        return progress;
      },
      hasBossSpawned: () => bossSpawned,
      isComplete: () => false,
      update: () => {},
      getLevelConfig: () => levelConfig,
      shouldSpawnBoss: () => false,
    },
    scoreManager: {
      getChainState: () => ({ chain: 0, multiplier: 1 }),
    },
    events: { emit: () => {} },
    hud: {
      showBossBar: () => undefined,
      hideBossBar: () => undefined,
      updateBossHp: () => {},
      setSwapHint: () => {},
    },
    findBulletTarget: () => null,
    bulletPool: { fire: () => {} },
    effectsManager: { createMuzzleFlash: () => {}, updateLighting: (delta) => lightingDeltas.push(delta) },
    getBoss: () => null,
    updateHud: () => {},
    shotDirection: vector,
    shotOrigin: { ...vector } as GameplayDelegate['shotOrigin'],
    muzzleFlashOrigin: { ...vector } as GameplayDelegate['muzzleFlashOrigin'],
  };

  return {
    behavior: createGameplayFrame(delegate),
    input: delegate.inputManager,
    atmosphereCalls,
    setProgress: (nextProgress) => {
      progress = nextProgress;
    },
    setBossSpawned: (nextBossSpawned) => {
      bossSpawned = nextBossSpawned;
    },
    lightingDeltas,
    parallaxDeltas,
    setPaused: (nextPaused) => {
      paused = nextPaused;
    },
    setLocked: (nextLocked) => {
      locked = nextLocked;
    },
    waveCalls,
  };
}

describe('encounter gating', () => {
  test('waves run until the boss spawns, then only levels with boss add-waves keep trickling adds', () => {
    const plain = createHarness(3);
    plain.behavior.updateGameplayFrame(0, 16);
    plain.setBossSpawned(true);
    plain.behavior.updateGameplayFrame(16, 16);
    expect(plain.waveCalls).toEqual(['waves']);

    const withAdds = createHarness(5);
    withAdds.setBossSpawned(true);
    withAdds.behavior.updateGameplayFrame(0, 16);
    expect(withAdds.waveCalls).toEqual(['boss-adds']);
  });

  test('drops Shift on the resume frame and at respawn, but buffers it through hit-stop', () => {
    const { behavior, input, setPaused, setLocked } = createHarness();
    let shift = false;
    input.consumePrecisionToggleRequest = () => {
      const pressed = shift;
      shift = false;
      return pressed;
    };

    setPaused(true);
    behavior.updatePausedFrame(16);
    // Shift and Escape both arrived after the last paused update.
    shift = true;
    input.consumePauseToggleRequest = () => true;
    behavior.handlePauseInput();
    expect(behavior.isPausedOrLockedFrame()).toBe(false);
    expect(shift).toBe(false);

    input.consumePauseToggleRequest = () => false;
    setLocked(true);
    behavior.updatePausedFrame(16);
    shift = true;
    setLocked(false); // Phaser runs the respawn callback before the next scene update.
    behavior.handlePauseInput();
    expect(shift).toBe(false);

    shift = true;
    behavior.updatePausedFrame(16, true);
    behavior.handlePauseInput();
    expect(shift).toBe(true);
  });

  test('paused frames never advance encounters', () => {
    const harness = createHarness();
    harness.setPaused(true);
    harness.behavior.updatePausedFrame(16);
    expect(harness.waveCalls).toEqual([]);
  });
});

describe('gameplay frame presentation deduplication', () => {
  test('skips exact duplicate presentation work but preserves continuous progress updates', () => {
    musicIntensities.length = 0;
    const harness = createHarness();

    harness.behavior.updateGameplayFrame(0, 16);
    harness.behavior.updateGameplayFrame(16, 16);

    expect(harness.atmosphereCalls).toHaveLength(1);
    expect(musicIntensities).toHaveLength(1);

    harness.setProgress(0.01);
    harness.behavior.updateGameplayFrame(32, 16);

    expect(harness.atmosphereCalls).toHaveLength(2);
    expect(harness.atmosphereCalls[1].progress).toBeGreaterThan(0);
    // The intro's authored tension arc is constant, so its effective music
    // intensity remains unchanged even while its atmosphere progresses.
    expect(musicIntensities).toHaveLength(1);
  });

  test('updates atmosphere across section boundaries and music across boss transitions', () => {
    musicIntensities.length = 0;
    const harness = createHarness();

    harness.behavior.updateGameplayFrame(0, 16);
    const firstSectionId = harness.atmosphereCalls[0].sectionId;

    harness.setProgress(0.3);
    harness.behavior.updateGameplayFrame(16, 16);

    expect(harness.atmosphereCalls.at(-1)?.sectionId).not.toBe(firstSectionId);

    const intensityAtSectionEntry = musicIntensities.at(-1);
    harness.setProgress(0.34);
    harness.behavior.updateGameplayFrame(24, 16);
    expect(musicIntensities.at(-1)).not.toBe(intensityAtSectionEntry);

    harness.setBossSpawned(true);
    harness.behavior.updateGameplayFrame(32, 16);
    harness.behavior.updateGameplayFrame(48, 16);

    expect(musicIntensities.at(-1)).toBe(1.1);
    expect(musicIntensities.filter((intensity) => intensity === 1.1)).toHaveLength(1);

    harness.setBossSpawned(false);
    harness.behavior.updateGameplayFrame(64, 16);

    expect(musicIntensities.at(-1)).not.toBe(1.1);
  });

  test('returns to the ambient theme on quiet approach and leaves the boss cue alone', () => {
    startMusic.mockClear();
    const sector = createHarness(1);
    sector.behavior.updateGameplayFrame(0, 16);
    sector.setProgress(0.3);
    sector.behavior.updateGameplayFrame(16, 16);
    sector.setProgress(0.86);
    sector.behavior.updateGameplayFrame(32, 16);
    expect(startMusic.mock.calls).toEqual([['ambient'], [getLevelConfig(1).music.stage], ['ambient']]);

    const boss = createHarness(3);
    boss.setBossSpawned(true);
    boss.behavior.updateGameplayFrame(48, 16);
    expect(startMusic).toHaveBeenCalledTimes(3);
  });

  test('bounds gradual action-scene music requests while preserving continuous atmosphere', () => {
    musicIntensities.length = 0;
    const harness = createHarness(9);

    for (let frame = 0; frame < 240; frame += 1) {
      harness.setProgress(0.14 + frame * 0.00025);
      harness.behavior.updateGameplayFrame(frame * 16, 16);
    }

    expect(harness.atmosphereCalls).toHaveLength(240);
    expect(musicIntensities.length).toBeGreaterThan(1);
    expect(musicIntensities.length).toBeLessThan(12);
  });
});

describe('lighting and parallax on locked frames', () => {
  test('respawn and transition locks keep light pulses and parallax running, while a true pause freezes both', () => {
    const harness = createHarness();
    // Hit-stop (not paused, not gameplay-locked): lighting fades while the sky holds still.
    harness.behavior.updatePausedFrame(16);
    expect(harness.lightingDeltas).toEqual([16]);
    expect(harness.parallaxDeltas).toEqual([]);

    // Death / respawn lock without hit-stop: both lighting and parallax keep gliding smoothly.
    harness.setLocked(true);
    harness.behavior.updatePausedFrame(16, false);
    expect(harness.lightingDeltas).toEqual([16, 16]);
    expect(harness.parallaxDeltas).toEqual([16]);

    // Boss defeat (gameplay-locked + active hit-stop): lighting fades while the sky stays frozen.
    harness.behavior.updatePausedFrame(16, true);
    expect(harness.lightingDeltas).toEqual([16, 16, 16]);
    expect(harness.parallaxDeltas).toEqual([16]);

    // True menu pause: both freeze.
    harness.setPaused(true);
    harness.behavior.updatePausedFrame(16, false);
    expect(harness.lightingDeltas).toEqual([16, 16, 16]);
    expect(harness.parallaxDeltas).toEqual([16]);
  });
});
