import { expect, mock, test } from 'bun:test';
import { SECTOR_PATHS } from '../src/config/flightPaths';
import { fleetCatalog } from '../src/config/fleetCatalog';
import { getLevelConfig } from '../src/config/LevelsConfig';
import { mockPhaserModule } from './helpers/phaserMock';
import type { TerrainSiteState } from '../src/systems/battle/terrainMechanics';

mockPhaserModule();
const { default: Phaser } = await import('phaser');
Object.assign(Phaser.Display.Color, { GetColor: mock() });
mock.module('../src/systems/effects/ephemeralOverlayTweens', () => ({ createShipLabel: mock() }));
mock.module('../src/systems/battle/markers', () => ({ drawShieldCharge: mock() }));
const { interactTerrainSite } = await import('../src/systems/battle/terrainMechanics');

function site(kind: Parameters<typeof interactTerrainSite>[1]) {
  type Params = Parameters<typeof interactTerrainSite>;
  const state: TerrainSiteState = {
    pass: 2,
    elapsed: 3200,
    hp: 2,
    velocity: 0,
    startled: 0,
    pulse: 0,
    ride: 0,
    push: 0,
    absorbed: 0,
    detonation: 0,
  };
  const object = { x: 400, y: 300, rotation: -0.32, displayWidth: 720, setTint: mock() };
  const player = { x: 440, y: 290, damage: 1, shields: 0, isAlive: true };
  const reflectSite = mock();
  const siteLight = mock();
  const line = mock();
  const ink = {
    lineStyle() {
      return this;
    },
    lineBetween(...points: number[]) {
      line(...points);
      return this;
    },
  };
  const clamp = { x: 400, y: 318, setVisible: mock() };
  const light = {
    setPosition() {
      return this;
    },
    setDisplaySize() {
      return this;
    },
    setAlpha: mock(),
  };
  const context = {
    player,
    campaign: true,
    landscape: { reflectSite, siteLight },
    shipSystems: { adjustCharge: mock() },
    enemyPool: { masked: false },
    bulletPool: { fire: mock() },
    collisionManager: { hitByEruption: mock() },
    director: { mark: mock(), freeCalf: () => false },
    scoreManager: { addScore: mock() },
    effectsManager: {
      createShieldImpact: mock(),
      createSparkBurst: mock(),
      createExplosion: mock(),
      createScorePopup: mock(),
    },
  };
  const step = (ms: number, shots: Params[8] = [], incoming: Params[9] = []) =>
    interactTerrainSite(
      context as unknown as Params[0],
      kind,
      48,
      ms,
      state,
      { object, light, clamp } as unknown as Params[5],
      ink as unknown as Params[6],
      [],
      shots,
      incoming
    );
  const shot = { x: 400, y: 300, active: true, registerHit: () => true } as unknown as Params[8][number];
  return { state, object, player, reflectSite, siteLight, step, shot, line, context, light };
}

test('the aurora reacts exactly once at 700 ms of contact including at full shield', () => {
  for (const shields of [0, 99]) {
    const { player, reflectSite, step } = site('aurora');
    player.shields = shields;
    step(699);
    player.y += 100;
    step(250);
    expect(reflectSite).not.toHaveBeenCalled();
    player.y -= 100;
    step(1);
    step(710);
    expect(reflectSite.mock.calls).toEqual([[440, 290, -0.32]]);
    expect(player.shields).toBe(shields || 1);
  }
});

test('the wreck reflects interceptions inside the radius and separates along the actual push', () => {
  const { player, reflectSite, state, step, shot } = site('wreck');
  player.y = 510;
  const intercept = (x: number) => ({ x, y: 300, active: true, kill: mock() });
  const edge = intercept(448),
    hit = intercept(447);
  step(16, [], [edge] as unknown as Parameters<typeof step>[2]);
  expect(reflectSite).not.toHaveBeenCalled();
  step(16, [shot], [hit] as unknown as Parameters<typeof step>[2]);
  expect(hit.kill).toHaveBeenCalledTimes(1);
  expect(edge.kill).not.toHaveBeenCalled();
  expect(reflectSite.mock.calls).toEqual([[400, 300, -0.32]]);
  step(16);
  expect(state.push).toBeCloseTo(2.688);
  expect(reflectSite.mock.calls[1]).toEqual([400, 300, -0.32, state.push]);
});

