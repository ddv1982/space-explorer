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
const { interactTerrainSite, applyLensGravity } = await import('../src/systems/battle/terrainMechanics');
const { PilotObservation } = await import('../src/systems/battle/observation');
const { Terrain } = await import('../src/systems/battle/terrain');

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
    strokeCircle: mock(),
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
    collisionManager: { hitByEruption: mock(), solarShelter: false },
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
  const shot = { x: 400, y: 300, active: true, registerHit: () => true, kill: mock() } as unknown as Params[8][number];
  return { state, object, player, reflectSite, siteLight, step, shot, line, context, light, ink };
}

test('only live sites offer cover and a new phase clears the broken hub and shelter state', () => {
  function image() {
    function chain(this: unknown) {
      return this;
    }
    return {
      frame: { cutHeight: 1, cutWidth: 1 },
      x: 0,
      y: 0,
      rotation: 0,
      setDepth: chain,
      setVisible: chain,
      setTexture: chain,
      setAlpha: chain,
      setTint: chain,
      setDisplaySize: chain,
      setFlipX: chain,
      setBlendMode: chain,
      setRotation: chain,
      setPosition(x: number, y: number) {
        this.x = x;
        this.y = y;
        return this;
      },
    };
  }
  for (const level of [4, 14]) {
    const config = getLevelConfig(level);
    const { context, player, shot, ink } = site(level === 4 ? 'rotor' : 'sail');
    const scene = { scale: { width: 720, height: 720 }, add: { image } };
    const terrain = new Terrain({ ...context, scene, parallax: { sky: { mirrored: false } } } as never, config);
    const tick = (ms: number, phase = 2, shots: (typeof shot)[] = []) =>
      terrain.update(ms, ink as never, [], shots, [], phase);
    tick(749);
    expect(terrain.cover).toBeUndefined();
    tick(1);
    expect(terrain.cover).toBeDefined();
    const { x, y } = terrain.cover!;
    if (level === 4) {
      Object.assign(shot, { x, y });
      player.damage = 5;
      tick(16, 2, [shot]);
      expect(terrain.arenaDisabled).toBe(true);
      expect(terrain.cover).toBeUndefined();
    } else {
      Object.assign(player, { x, y });
      tick(16);
      expect(context.collisionManager.solarShelter).toBe(true);
    }
    tick(750, 3);
    expect(context.collisionManager.solarShelter).toBe(false);
    expect(terrain.arenaDisabled).toBe(false);
    expect(terrain.cover).toBeDefined();
    tick(8501, 3);
    expect(terrain.cover).toBeUndefined();
    expect(terrain.arenaDisabled).toBe(false);
  }
});

function projectile(y: number, vy: number) {
  const velocity = { x: 0, y: vy };
  return {
    x: 400,
    y,
    active: true,
    body: { velocity },
    kill: mock(),
    setRotation: mock(),
    setVelocityX(vx: number) {
      velocity.x = vx;
      return this;
    },
  };
}

test('storm shear follows its visible arrows while the core absorbs fire and boosts only downwind thrust', () => {
  for (const sign of [-1, 1]) {
    const { step, object, player, line, context } = site('storm');
    object.rotation = sign * 0.32;
    const setVelocityX = mock();
    Object.assign(player, { x: 400, y: 300, thrustX: sign, body: { velocity: { x: sign * 100 } }, setVelocityX });
    const mine = projectile(300, -650);
    const grazing = projectile(345, 250);
    const sheltered = projectile(300, 250);
    const outside = projectile(357, 250);
    step(50, [mine] as never, [grazing, sheltered, outside] as never);
    const [x0, , x1] = line.mock.calls[0];
    expect(Math.sign(x1 - x0)).toEqual(sign);
    expect(mine.body.velocity.x).toBe(sign * 27);
    expect(grazing.body.velocity.x).toBe(sign * 27);
    expect(outside.body.velocity.x).toBe(0);
    expect(sheltered.kill).toHaveBeenCalledTimes(1);
    expect(context.enemyPool.masked).toBe(true);
    expect(setVelocityX).toHaveBeenCalledWith(sign * 126);
    Object.assign(player, { thrustX: 0 });
    step(16);
    Object.assign(player, { thrustX: -sign });
    step(16);
    expect(setVelocityX).toHaveBeenCalledTimes(1);
  }
});

