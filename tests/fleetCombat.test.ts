import type Phaser from 'phaser';
import { afterEach, describe, expect, mock, test } from 'bun:test';
import { mockPhaserModule } from './helpers/phaserMock';

mockPhaserModule();

const { setGameplayDifficultyTier } = await import('../src/config/gameplayDifficulty');
const { getShipHull, isShipHullUnlocked } = await import('../src/config/shipHulls');
const { SignatureMeter } = await import('../src/systems/SignatureMeter');
const { CommandWing, Interception } = await import('../src/systems/battle/command');
const { Signature } = await import('../src/systems/battle/signature');

function createMockGraphics() {
  const calls = { lineBetween: 0, strokePath: 0, strokeCircle: 0, fillCircle: 0, fillTriangle: 0 };
  const graphics = {
    lineStyle() {
      return this;
    },
    fillStyle() {
      return this;
    },
    lineBetween() {
      calls.lineBetween += 1;
      return this;
    },
    beginPath() {
      return this;
    },
    moveTo() {
      return this;
    },
    lineTo() {
      return this;
    },
    strokePath() {
      calls.strokePath += 1;
      return this;
    },
    strokeCircle() {
      calls.strokeCircle += 1;
      return this;
    },
    fillCircle() {
      calls.fillCircle += 1;
      return this;
    },
    fillTriangle() {
      calls.fillTriangle += 1;
      return this;
    },
  };
  return { graphics: graphics as unknown as Phaser.GameObjects.Graphics, calls };
}

function createMockText(label: string) {
  return {
    x: 0,
    y: 0,
    width: label.length * 8,
    setOrigin() {
      return this;
    },
    setDepth() {
      return this;
    },
    setPosition() {
      return this;
    },
    destroy: mock(),
  };
}

function createCommandHarness(level: number, progress = 0.45, campaign = true) {
  const sprites: Array<{
    key: string;
    frame?: string;
    x: number;
    y: number;
    scale: number;
    active: boolean;
    visible: boolean;
    destroy: ReturnType<typeof mock>;
  }> = [];
  const labels: string[] = [];
  const firedBolts: Array<{ x: number; y: number; tx: number; ty: number; speed: number }> = [];
  const spawnedEnemies: Array<{ type: string; x: number; y: number }> = [];
  const scores: number[] = [];

  const scene = {
    cameras: { main: { width: 800, height: 600 } },
    scale: { width: 800, height: 600, getViewPort: () => ({ x: 0, y: 0, width: 800, height: 600 }) },
    tweens: { add: mock() },
    add: {
      text(_x: number, _y: number, label: string) {
        labels.push(label);
        return createMockText(label);
      },
      image(x: number, y: number, key: string, frame?: string) {
        const entry = {
          key,
          frame,
          x,
          y,
          scale: 1,
          active: true,
          visible: true,
          setDepth() {
            return this;
          },
          setTint() {
            return this;
          },
          setVisible(v: boolean) {
            this.visible = v;
            return this;
          },
          setPosition(nx: number, ny: number) {
            this.x = nx;
            this.y = ny;
            return this;
          },
          setScale(s: number) {
            this.scale = s;
            return this;
          },
          destroy: mock(() => {
            entry.active = false;
          }),
        };
        sprites.push(entry);
        return entry;
      },
    },
  };

  const signature = new SignatureMeter();
  signature.trigger(100);
  signature.advance(100);

  const bulletGroup = {
    getFirstDead: () => ({
      fireAimed: (x: number, y: number, tx: number, ty: number, speed: number) => {
        firedBolts.push({ x, y, tx, ty, speed });
      },
    }),
    get: () => null,
  };

  const levelManager = { currentLevel: level, progress };
  const player = { x: 400, y: 480, damage: 10, phased: false, isAlive: true };
  const enemyPool = {
    masked: false,
    getEnemyBulletGroup: () => bulletGroup,
    spawnEnemy: (type: string, x: number, y: number) => {
      spawnedEnemies.push({ type, x, y });
    },
  };
  const effectsManager = {
    createExplosion: mock(),
    createSparkBurst: mock(),
    createSurgePulse: mock(),
    createSignature: mock(),
    createChainBlast: mock(),
    createShieldReturn: mock(),
    createReflection: mock(),
    createArmourChip: mock(),
  };
  const scoreManager = {
    addScore: (amount: number) => scores.push(amount),
  };

  const context = {
    scene,
    enemyPool,
    levelManager,
    player,
    effectsManager,
    scoreManager,
    campaign,
    shipSystems: { signature },
  };

  return {
    context: context as never,
    sprites,
    labels,
    firedBolts,
    spawnedEnemies,
    scores,
    signature,
    player,
    enemyPool,
    levelManager,
  };
}

