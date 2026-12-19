import { expect, mock, test } from 'bun:test';
import { mockPhaserModule } from './helpers/phaserMock';
import type { TerrainSiteState } from '../src/systems/battle/terrainMechanics';

mockPhaserModule();
mock.module('../src/systems/effects/ephemeralOverlayTweens', () => ({ createShipLabel: mock() }));
mock.module('../src/systems/battle/markers', () => ({ drawShieldCharge: mock() }));
const { interactTerrainSite } = await import('../src/systems/battle/terrainMechanics');

function site(kind: 'wreck' | 'aurora' | 'ruin') {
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
  const context = {
    player,
    campaign: true,
    landscape: { reflectSite },
    director: { mark: mock() },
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
      { object, light: { setAlpha: mock() } } as unknown as Params[5],
      {} as Params[6],
      [],
      shots,
      incoming
    );
  const shot = { x: 400, y: 300, active: true, registerHit: () => true } as unknown as Params[8][number];
  return { state, object, player, reflectSite, step, shot };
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