test('the same visible lens attracts both volleys and live attackers but spares retreating ships', () => {
  const lens = { x: 450, y: 300, displayWidth: 300 };
  const mine = projectile(300, -650),
    theirs = projectile(300, 250);
  const attacker = { x: 400, y: 300, active: true };
  const retreat = { ...attacker, order: { retreat: true } };
  const s = { campaign: true, scene: { scale: { width: 720, height: 720 } }, parallax: { optics: { lens } } };
  applyLensGravity(s as never, 50, [attacker, retreat] as never, [mine] as never, [theirs] as never);
  expect(mine.body.velocity.x).toBe(7.5);
  expect(theirs.body.velocity.x).toBe(7.5);
  expect(attacker.x).toBe(404);
  expect(retreat.x).toBe(400);
});

test('the rotor protects both sides until hull damage at the hub clears the blades', () => {
  const { step, object, shot, state, context } = site('rotor');
  object.rotation = 0;
  const blade = { ...projectile(300, -650), x: 490 };
  const gap = { ...projectile(315, 250), x: 490 };
  const blocked = { ...projectile(300, 250), x: 490 };
  expect(step(16, [blade] as never, [gap, blocked] as never)).toBe(false);
  expect(blade.kill).toHaveBeenCalledTimes(1);
  expect(blocked.kill).toHaveBeenCalledTimes(1);
  expect(gap.kill).not.toHaveBeenCalled();
  expect(state.hp).toBe(2);
  expect(step(16, [shot])).toBe(false);
  expect(step(16, [shot])).toBe(true);
  expect(context.effectsManager.createExplosion).toHaveBeenCalledTimes(1);
});

test('a sail shelters autofire inside the marked canopy, breaking from outside releases its charge', () => {
  const { step, player, shot, state, context } = site('sail');
  player.x = 474;
  player.y = 300;
  step(16, [shot, shot]);
  expect(context.collisionManager.solarShelter).toBe(true);
  expect(state.hp).toBe(2);
  player.x++;
  expect(step(16, [shot, shot])).toBe(true);
  expect(context.collisionManager.solarShelter).toBe(false);
  expect(context.shipSystems.adjustCharge).toHaveBeenCalledWith(0.18);
});

test('a shadow freezes formation memory but does not train a habit on a hidden reversal', () => {
  const observation = new PilotObservation(350, false);
  const { step, context, player } = site('shadow');
  const ship = { active: true, veteran: true, enemyType: 'fighter', hp: 2, maxHp: 2, aimLead: 40, evadeX: 1 };
  Object.assign(context.landscape, { landmarks: [{}, { visible: true }] });
  Object.assign(context, {
    scene: { scale: { width: 700, height: 700 } },
    levelManager: { hasBossSpawned: () => false },
  });
  Object.assign(context.shipSystems, { getGun: () => null });
  Object.assign(player, { body: { velocity: { x: 320 } } });
  step(16);
  expect(context.enemyPool.masked).toBe(true);
  for (let i = 0; i < 24; i++) observation.update(210, context as never, [ship] as never, []);
  expect(observation.pattern).toBeUndefined();
  expect(observation.x).toBe(350);
  expect(observation.drift).toBe(0);
  expect(ship.aimLead).toBe(0);
  expect(ship.evadeX).toBe(0);
  player.x = 510;
  step(16);
  observation.update(210, context as never, [ship] as never, []);
  expect(observation.x).toBe(510);
  expect(ship.aimLead).toBeGreaterThan(0);
});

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