function makePlayerShot(x: number, y: number) {
  return {
    active: true,
    x,
    y,
    registerHit: () => true,
  };
}

const originalWindow = globalThis.window;

afterEach(() => {
  if (originalWindow === undefined) {
    Reflect.deleteProperty(globalThis, 'window');
  } else {
    globalThis.window = originalWindow;
  }
});

describe('CommandWing', () => {
  test('plans flagships by sector and deploys twin flagships in sectors 10 and 14', () => {
    const { graphics } = createMockGraphics();

    const early = createCommandHarness(3, 0.5);
    const earlyWing = new CommandWing(early.context);
    expect(earlyWing.update(16, graphics, [], [], false, false)).toBe(false);
    expect(early.sprites).toHaveLength(0);

    const sectorTen = createCommandHarness(10, 0.45);
    const twinWing = new CommandWing(sectorTen.context);
    expect(twinWing.update(16, graphics, [], [], false, false)).toBe(true);
    expect(sectorTen.sprites.map((s) => s.frame)).toEqual(['2', '1']);
    expect(sectorTen.labels).toContain('COMMAND FLEET INBOUND');

    twinWing.clear();
    expect(sectorTen.sprites.every((s) => !s.active)).toBe(true);
  });

  test('destroying the drive exposes the reactor for double damage and defeat awards score and unlocks Spectre', () => {
    const { graphics } = createMockGraphics();
    const harness = createCommandHarness(4, 0.45, true);
    const wing = new CommandWing(harness.context);

    // Deploy and advance past entry animation (1300 ms)
    wing.update(16, graphics, [], [], false, false);
    wing.update(1400, graphics, [], [], false, false);
    const flagship = harness.sprites[0];
    expect(flagship).toBeDefined();

    // Destroyer has 38 HP and 9 hardpoint HP (ceil(38 * 0.23)).
    // Hit port drive (localX < -12) with 10 damage -> drive breaks, hull drops to 28.
    const driveHit = makePlayerShot(flagship.x - flagship.scale * 20, flagship.y);
    wing.update(16, graphics, [driveHit as never], [], false, false);
    expect(harness.labels).toContain('REACTOR OPEN');

    // Center reactor shots (|localX| <= 12) now deal 2x damage (20 each).
    // Two reactor hits deal 40 >= 28 remaining HP and destroy the flagship.
    const centerHit1 = makePlayerShot(flagship.x, flagship.y);
    const centerHit2 = makePlayerShot(flagship.x, flagship.y);
    wing.update(16, graphics, [centerHit1 as never, centerHit2 as never], [], false, false);

    expect(flagship.active).toBe(false);
    expect(harness.scores).toEqual([2000]);
    expect(harness.signature.charge).toBeCloseTo(0.35);
    expect(isShipHullUnlocked('spectre')).toBe(true);
  });

  test('destroying a carrier battery stops fighter escort launches', () => {
    const { graphics } = createMockGraphics();
    const harness = createCommandHarness(6, 0.45, false);
    const wing = new CommandWing(harness.context);

    wing.update(16, graphics, [], [], false, false);
    wing.update(1400, graphics, [], [], false, false);
    const carrier = harness.sprites[0];
    expect(carrier.frame).toBe('1');

    // Carrier has 55 HP -> 13 hardpoint HP. Two starboard hits (20 damage) disable battery.
    const batteryHit = () => makePlayerShot(carrier.x + carrier.scale * 20, carrier.y);
    wing.update(16, graphics, [batteryHit() as never, batteryHit() as never], [], false, false);
    expect(harness.labels).toContain('BATTERY OFFLINE');

    // Advance through fire cooldown (2600 ms -> lock aim at <=850 ms -> fire 850 ms later)
    wing.update(1900, graphics, [], [], false, false);
    wing.update(900, graphics, [], [], false, false);

    // Main center bolt fires, but carrier escort launch is suppressed.
    expect(harness.firedBolts).toHaveLength(1);
    expect(harness.spawnedEnemies).toHaveLength(0);
  });
});

