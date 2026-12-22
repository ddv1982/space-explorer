import { describe, expect, mock, test } from 'bun:test';
import type { BossSupportContext } from '../src/systems/battle/contracts';
import type { Bullet } from '../src/entities/Bullet';
import type { EnemyBullet } from '../src/entities/EnemyBullet';
import { getLevelConfig } from '../src/config/LevelsConfig';
import { CAPITAL_HULL } from '../src/config/shipyardSprites';
import { flags } from '../src/config/discoveries';
import { combatTactics } from '../src/config/gameplayDifficulty';
import { mockPhaserModule } from './helpers/phaserMock';
import type { BossAttackConfig, BossConfig, EnemyType } from '../src/config/LevelsConfig';

mockPhaserModule();

const { arcadeScene } = await import('./helpers/arcadeScene');
const { default: Phaser } = await import('phaser');
const rig = class {
  update = mock();
  hide = mock();
};
mock.module('../src/entities/enemies/boss/BossVisualRig', () => ({ BossVisualRig: rig }));
mock.module('../src/entities/enemies/boss/CapitalRig', () => ({ CapitalRig: rig }));
const hull = await import('../src/entities/enemies/boss/hull');
let mask: Uint8Array | null = null;
mock.module('../src/entities/enemies/boss/hull', () => ({ ...hull, capitalScale: () => 1, hullMask: () => mask }));
const label = mock();
mock.module('../src/systems/effects/ephemeralOverlayTweens', () => ({ createShipLabel: label }));
const { BossSupportController } = await import('../src/systems/battle/bossSupport');
const { Player } = await import('../src/entities/Player');
const { EnemyBullet: Shot } = await import('../src/entities/EnemyBullet');
const { Boss } = await import('../src/entities/enemies/Boss');
const { FAST_KILL_BONUS_PER_SECOND } = await import('../src/entities/enemies/boss/attackSchedule');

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
function createBoss(config: BossConfig = createConfig(), tactics = combatTactics(0, 'normal')) {
  const { scene, emit, world } = arcadeScene();
  const fireBullet = mock(),
    pullToward = mock();
  const summoned: string[] = [];
  const boss = new Boss(scene, 400, 80);
  const bullets = new Phaser.Physics.Arcade.Group(scene.physics.world, scene);
  Object.assign(bullets, { getFirstDead: () => ({ fire: fireBullet, pullToward }) });
  boss.setEnemyBulletGroup(bullets);
  boss.setSummonHandler((type) => summoned.push(type));
  boss.spawn(400, 80, config, tactics);
  return { boss, emit, summoned, world, fireBullet, pullToward };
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

  test('a capital ship takes damage on the part that is drawn under the shot', () => {
    // The core has shoulders 18 units out for its upper half. The wings start beyond them.
    const { PART } = hull;
    const { width, height } = CAPITAL_HULL;
    mask = Uint8Array.from({ length: width * height }, (_, i) => {
      const x = (i % width) + 0.5 - width / 2;
      const reach = i < (width * height) / 2 ? 18 : 6;
      return 1 << (Math.abs(x) < reach ? PART.core : x < 0 ? PART.drive : PART.battery);
    });
    const config = createConfig();
    for (const phase of config.phases) phase.style = 'barrage';
    const { boss } = createBoss(config);
    mask = null;
    const strike = (x: number, y: number, amount: number) => {
      const before = boss.hp;
      expect(boss.solidAt(boss.x + x, boss.y + y)).toBe(true);
      boss.takeDamage(amount, boss.x + x, 'combat', boss.y + y);
      return before - boss.hp;
    };
    expect(strike(15, -10, 2)).toBe(2);
    expect(boss.batteryDamage).toBe(0);
    strike(15, 10, 12);
    strike(-15, 10, 12);
    expect([boss.driveLost, boss.batteryLost]).toEqual([true, true]);
    expect(strike(15, -10, 2)).toBe(3);
    expect(boss.solidAt(boss.x + 15, boss.y + 10)).toBe(false);
  });

  test('a new hull brings its own outline', () => {
    const cells = CAPITAL_HULL.width * CAPITAL_HULL.height;
    const config = createConfig();
    config.phases[2].style = 'maelstrom';
    for (const phase of config.phases.slice(0, 2)) phase.style = 'barrage';
    mask = new Uint8Array(cells);
    const { boss } = createBoss(config);
    expect(boss.solidAt(boss.x, boss.y)).toBe(false);
    mask = new Uint8Array(cells).fill(1);
    boss.hp = boss.maxHp * 0.3;
    play(boss, 0, 20);
    mask = null;
    expect(boss.solidAt(boss.x, boss.y)).toBe(true);
  });

  test('a broken drive removes its flank and exposes the centre briefly after the surviving volley', () => {
    const { boss, fireBullet } = createBoss(
      createConfig({
        phases: [
          {
            startsAtHull: 1,
            style: 'bulwark',
            movement: patrol,
            attacks: [
              {
                cooldownMs: 1000,
                volley: [{ kind: 'arc', originsX: [-24, 0, 24], originY: 24, shots: 3, arcDegrees: 24, speed: 1 }],
              },
            ],
          },
        ],
      })
    );
    boss.takeDamage(12, boss.x - 24);
    boss.preUpdate(1000, 1000);
    expect(fireBullet).toHaveBeenCalledTimes(6);
    expect(fireBullet.mock.calls.every(([x]) => x >= boss.x)).toBe(true);
    expect(boss.venting).toBe(true);
    boss.takeDamage(4, boss.x);
    expect(boss.hp).toBeCloseTo(82.6);
    boss.preUpdate(1650, 650);
    expect(boss.venting).toBe(false);
    boss.takeDamage(4, boss.x);
    expect(boss.hp).toBeCloseTo(78.6);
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
    const target = new Player(boss.scene, 720, 480);
    target.setPosition(720, 480);
    boss.setPlayer(target);
    play(boss, 0, 2010);
    expect(fireBullet).toHaveBeenCalledTimes(6);
    for (const i of [0, 1, 2, 4]) {
      const [x, y, , vx, vy] = fireBullet.mock.calls[i]!;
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
    const { boss, summoned, fireBullet } = createBoss(createConfig(), combatTactics(8, 'high'));
    boss.takeDamage(12, boss.x + 24);
    play(boss, 0, 990);
    expect(fireBullet).not.toHaveBeenCalled();
    play(boss, 990, 1000);
    expect(summoned).toHaveLength(0);
    expect(fireBullet).toHaveBeenCalledTimes(6);
    // With a straight-down heading, both fans must travel inward from opposite sides.
    expect(fireBullet.mock.calls.filter(([x]) => x < boss.x)).toHaveLength(3);
    for (const [x, , , vx, vy] of fireBullet.mock.calls) {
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
    // 320 px to the left and 60 below a capital ship's home line: about 1.3 s at 260 px/s, then a full 300 ms wind-up.
    play(boss, 0, 1200);
    expect(summoned).toEqual([]);
    play(boss, 1200, 2000);
    expect(summoned).toEqual(['flank']);
    expect(boss.x).toBe(80);
    expect(boss.y).toBe(49 + 60);
  });

  test('pause and hit-stop do not advance the fight clock', () => {
    const { boss, world, summoned } = createBoss();
    const step = (time: number, delta: number): void => boss.preUpdate(time, delta);

    step(16, 16);
    world.isPaused = true;
    step(60_000, 59_984);
    world.isPaused = false;
    step(60_016, 16);

    step(60_983, 967);
    expect(summoned).toEqual([]);
    step(60_984, 1);
    expect(summoned).toEqual(['a']);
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
    boss.preUpdate(41_500, 41_500);
    boss.die();
    expect(emit).toHaveBeenCalledWith('boss-death', 2000, 400, boss.y, 18 * FAST_KILL_BONUS_PER_SECOND);
  });

  test('a kill past par pays nothing extra', () => {
    const { boss, emit } = createBoss();
    boss.preUpdate(75_000, 75_000);
    boss.die();
    expect(emit).toHaveBeenCalledWith('boss-death', 2000, 400, boss.y, 0);
  });
});

function arena(level: number, claims: number[] = [], ferry?: string) {
  const config = getLevelConfig(level);
  const encounter = createBoss(config.boss!);
  const { boss } = encounter;
  const { scene } = boss;
  Object.assign(scene, { registry: { get: () => ({ level, fieldwork: { claims }, ferry }) } });
  const image = {
    setVisible() {
      return this;
    },
    setPosition() {
      return this;
    },
    setTint() {
      return this;
    },
    setDepth() {
      return this;
    },
    setAngle() {
      return this;
    },
    setAlpha() {
      return this;
    },
  };
  Object.assign(scene.add, { image: () => image });
  const effectsManager = {
    createSurgePulse: mock(),
    createExplosion: mock(),
    shedHull: mock(),
    createSparkBurst: mock(),
    createGrazeSpark: mock(),
  };
  const cue = mock();
  const support = new BossSupportController(
    {
      scene,
      hud: { showBossPhaseAnnouncement: cue },
      effectsManager,
      player: { isAlive: true },
      director: {},
    } as unknown as BossSupportContext,
    level,
    config
  );
  const ink = {
    lineStyle() {
      return this;
    },
    lineBetween() {
      return this;
    },
    strokeCircle() {
      return this;
    },
  };
  const site = { x: 400, y: 240, rotation: Math.PI / 2 } as Phaser.GameObjects.Image;
  const terrain = { arenaSite: site as Phaser.GameObjects.Image | undefined, arenaElapsed: 0, arenaDisabled: false };
  const tick = (dt: number, shots: Bullet[] = [], incoming: EnemyBullet[] = []) => {
    terrain.arenaElapsed += dt;
    boss.preUpdate(terrain.arenaElapsed, dt);
    support.update(boss, dt, [], incoming, 0, ink as unknown as Phaser.GameObjects.Graphics, terrain, shots);
  };
  return { ...encounter, tick, terrain, site, effectsManager, cue };
}

describe('arena counterplay on the authored boss rotations', () => {
  for (const cut of [false, true])
    test('the second eruption fires exactly at 5100 ms unless intercepted: ' + cut, () => {
      const { boss, tick, fireBullet, site, world, cue } = arena(3);
      boss.hp = boss.maxHp / 2;
      const registerHit = mock(() => true);
      const shot = { ...site, active: true, registerHit } as unknown as Bullet;
      tick(2999, [shot]);
      expect(registerHit).not.toHaveBeenCalled();
      tick(1);
      expect(cue).toHaveBeenLastCalledWith(2, 'Shoot vent • stop volley');
      fireBullet.mockClear();
      world.isPaused = true;
      boss.preUpdate(9000, 6000);
      world.isPaused = false;
      tick(2099, cut ? [shot] : []);
      expect(fireBullet).not.toHaveBeenCalled();
      tick(1, [shot]);
      expect(cue).toHaveBeenLastCalledWith(2, cut ? 'Volley stopped' : undefined);
      expect(registerHit).toHaveBeenCalledTimes(Number(cut));
      expect(fireBullet).toHaveBeenCalledTimes(cut ? 0 : 7);
      tick(1100);
      expect(fireBullet.mock.calls.length).toBeGreaterThan(cut ? 0 : 7);
    });

  for (const broken of [false, true])
    test('Vectra follows the rotor until the hub is broken: ' + broken, () => {
      const { boss, tick, terrain, fireBullet } = arena(4);
      boss.hp = boss.maxHp / 2;
      tick(1000);
      tick(1300);
      tick(900);
      expect(boss.nextPattern).toBe('spiral');
      if (broken) {
        terrain.arenaDisabled = true;
        terrain.arenaSite = undefined;
      }
      tick(100);
      fireBullet.mockClear();
      tick(850);
      expect(fireBullet).toHaveBeenCalledTimes(broken ? 0 : 6);
      if (!broken) expect(fireBullet.mock.calls[0][3]).toBeCloseTo(0);
      expect(boss.nextPattern).toBe('arc');
    });

  test('Omega bends only live spirals and loses its mirrored ring with the battery', () => {
    const { boss, tick, fireBullet, pullToward, site } = arena(10);
    boss.hp = boss.maxHp / 2;
    tick(10);
    tick(10);
    tick(1140);
    expect(fireBullet).toHaveBeenCalledTimes(12);
    expect(pullToward).toHaveBeenCalledWith(site.x);
    fireBullet.mockClear();
    pullToward.mockClear();
    boss.takeDamage(boss.maxHp * 0.12, boss.x + 25);
    tick(600);
    expect(fireBullet).toHaveBeenCalledTimes(4);
    expect(pullToward).not.toHaveBeenCalled();
    boss.spawn(400, 80);
    expect(boss.lens).toBeUndefined();
  });

  test('Omega bends a shot for half a second and pooled or folded rounds stay clear', () => {
    const { scene, world } = arcadeScene();
    Object.assign(scene.cameras.main, { width: 800, height: 600 });
    const shot = new Shot(scene, 400, 200);
    shot.setVelocityX = (x) => {
      shot.body!.velocity.x = x;
      return shot;
    };
    shot.fire(400, 200);
    shot.pullToward(50);
    world.isPaused = true;
    shot.preUpdate(1000, 1000);
    world.isPaused = false;
    shot.setFold(true);
    shot.preUpdate(1300, 300);
    expect(shot.body!.velocity.x).toBe(0);
    shot.setFold(false);
    shot.preUpdate(1550, 250);
    expect(shot.body!.velocity.x).toBeCloseTo(-45);
    shot.preUpdate(1950, 400);
    expect(shot.body!.velocity.x).toBeCloseTo(-90);
    shot.pullToward(750);
    shot.kill();
    shot.fire(400, 200);
    shot.preUpdate(2350, 400);
    expect(shot.body!.velocity.x).toBe(0);
  });

  test('only Lark saved on this run screens Rampart', () => {
    for (const ferry of ['missing', 'safe']) {
      const { tick } = arena(14, [], ferry);
      const kill = mock();
      tick(2100, [], [{ active: true, x: 400, y: 335, kill } as unknown as EnemyBullet]);
      expect(kill).toHaveBeenCalledTimes(Number(ferry === 'safe'));
    }
  });

  for (const linked of [true, false])
    test('three distinct repaired worlds jam the first Collapse wall only: ' + linked, () => {
      const claims = [flags.relay | flags.station, flags.station, linked ? flags.relay : flags.wildlife];
      const { boss, tick, fireBullet, effectsManager } = arena(14, claims);
      boss.hp = boss.maxHp / 4;
      tick(10);
      tick(10);
      tick(10);
      expect(boss.phase).toBe(4);
      tick(1750);
      expect(fireBullet.mock.calls.length > 0).toBe(!linked);
      for (let i = 0; i < 4; i++) tick(2000);
      fireBullet.mockClear();
      tick(2000);
      expect(fireBullet.mock.calls.length).toBeGreaterThan(0);
      expect(effectsManager.createSurgePulse).toHaveBeenCalledTimes(Number(linked));
    });
});
