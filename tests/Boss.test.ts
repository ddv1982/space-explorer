import { describe, expect, mock, test } from 'bun:test';
import { mockPhaserModule } from './helpers/phaserMock';
import type { BossAttackConfig, BossConfig, EnemyType } from '../src/config/LevelsConfig';

mockPhaserModule();

const { BossAttackRuntime } = await import('../src/entities/enemies/boss/BossAttackRuntime');
const { Boss } = await import('../src/entities/enemies/Boss');
const { BossAttackSchedule, FAST_KILL_BONUS_PER_SECOND } = await import('../src/entities/enemies/boss/attackSchedule');

/** An attack that only summons `id`, so the order of attacks shows up as the order of summons. */
const marker = (id: string, cooldownMs = 1000, extra: Partial<BossAttackConfig> = {}): BossAttackConfig => ({
  cooldownMs,
  volley: [{ kind: 'summon', escorts: [id as EnemyType] }],
  ...extra,
});

const patrol = { kind: 'patrol', speed: 0, edgePadding: 0 } as const;

function createConfig(overrides: Partial<BossConfig> = {}): BossConfig {
  return {
    name: 'Test Bulwark',
    maxHp: 100,
    parSeconds: 60,
    escalatesPastPar: true,
    phaseChangePauseMs: 300,
    phases: [
      { startsAtHull: 1, style: 'bulwark', movement: patrol, attacks: [marker('a'), marker('b')] },
      { startsAtHull: 0.66, style: 'bulwark', movement: patrol, attacks: [marker('c')] },
      { startsAtHull: 0.33, style: 'maelstrom', movement: patrol, attacks: [marker('d')] },
    ],
    ...overrides,
  };
}

/** A spawned boss at the top of an 800x600 screen, with Phaser's rendering calls stubbed out. */
function createBoss(config: BossConfig = createConfig()) {
  const emit = mock();
  const fireBullet = mock();
  const summoned: string[] = [];
  const world = { isPaused: false };
  const boss = Object.create(Boss.prototype) as InstanceType<typeof Boss>;
  Object.assign(boss, {
    active: true,
    x: 400,
    scaleX: 1,
    approachY: 80,
    y: 80,
    hp: config.maxHp,
    maxHp: config.maxHp,
    scoreValue: 2000,
    gameplayTime: 0,
    despawnOffscreen: false,
    scene: {
      events: { emit },
      physics: { world },
      scale: { getViewPort: () => ({ x: 0, y: 0, width: 800, height: 600 }) },
      time: { delayedCall: mock() },
    },
    patternUses: new Map(),
    visualRig: { update: mock(), hide: mock() },
    attackRuntime: {
      hasBulletGroup: () => true,
      getPlayer: () => null,
      getPlayerAimAngle: () => 90,
      fireBullet,
      summonEscorts: (types: string[]) => summoned.push(...types),
      launchBeam: mock(),
    },
    setTexture: mock(),
    setTint: mock(),
    setTintMode: mock(),
    clearTint: mock(),
    setVelocityY: mock(),
    flashPhaseChange: mock(),
    flashShieldImpact: mock(),
  });
  const internals = boss as unknown as { config: BossConfig; resetCombatState(): void; schedule: unknown };
  internals.config = config;
  boss.maxHp = config.maxHp;
  internals.schedule = new BossAttackSchedule(config.parSeconds * 1000, config.escalatesPastPar);
  internals.resetCombatState();
  return { boss, emit, summoned, world, fireBullet };
}

/** Advances the boss's own clock frame by frame, as `EnemyBase.preUpdate` does. */
function play(boss: InstanceType<typeof Boss>, fromMs: number, toMs: number, stepMs = 10): void {
  for (let time = fromMs + stepMs; time <= toMs; time += stepMs) boss.updateBehavior(time, stepMs);
}