describe('Interception', () => {
  test('skips Explorer tier, fires a 3-shot spread from sector 3, and honors cancel()', () => {
    const store = new Map<string, string>();
    globalThis.window = {
      localStorage: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => {
          store.set(key, value);
        },
      },
    } as unknown as Window & typeof globalThis;

    const { graphics } = createMockGraphics();
    const harness = createCommandHarness(3, 0.3);
    const interception = new Interception(harness.context);

    const step = (totalMs: number) => {
      for (let elapsed = 0; elapsed < totalMs; elapsed += 100) {
        interception.update(100, graphics, false);
      }
    };

    expect(setGameplayDifficultyTier('low')).toBe(true);
    step(6000);
    expect(harness.firedBolts).toHaveLength(0);

    expect(setGameplayDifficultyTier('normal')).toBe(true);
    // Advance past low-tier retry delay (2000 ms) so the 920 ms warning starts
    step(2100);
    expect(harness.firedBolts).toHaveLength(0);

    // Cancel before warning completes -> no shot fired
    interception.cancel();
    step(1000);
    expect(harness.firedBolts).toHaveLength(0);

    // Next cycle completes cooldown (4555 ms total, 1000 ms already elapsed) + 920 ms warning
    step(3600);
    expect(harness.firedBolts).toHaveLength(0);
    step(1000);
    expect(harness.firedBolts).toHaveLength(3);
  });
});

