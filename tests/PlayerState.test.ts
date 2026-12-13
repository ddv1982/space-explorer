import { describe, expect, mock, test } from 'bun:test';

mock.module('phaser', () => ({ default: {} }));

const {
  advanceToNextLevel,
  getAvailableCredits,
  noteRunDifficulty,
  getPlayerState,
  getPlayerTurretTier,
  getRunSummary,
  resetRunSummary,
  updatePlayerState,
  setPlayerState,
  setRunSummary,
} = await import('../src/systems/PlayerState');

type RegistryLike = {
  get: (key: string) => unknown;
  set: (key: string, value: unknown) => void;
};

function createRegistry(): RegistryLike {
  const values = new Map<string, unknown>();
  return {
    get: (key: string) => values.get(key),
    set: (key: string, value: unknown) => {
      values.set(key, value);
    },
  };
}

describe('PlayerState schema behavior', () => {
  test('normalizes missing and non-object registry states to deterministic defaults', () => {
    const malformedStates: unknown[] = [undefined, null, 7, 'invalid', [], [{ level: 9 }]];

    for (const malformedState of malformedStates) {
      const registry = createRegistry();
      registry.set('playerState', malformedState);

      const state = getPlayerState(registry);
      expect(state).toEqual({
        level: 1,
        score: 0,
        creditsSpent: 0,
        runSeed: 0,
        easiestDifficulty: null,
        currentHp: 5,
        currentShields: 0,
        remainingLives: 3,
        upgrades: { hp: 0, damage: 0, fireRate: 0, shield: 0, turrets: 0 },
        systems: { support: null, late: null },
        helperWing: { slots: [], grantedSlots: 0 },
      });
      expect(registry.get('playerState')).toBe(malformedState);
    }
  });

  test('runtime-normalizes malformed nested state without throwing', () => {
    const registry = createRegistry();
    registry.set('playerState', {
      level: Number.POSITIVE_INFINITY,
      score: 'lots',
      creditsSpent: 0,
      runSeed: 0,
      easiestDifficulty: null,
      currentHp: Number.NaN,
      currentShields: 99,
      remainingLives: -2,
      upgrades: {
        hp: -1.5,
        damage: Number.POSITIVE_INFINITY,
        fireRate: '3',
        shield: 2.9,
        turrets: 1.9,
      },
      systems: { support: null, late: null },
      helperWing: {
        grantedSlots: Number.POSITIVE_INFINITY,
        slots: [null, { remainingLives: -3, hp: 2.6 }, []],
      },
    });

    expect(getPlayerState(registry)).toEqual({
      level: 1,
      score: 0,
      creditsSpent: 0,
      runSeed: 0,
      easiestDifficulty: null,
      currentHp: 5,
      currentShields: 8,
      remainingLives: 0,
      upgrades: { hp: 0, damage: 0, fireRate: 0, shield: 2, turrets: 1 },
      systems: { support: null, late: null },
      helperWing: {
        grantedSlots: 3,
        slots: [
          { remainingLives: 0, hp: 0 },
          { remainingLives: 0, hp: 2 },
          { remainingLives: 0, hp: 0 },
        ],
      },
    });
  });

  test('malformed upgrades and helperWing containers use nested defaults', () => {
    const registry = createRegistry();
    registry.set('playerState', {
      level: 2,
      upgrades: [],
      helperWing: [],
    });

    const state = getPlayerState(registry);
    expect(state.upgrades).toEqual({ hp: 0, damage: 0, fireRate: 0, shield: 0, turrets: 0 });
    expect(state.helperWing).toEqual({ slots: [], grantedSlots: 0 });
  });

  test('retains legacy defaults when currentShields and helperWing are both missing', () => {
    const registry = createRegistry();
    registry.set('playerState', {
      level: 2,
      score: 150,
      creditsSpent: 0,
      runSeed: 0,
      easiestDifficulty: null,
      currentHp: 4,
      remainingLives: 2,
      upgrades: { hp: 0, damage: 0, fireRate: 0, shield: 2 },
    });

    expect(getPlayerState(registry)).toMatchObject({
      currentShields: 2,
      helperWing: { slots: [], grantedSlots: 0 },
    });
  });

  test('reads leave the registry untouched and a partial update repairs a legacy snapshot', () => {
    const registry = createRegistry();
    registry.set('playerState', {
      level: 3,
      upgrades: { shield: 1.8 },
      systems: { support: null, late: null },
      currentShields: 9,
      helperWing: { slots: [{}] },
    });

    const original = registry.get('playerState');
    const first = getPlayerState(registry);
    const second = getPlayerState(registry);

    expect(second).toEqual(first);
    expect(registry.get('playerState')).toBe(original);
    updatePlayerState(registry, { score: 430, remainingLives: 1 });
    expect(registry.get('playerState')).toEqual({ ...first, score: 430, remainingLives: 1 });
  });

  test('bounds persisted upgrades and runtime resources to configured safe maxima', () => {
    const registry = createRegistry();
    registry.set('playerState', {
      level: 4.5,
      score: Number.MAX_VALUE,
      creditsSpent: 0,
      runSeed: 0,
      easiestDifficulty: null,
      currentHp: Number.MAX_VALUE,
      currentShields: Number.MAX_VALUE,
      remainingLives: Number.MAX_VALUE,
      upgrades: {
        hp: Number.MAX_VALUE,
        damage: Number.MAX_VALUE,
        fireRate: Number.MAX_VALUE,
        shield: Number.MAX_VALUE,
        turrets: Number.MAX_VALUE,
      },
      systems: { support: null, late: null },
      helperWing: {
        grantedSlots: 1,
        slots: [{ remainingLives: Number.MAX_VALUE, hp: Number.MAX_VALUE }],
      },
    });

    expect(getPlayerState(registry)).toEqual({
      level: 4,
      score: Number.MAX_SAFE_INTEGER,
      creditsSpent: 0,
      runSeed: 0,
      easiestDifficulty: null,
      currentHp: 10,
      currentShields: 8,
      remainingLives: 3,
      upgrades: { hp: 5, damage: 4, fireRate: 4, shield: 3, turrets: 2 },
      systems: { support: null, late: null },
      helperWing: {
        grantedSlots: 1,
        slots: [{ remainingLives: 3, hp: 10 }],
      },
    });
  });

  test('preserves fractional hull damage while flooring integer resources', () => {
    const registry = createRegistry();
    registry.set('playerState', {
      level: 2,
      score: 12.9,
      creditsSpent: 0,
      runSeed: 0,
      easiestDifficulty: null,
      currentHp: 4.25,
      currentShields: 2.9,
      remainingLives: 2.9,
      upgrades: { hp: 1.9, damage: 2.9, fireRate: 3.9, shield: 2.9, turrets: 1.9 },
      systems: { support: null, late: null },
      helperWing: { grantedSlots: 1, slots: [{ remainingLives: 2.9, hp: 6.9 }] },
    });

    expect(getPlayerState(registry)).toMatchObject({
      score: 12,
      creditsSpent: 0,
      runSeed: 0,
      easiestDifficulty: null,
      currentHp: 4.25,
      currentShields: 2,
      remainingLives: 2,
      upgrades: { hp: 1, damage: 2, fireRate: 3, shield: 2, turrets: 1 },
      systems: { support: null, late: null },
      helperWing: { grantedSlots: 1, slots: [{ remainingLives: 2, hp: 6 }] },
    });
  });

  test('updating HP preserves bounded fractional difficulty damage', () => {
    const registry = createRegistry();

    updatePlayerState(registry, { currentHp: 3.75 });
    expect(getPlayerState(registry).currentHp).toBe(3.75);

    updatePlayerState(registry, { currentHp: -0.25 });
    expect(getPlayerState(registry).currentHp).toBe(0);

    updatePlayerState(registry, { currentHp: Number.MAX_VALUE });
    expect(getPlayerState(registry).currentHp).toBe(5);
  });

  test('keeps temporary shield charges above the purchased shield tier', () => {
    const registry = createRegistry();
    setPlayerState(registry, {
      level: 1,
      score: 0,
      creditsSpent: 0,
      runSeed: 0,
      easiestDifficulty: null,
      currentHp: 5,
      currentShields: 3,
      remainingLives: 3,
      upgrades: { hp: 0, damage: 0, fireRate: 0, shield: 1, turrets: 0 },
      systems: { support: null, late: null },
      helperWing: { grantedSlots: 0, slots: [] },
    });

    expect(getPlayerState(registry).currentShields).toBe(3);
  });

  test('floors fractional levels to an authored integer', () => {
    const registry = createRegistry();
    registry.set('playerState', { level: 1.7, upgrades: {} });
    expect(getPlayerState(registry).level).toBe(1);
  });

  test('clamps currentShields to the live charge ceiling when setting state', () => {
    const registry = createRegistry();

    setPlayerState(registry, {
      level: 1,
      score: 0,
      creditsSpent: 0,
      runSeed: 0,
      easiestDifficulty: null,
      currentHp: 5,
      currentShields: 99,
      remainingLives: 3,
      upgrades: {
        hp: 0,
        damage: 0,
        fireRate: 0,
        shield: 2,
        turrets: 0,
      },
      systems: { support: null, late: null },
      helperWing: {
        grantedSlots: 0,
        slots: [],
      },
    });

    expect(getPlayerState(registry).currentShields).toBe(8);
  });

  test('advanceToNextLevel keeps encounters while resetting hull and shields', () => {
    const registry = createRegistry();

    setPlayerState(registry, {
      level: 2,
      rescues: 3,
      duels: 2,
      score: 250,
      creditsSpent: 0,
      runSeed: 0,
      easiestDifficulty: null,
      currentHp: 1,
      currentShields: 0,
      remainingLives: 2,
      upgrades: {
        hp: 2,
        damage: 1,
        fireRate: 0,
        shield: 3,
        turrets: 1,
      },
      systems: { support: null, late: null },
      helperWing: {
        grantedSlots: 0,
        slots: [],
      },
    });

    advanceToNextLevel(registry);

    const state = getPlayerState(registry);
    expect(state.level).toBe(3);
    expect(state.rescues).toBe(3);
    expect(state.duels).toBe(2);
    expect(state.currentHp).toBe(7);
    expect(state.currentShields).toBe(3);
  });

  test('getPlayerTurretTier floors and clamps the turret upgrade level', () => {
    const registry = createRegistry();

    expect(getPlayerTurretTier(getPlayerState(registry))).toBe(0);

    setPlayerState(registry, {
      level: 5,
      score: 0,
      creditsSpent: 0,
      runSeed: 0,
      easiestDifficulty: null,
      currentHp: 5,
      currentShields: 0,
      remainingLives: 3,
      upgrades: { hp: 0, damage: 0, fireRate: 0, shield: 0, turrets: 1 },
      systems: { support: null, late: null },
      helperWing: { slots: [], grantedSlots: 0 },
    });
    expect(getPlayerTurretTier(getPlayerState(registry))).toBe(1);

    setPlayerState(registry, {
      level: 5,
      score: 0,
      creditsSpent: 0,
      runSeed: 0,
      easiestDifficulty: null,
      currentHp: 5,
      currentShields: 0,
      remainingLives: 3,
      upgrades: { hp: 0, damage: 0, fireRate: 0, shield: 0, turrets: 99 },
      systems: { support: null, late: null },
      helperWing: { slots: [], grantedSlots: 0 },
    });
    expect(getPlayerTurretTier(getPlayerState(registry))).toBe(2);
  });

  test('normalizes old and malformed causes, preserves partial updates, and clears attribution on reset', () => {
    const registry = createRegistry();
    expect(getRunSummary(registry).deathCause).toBeNull();
    setRunSummary(registry, { deathCause: 'enemy-bullet' });
    expect(setRunSummary(registry, { finalScore: 12 }).deathCause).toBe('enemy-bullet');
    registry.set('deathCause', '<invalid>');
    expect(getRunSummary(registry).deathCause).toBeNull();
    setRunSummary(registry, { deathCause: 'unknown' });
    expect(getRunSummary(registry).deathCause).toBe('unknown');
    resetRunSummary(registry);
    expect(getRunSummary(registry).deathCause).toBeNull();
  });

  test('resetRunSummary restores default summary values', () => {
    const registry = createRegistry();

    setRunSummary(registry, { finalScore: 999, levelReached: 7, deathCause: null });
    expect(getRunSummary(registry)).toEqual({ finalScore: 999, levelReached: 7, deathCause: null });

    resetRunSummary(registry);
    expect(getRunSummary(registry)).toEqual({ finalScore: 0, levelReached: 1, deathCause: null });
  });

  test('run summary never returns non-finite or wrong-type registry values', () => {
    const registry = createRegistry();
    registry.set('finalScore', Number.NaN);
    registry.set('levelReached', Number.POSITIVE_INFINITY);
    expect(getRunSummary(registry)).toEqual({ finalScore: 0, levelReached: 1, deathCause: null });

    registry.set('finalScore', '999');
    registry.set('levelReached', null);
    expect(getRunSummary(registry)).toEqual({ finalScore: 0, levelReached: 1, deathCause: null });
  });

  test('setRunSummary rejects non-finite numeric inputs', () => {
    const registry = createRegistry();
    setRunSummary(registry, { finalScore: 20, levelReached: 3, deathCause: null });

    expect(
      setRunSummary(registry, {
        finalScore: Number.NaN,
        levelReached: Number.NEGATIVE_INFINITY,
      })
    ).toEqual({ finalScore: 20, levelReached: 3, deathCause: null });
    expect(getRunSummary(registry)).toEqual({ finalScore: 20, levelReached: 3, deathCause: null });
  });

  test('run summary score is a bounded nonnegative integer', () => {
    const registry = createRegistry();
    setRunSummary(registry, { finalScore: Number.MAX_VALUE, levelReached: 3, deathCause: null });
    expect(getRunSummary(registry).finalScore).toBe(Number.MAX_SAFE_INTEGER);

    setRunSummary(registry, { finalScore: -10.8 });
    expect(getRunSummary(registry).finalScore).toBe(0);
  });

  test('spending credits never lowers the score, and old saves start with credits equal to their score', () => {
    const registry = createRegistry();
    setPlayerState(registry, { ...getPlayerState(registry), score: 5000, creditsSpent: 1800 });
    const state = getPlayerState(registry);
    expect(state.score).toBe(5000);
    expect(getAvailableCredits(state)).toBe(3200);

    // A save from before credits existed has no creditsSpent field.
    const legacy = { ...getPlayerState(registry), score: 7000 } as Record<string, unknown>;
    delete legacy.creditsSpent;
    setPlayerState(registry, legacy as never);
    expect(getAvailableCredits(getPlayerState(registry))).toBe(7000);

    // Corrupt data cannot spend more than was earned.
    setPlayerState(registry, { ...getPlayerState(registry), score: 100, creditsSpent: 999 });
    expect(getAvailableCredits(getPlayerState(registry))).toBe(0);
  });

  test('a run stays in the records of the easiest difficulty it was played on', () => {
    const registry = createRegistry();
    expect(getPlayerState(registry).easiestDifficulty).toBeNull();
    noteRunDifficulty(registry, 'normal');
    noteRunDifficulty(registry, 'high');
    expect(getPlayerState(registry).easiestDifficulty).toBe('normal');
    noteRunDifficulty(registry, 'low');
    noteRunDifficulty(registry, 'high');
    expect(getPlayerState(registry).easiestDifficulty).toBe('low');
  });
});