describe('Boss fight engine', () => {
  test('side hits disable launch and shield cycles, then expose the core only to aimed hits', () => {
    const { boss, summoned } = createBoss();
    boss.takeDamage(12, boss.x + 24);
    expect(boss.batteryLost).toBe(true);
    boss.takeDamage(2, boss.x);
    expect(boss.hp).toBe(86);
    boss.takeDamage(12, boss.x - 24);
    expect(boss.driveLost).toBe(true);
    boss.takeDamage(2);
    boss.takeDamage(2, boss.x);
    expect(boss.hp).toBe(69);
    play(boss, 0, 2200);
    expect(summoned).toEqual([]);
  });

  test('the whole burst and centre of an aimed fan reach the same off-axis target from the scaled hull', () => {
    const attacks: BossAttackConfig[] = [
      { cooldownMs: 1000, volley: [{ kind: 'aimedBurst', shots: 3, intervalMs: 120, speed: 1, originY: 28 }] },
      { cooldownMs: 1000, volley: [{ kind: 'aimedArc', shots: 3, arcDegrees: 40, speed: 1, originY: 24 }] },
    ];
    const { boss, fireBullet } = createBoss(
      createConfig({ phases: [{ startsAtHull: 1, style: 'bulwark', movement: patrol, attacks }] })
    );
    boss.scaleX = 1.8;
    const runtime = new BossAttackRuntime(boss.scene, boss);
    const target = { scene: boss.scene, active: true, x: 720, y: 480 };
    runtime.setPlayer(target as never);
    Object.assign(runtime, { fireBullet, hasBulletGroup: () => true });
    Object.assign(boss, { attackRuntime: runtime });
    play(boss, 0, 2010);
    expect(fireBullet).toHaveBeenCalledTimes(6);
    for (const i of [0, 1, 2, 4]) {
      const [x, y, vx, vy] = fireBullet.mock.calls[i]!;
      expect(x + ((target.y - y) * vx) / vy).toBeCloseTo(target.x);
    }
  });

  test('scaled wing boundaries keep the exposed core distinct from a spent socket', () => {
    const { boss } = createBoss();
    boss.scaleX = 1.8;
    boss.takeDamage(12, boss.x + 17);
    expect(boss.batteryLost).toBe(false);
    boss.takeDamage(12, boss.x + 42);
    boss.takeDamage(12, boss.x - 42);
    expect(boss.batteryLost && boss.driveLost).toBe(true);
    boss.takeDamage(4, boss.x + 42);
    expect(boss.hp).toBe(62);
    boss.takeDamage(4, boss.x + 17);
    expect(boss.hp).toBe(56);
  });

  test('a disabled Hard battery replaces an escort call only when the original volley is due', () => {
    const { boss, summoned, fireBullet } = createBoss();
    Object.assign(boss, { hardSector: 8 });
    boss.takeDamage(12, boss.x + 24);
    play(boss, 0, 990);
    expect(fireBullet).not.toHaveBeenCalled();
    play(boss, 990, 1000);
    expect(summoned).toHaveLength(0);
    expect(fireBullet).toHaveBeenCalledTimes(6);
    // With a straight-down heading, both fans must travel inward from opposite sides.
    expect(fireBullet.mock.calls.filter(([x]) => x < boss.x)).toHaveLength(3);
    for (const [x, , vx, vy] of fireBullet.mock.calls) {
      expect((x - boss.x) * vx).toBeLessThan(0);
      expect(vy).toBeGreaterThan(0);
    }
  });

  test('waits a full wind-up after arriving before its first volley', () => {
    const { boss, summoned } = createBoss();
    play(boss, 0, 5000);
    // A boss staged directly in combat starts with the authored cooldown.
    expect(summoned).toEqual(['a', 'b', 'a', 'b', 'a']);
  });

  test('a late arrival still gets the whole wind-up before the first volley', () => {
    const { boss, summoned } = createBoss();
    const destroy = mock();
    Object.assign(boss, { body: { reset: mock(), enable: true }, setVisible: mock() });
    boss.enter({ draw: mock(), destroy });
    play(boss, 0, 2000);
    expect(summoned).toEqual([]);
    boss.takeDamage(20);
    expect(boss.hp).toBe(100);
    expect(boss.body?.enable).toBe(false);
    play(boss, 2000, 2700);
    expect(destroy).toHaveBeenCalledTimes(1);
    expect(boss.body?.enable).toBe(true);
    play(boss, 2700, 3090);
    expect(summoned).toEqual([]);
    play(boss, 3090, 3100);
    expect(summoned).toEqual(['a']);
  });

  test('announces every phase change in order and restarts the rotation after the firing pause', () => {
    const { boss, emit, summoned } = createBoss();
    play(boss, 0, 1000);
    expect(summoned).toEqual(['a']);

    boss.hp = 60;
    play(boss, 1000, 1010);
    expect(boss.phase).toBe(2);
    expect(emit).toHaveBeenLastCalledWith('boss-phase-change', 2);
    // Next volley: 300 ms pause plus the new phase's 1000 ms cooldown.
    play(boss, 1010, 2300);
    expect(summoned).toEqual(['a']);
    play(boss, 2300, 2320);
    expect(summoned).toEqual(['a', 'c']);

    boss.hp = 20;
    play(boss, 2320, 2330);
    expect(boss.phase).toBe(3);
    expect(emit).toHaveBeenLastCalledWith('boss-phase-change', 3);
    expect(boss.setTexture).toHaveBeenLastCalledWith('boss-maelstrom');
  });

  test('the shield is up while a shielded attack charges and drops the moment it fires', () => {
    const config = createConfig({
      phases: [
        {
          startsAtHull: 1,
          style: 'bulwark',
          movement: patrol,
          attacks: [marker('open'), marker('wall', 1000, { shielded: true })],
        },
      ],
    });
    const { boss, summoned } = createBoss(config);
    play(boss, 0, 1000);
    expect(summoned).toEqual(['open']);

    play(boss, 1000, 1500);
    boss.takeDamage(10);
    expect(boss.hp).toBe(100);

    play(boss, 1500, 2010);
    expect(summoned).toEqual(['open', 'wall']);
    boss.takeDamage(10);
    expect(boss.hp).toBe(90);
  });

  test('flies to an anchored attack and only charges once it is there', () => {
    const config = createConfig({
      phases: [
        {
          startsAtHull: 1,
          style: 'bulwark',
          movement: patrol,
          attacks: [marker('flank', 500, { anchor: { x: 0.1, y: 140 } })],
        },
      ],
    });
    const { boss, summoned } = createBoss(config);
    // 320 px to the left and 60 down: about 1.3 s at 260 px/s, then a full 300 ms wind-up.
    play(boss, 0, 1200);
    expect(summoned).toEqual([]);
    play(boss, 1200, 2000);
    expect(summoned).toEqual(['flank']);
    expect(boss.x).toBe(80);
    expect(boss.y).toBe(140);
  });

  test('pause and hit-stop do not advance the fight clock', () => {
    const { boss, world, summoned } = createBoss();
    const step = (time: number, delta: number): void => boss.preUpdate(time, delta);

    step(16, 16);
    world.isPaused = true;
    step(60_000, 59_984);
    world.isPaused = false;
    step(60_016, 16);

    expect((boss as unknown as { gameplayTime: number }).gameplayTime).toBe(32);
    expect(summoned).toEqual([]);
  });

  test('a lone Gemini alternates both complete rotations after losing its partner', () => {
    const { boss, summoned } = createBoss();
    const partner = createBoss(
      createConfig({
        phases: [{ startsAtHull: 1, style: 'gemini', movement: patrol, attacks: [marker('x'), marker('y')] }],
      })
    ).boss;
    boss.twin = partner;
    play(boss, 0, 1100);
    partner.active = false;
    play(boss, 1100, 5100);
    expect(summoned).toEqual(['a', 'x', 'b', 'y', 'a']);
  });

  test('only the second Gemini kill ends the fight and awards the par bonus', () => {
    const first = createBoss(),
      second = createBoss();
    first.boss.twin = second.boss;
    second.boss.twin = first.boss;
    const transfer = mock();
    first.boss.onTwinLost = transfer;
    for (const { boss } of [first, second])
      Object.assign(boss, {
        despawn: () => {
          boss.active = false;
        },
      });
    second.boss.takeDamage(15);
    expect(first.boss.combinedHp).toBe(185);
    first.boss.takeDamage(120);
    expect(transfer).toHaveBeenCalledWith(second.boss, first.boss);
    expect(first.emit.mock.calls.some(([event]) => event === 'boss-death')).toBe(false);
    expect(second.boss.combinedHp).toBe(85);
    expect(second.boss.combinedMaxHp).toBe(200);
    second.boss.takeDamage(100);
    expect(second.emit.mock.calls.filter(([event]) => event === 'boss-death')).toHaveLength(1);
  });

  test('a kill under par reports a bonus for every whole second left', () => {
    const { boss, emit } = createBoss();
    Object.assign(boss, { despawn: mock(), gameplayTime: 41_500 });
    boss.die();
    expect(emit).toHaveBeenCalledWith('boss-death', 2000, 400, 80, 18 * FAST_KILL_BONUS_PER_SECOND);
  });

  test('a kill past par pays nothing extra', () => {
    const { boss, emit } = createBoss();
    Object.assign(boss, { despawn: mock(), gameplayTime: 75_000 });
    boss.die();
    expect(emit).toHaveBeenCalledWith('boss-death', 2000, 400, 80, 0);
  });
});