describe('Signature', () => {
  function createSignatureHarness(hullId: Parameters<typeof getShipHull>[0]) {
    const fired: Array<{ vx: number; vy: number; style?: string }> = [];
    const escorts: Array<{ visible: boolean; x: number; y: number }> = [];
    const { graphics, calls } = createMockGraphics();
    let overlayRequested = 0;

    const scene = {
      cameras: { main: { width: 800, height: 600 } },
      scale: { width: 800, height: 600, getViewPort: () => ({ x: 0, y: 0, width: 800, height: 600 }) },
      tweens: { add: mock() },
      add: {
        text(_x: number, _y: number, label: string) {
          return createMockText(label);
        },
        image(x: number, y: number) {
          const entry = {
            x,
            y,
            visible: true,
            setDepth() {
              return this;
            },
            setTint() {
              return this;
            },
            setVisible(v: boolean) {
              this.visible = v;
              return this;
            },
            setPosition(nx: number, ny: number) {
              this.x = nx;
              this.y = ny;
              return this;
            },
          };
          escorts.push(entry);
          return entry;
        },
      },
    };

    const player = {
      x: 400,
      y: 480,
      damage: 5,
      engineTint: 0x77eeff,
      hull: getShipHull(hullId),
      body: { velocity: { x: 0 } },
      phased: false,
      dash: mock(),
      brace: mock(),
    };
    const meter = new SignatureMeter();
    const createSignature = mock();
    const signature = new Signature({
      scene,
      player,
      bulletPool: {
        fire: (_x: number, _y: number, vx: number, vy: number, _opts: unknown, style?: string) => {
          fired.push({ vx, vy, style });
        },
      },
      effectsManager: { createSignature, createSparkBurst: mock() },
      shipSystems: { signature: meter },
      enemyPool: { findNearestEnemyAhead: () => null },
    } as never);

    const drawOverlay = () => {
      overlayRequested += 1;
      return graphics;
    };

    return {
      signature,
      createSignature,
      player,
      meter,
      fired,
      escorts,
      drawOverlay,
      getOverlayRequests: () => overlayRequested,
      calls,
    };
  }

  test('only requests the graphics overlay for hulls that actually draw vector effects', () => {
    const vanguard = createSignatureHarness('vanguard');
    vanguard.signature.update(16, true, [], [], null, vanguard.drawOverlay);
    expect(vanguard.fired.length).toBe(7);
    expect(vanguard.getOverlayRequests()).toBe(0);

    const bastion = createSignatureHarness('bastion');
    bastion.signature.update(16, true, [], [], null, bastion.drawOverlay);
    expect(bastion.player.brace).toHaveBeenCalledTimes(1);
    expect(bastion.getOverlayRequests()).toBe(1);
    expect(bastion.calls.lineBetween).toBeGreaterThan(0);
  });

  test('a diagonal Falcon dash clears only shots along its actual path', () => {
    const { signature, player, drawOverlay, createSignature } = createSignatureHarness('falcon');
    player.dash.mockImplementation(() => {
      player.x += 100;
      player.y -= 100;
    });
    const shots = [
      { x: 450, y: 430 },
      { x: 400, y: 380 },
      { x: 550, y: 330 },
    ].map((p) => ({ ...p, active: true, kill: mock() }));
    signature.update(16, true, [], shots as never, null, drawOverlay);
    // The light starts where the ship now is and knows where the dash began.
    expect(createSignature.mock.calls).toEqual([
      [500, 380, player.engineTint, expect.objectContaining({ from: { x: 400, y: 480 } })],
    ]);
    expect(shots[0].kill).toHaveBeenCalledTimes(1);
    expect(shots[1].kill).not.toHaveBeenCalled();
    expect(shots[2].kill).not.toHaveBeenCalled();
  });

  test('Spectre cloak resets on stop and Leviathan escorts hide on stop', () => {
    const spectre = createSignatureHarness('spectre');
    spectre.signature.update(16, true, [], [], null, spectre.drawOverlay);
    expect(spectre.player.phased).toBe(true);
    spectre.signature.stop();
    expect(spectre.player.phased).toBe(false);

    const leviathan = createSignatureHarness('leviathan');
    leviathan.signature.update(16, true, [], [], null, leviathan.drawOverlay);
    expect(leviathan.escorts).toHaveLength(2);
    expect(leviathan.escorts.every((e) => e.visible)).toBe(true);
    leviathan.signature.stop();
    expect(leviathan.escorts.every((e) => !e.visible)).toBe(true);
  });

  test('Eclipse toggles bullet time-fold on active and clears it when the signature expires', () => {
    const eclipse = createSignatureHarness('eclipse');
    const foldStates: boolean[] = [];
    const bullet = {
      active: true,
      x: 400,
      y: 300,
      setFold: (folded: boolean) => foldStates.push(folded),
    };

    eclipse.signature.update(16, true, [], [bullet as never], null, eclipse.drawOverlay);
    expect(foldStates).toEqual([true]);

    eclipse.signature.update(5100, false, [], [bullet as never], null, eclipse.drawOverlay);
    expect(foldStates).toEqual([true, false]);
  });

  test('Tempest chains up to 6 nearest active targets and clears nearby enemy shots', () => {
    const tempest = createSignatureHarness('tempest');
    const damaged: Array<{ id: number; amount: number }> = [];
    const makeEnemy = (id: number, x: number, y: number, extra: Record<string, unknown> = {}) => ({
      active: true,
      x,
      y,
      standingDown: false,
      takeDamage: (amount: number) => {
        damaged.push({ id, amount });
        return false;
      },
      ...extra,
    });

    const ships = [
      makeEnemy(1, 400, 420),
      makeEnemy(2, 410, 360),
      makeEnemy(3, 420, 300),
      makeEnemy(4, 430, 240),
      makeEnemy(5, 440, 180),
      makeEnemy(6, 450, 120),
      makeEnemy(7, 460, 60),
      makeEnemy(8, 400, 440, { standingDown: true }),
    ];
    const killedNearShot = { active: true, x: 420, y: 460, kill: mock() };
    const sparedFarShot = { active: true, x: 420, y: 100, kill: mock() };

    tempest.signature.update(
      16,
      true,
      ships as never,
      [killedNearShot as never, sparedFarShot as never],
      null,
      tempest.drawOverlay
    );

    expect(damaged.map((d) => d.id)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(damaged.every((d) => d.amount === 15)).toBe(true);
    expect(killedNearShot.kill).toHaveBeenCalledTimes(1);
    expect(sparedFarShot.kill).not.toHaveBeenCalled();
    // Six arcs, each a bright core inside its glow.
    expect(tempest.calls.strokePath).toBe(12);
  });
});