test('only the breaking shot admits light through a ruin', () => {
  const { step, shot, reflectSite } = site('ruin');
  expect(step(16, [shot])).toBe(false);
  expect(reflectSite).not.toHaveBeenCalled();
  expect(step(16, [shot])).toBe(true);
  expect(reflectSite.mock.calls).toEqual([[400, 300, -0.32]]);
});

test('the vent breaks through only during the hot interval, on every cycle', () => {
  const { step, state, siteLight, context } = site('vent');
  for (const ms of [2100, 2101, 2999, 3000, 5100, 5101]) {
    state.elapsed = ms;
    step(16);
  }
  expect(siteLight.mock.calls.map(([amount]) => amount)).toEqual([0.66, 1, 1, 0, 0.66, 1]);
  expect(context.collisionManager.hitByEruption).toHaveBeenCalledTimes(3);
});

test('the rotor passes its visible phase and an intact clamp passes its height', () => {
  const rotor = site('rotor');
  rotor.object.rotation = 1.75;
  rotor.step(16);
  expect(rotor.siteLight.mock.calls).toEqual([[1, 1.75]]);
  const calf = site('calf');
  calf.step(16, [calf.shot]);
  calf.step(16, [calf.shot]);
  expect(calf.siteLight.mock.calls).toEqual([
    [1, 318],
    [0, 318],
  ]);
});

test('the mirror reflection anticipates the real three darts and disappears on cooldown', () => {
  const { step, shot, state, siteLight, line, context } = site('mirror');
  step(16, [shot]);
  expect(context.bulletPool.fire.mock.calls.map((args) => args.slice(2, 4))).toEqual([
    [-215, -558],
    [0, -558],
    [215, -558],
  ]);
  expect(line).toHaveBeenCalledTimes(2);
  state.elapsed += 239;
  step(16, [shot]);
  expect(line).toHaveBeenCalledTimes(2);
  state.elapsed++;
  step(16);
  expect(line).toHaveBeenCalledTimes(4);
  expect(siteLight.mock.calls).toEqual([[1], [0], [1]]);
});

test('a migrating visitor cannot light the displaced terrain', () => {
  const visitor = site('leviathan');
  visitor.step(16);
  expect(visitor.siteLight).not.toHaveBeenCalled();
  expect(visitor.line).not.toHaveBeenCalled();
  const prism = site('prism');
  prism.step(16);
  expect(prism.line).toHaveBeenCalledTimes(3);
  const storm = site('storm');
  storm.step(50);
  expect(storm.context.shipSystems.adjustCharge).toHaveBeenCalledTimes(1);
  storm.player.y += 120;
  storm.step(50);
  expect(storm.context.shipSystems.adjustCharge).toHaveBeenCalledTimes(1);
  expect(storm.context.enemyPool.masked).toBe(false);
});

test('every sector names a temporal or spatial signature and keeps terrain art out of background traffic', async () => {
  const { scenery } = await import('../src/systems/battle/scenery');
  const signatures = new Set<string>();
  for (const [index, sector] of SECTOR_PATHS.entries()) {
    const cue = sector.weather.signature ?? sector.signal;
    expect(cue).toBeDefined();
    signatures.add(JSON.stringify(cue));
    const { terrain } = getLevelConfig(index + 1);
    if (terrain === 'lens') continue;
    const texture = scenery[terrain].slice(0, 2);
    for (const craft of [sector.traffic[0], sector.traffic[1]]) {
      expect(fleetCatalog.orbit.craft[craft], sector.world).not.toEqual(texture);
    }
  }
  expect(signatures.size).toBe(SECTOR_PATHS.length);
});

test('the tidal star and wreckage respond to distance without allocating a second star or hulk', async () => {
  const { createEncounters } = await import('../src/scenes/gameScene/orbitalEncounters');
  const { projectPassage } = await import('../src/systems/flight/passage');
  for (const [index, kind] of [
    [5, 'wreckage'],
    [9, 'tidal-star'],
  ] as const) {
    const path = SECTOR_PATHS[index].paths[0];
    const encounters = createEncounters({} as Parameters<typeof createEncounters>[0], path, 2, false, true);
    const sample = (p: number) => encounters(projectPassage(path, p, false, 1280, 720), p)[kind];
    expect(sample(0)).toBe(0);
    expect(sample(0.48)).toBeGreaterThan(0.6);
    expect(sample(1)).toBe(0);
    expect(sample(0.48)).toBeGreaterThan(0.6);
  }
});
