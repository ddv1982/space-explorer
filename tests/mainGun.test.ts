import type { Branches } from '../src/config/UpgradesConfig';
import { describe, expect, mock, test } from 'bun:test';
import {
  getMainGunProfile,
  NO_SHIP_SYSTEMS,
  type MainGunId,
  type PlayerShotLook,
  type ShipSystems,
} from '../src/config/shipSystems';
import { fireMainGunVolley, resolveMainGunCooldownMs } from '../src/systems/mainGun';

function volley(
  gun: MainGunId | null,
  systems: Partial<ShipSystems> = {},
  volleyIndex = 1,
  chainMultiplier = 1,
  branches?: Branches
) {
  const fire = mock();
  fireMainGunVolley({
    gun,
    branches,
    systems: { ...NO_SHIP_SYSTEMS, ...systems },
    volleyIndex,
    chainMultiplier,
    origin: { x: 100, y: 500 },
    wingman: systems.support === 'wingman' ? { x: 127, y: 505 } : null,
    direction: { x: 0, y: -1 },
    speed: 600,
    findTarget: () => null,
    fire,
  });
  return fire.mock.calls as Array<
    [number, number, number, number, { pierce?: boolean; seekDegreesPerSecond?: number }?, PlayerShotLook?]
  >;
}

describe('main gun', () => {
  test('the standard gun fires one plain bolt straight ahead', () => {
    const shots = volley(null);
    expect(shots).toHaveLength(1);
    expect(shots[0].slice(0, 4)).toEqual([100, 500, 0, -600]);
    expect(shots[0][4]).toBeUndefined();
  });

  test('Lance fires one piercing shot, Seekers one seeking shot', () => {
    expect(volley('lance')[0][4]?.pierce).toBe(true);
    expect(volley('seekers')[0][4]?.seekDegreesPerSecond).toBeGreaterThan(0);
  });

  test('Scatter fires three shots fanned evenly around straight ahead, all at full speed', () => {
    const shots = volley('scatter');
    expect(shots).toHaveLength(3);
    const [left, centre, right] = shots;
    expect(centre[2]).toBeCloseTo(0);
    expect(left[2]).toBeCloseTo(-right[2]);
    expect(Math.abs(left[2])).toBeGreaterThan(50);
    for (const shot of shots) expect(Math.hypot(shot[2], shot[3])).toBeCloseTo(600);
  });

  test('charged volleys boost every pellet but never the accompanying drone shot', () => {
    const loadout = { fireRate: 'burst', damage: 'pierce' } as const;
    const shots = volley('scatter', { support: 'wingman' }, 10, 1, loadout);
    expect(shots).toHaveLength(4);
    for (const shot of shots.slice(0, 3)) expect(shot[4]).toMatchObject({ charged: true, pierce: true });
    expect(shots[3][4]).toBeUndefined();
    expect(volley('scatter', {}, 11, 1, loadout)[0][4]).toMatchObject({ charged: false });
  });

  test('Wingman adds a plain bolt from the drone on every other volley', () => {
    expect(volley('lance', { support: 'wingman' }, 1)).toHaveLength(1);
    const shots = volley('lance', { support: 'wingman' }, 2);
    expect(shots).toHaveLength(2);
    expect(shots[1].slice(0, 2)).toEqual([127, 495]);
    expect(shots[1][4]).toBeUndefined();
  });

  test('each gun fires in its own look; the standard gun and the Wingman keep the plain bolt', () => {
    expect(volley(null).map((shot) => shot[5])).toEqual(['bolt']);
    expect(volley('lance').map((shot) => shot[5])).toEqual(['lance']);
    expect(volley('scatter').map((shot) => shot[5])).toEqual(['pellet', 'pellet', 'pellet']);
    expect(volley('seekers').map((shot) => shot[5])).toEqual(['dart']);
    // The drone's shot leaves the look out, so the bullet keeps its standard bolt.
    expect(volley('lance', { support: 'wingman' }, 2)[1][5]).toBeUndefined();
  });

  test('each gun pays for its pattern with a slower cooldown', () => {
    expect(resolveMainGunCooldownMs(150, 1, null, NO_SHIP_SYSTEMS)).toBe(150);
    for (const gun of ['lance', 'scatter', 'seekers'] as const) {
      const cooldown = resolveMainGunCooldownMs(150, 1, gun, NO_SHIP_SYSTEMS);
      expect(cooldown).toBeCloseTo(150 * getMainGunProfile(gun).cooldownScale);
      expect(cooldown).toBeGreaterThan(150);
    }
  });

  test('no gun is strictly better: each trades single-target damage for its strength', () => {
    // Shots that reach ships per second, relative to the standard gun.
    const rate = (gun: 'lance' | 'scatter' | 'seekers', shotsThatHit: number) =>
      shotsThatHit / getMainGunProfile(gun).cooldownScale;
    // Against one ship at range, every gun is weaker than the standard bolt...
    for (const gun of ['lance', 'scatter', 'seekers'] as const) {
      expect(rate(gun, 1)).toBeLessThan(1);
      expect(rate(gun, 1)).toBeGreaterThanOrEqual(0.5);
    }
    // ...and each beats it only in its own situation, within limits.
    expect(rate('lance', 2)).toBeGreaterThan(1); // two ships in a line
    expect(rate('lance', 2)).toBeLessThanOrEqual(1.6);
    expect(rate('scatter', 3)).toBeGreaterThan(1); // point blank
    expect(rate('scatter', 3)).toBeLessThanOrEqual(1.7);
  });

  test('Overdrive speeds the gun up with every chain step; without it only the max chain does', () => {
    const overdrive = { ...NO_SHIP_SYSTEMS, late: 'overdrive' as const };
    expect(resolveMainGunCooldownMs(150, 1, null, overdrive)).toBe(150);
    expect(resolveMainGunCooldownMs(150, 3, null, overdrive)).toBeCloseTo(150 * 0.88);
    expect(resolveMainGunCooldownMs(150, 5, null, overdrive)).toBeCloseTo(150 * 0.76);
    expect(resolveMainGunCooldownMs(150, 3, null, NO_SHIP_SYSTEMS)).toBe(150);
    expect(resolveMainGunCooldownMs(150, 5, null, NO_SHIP_SYSTEMS)).toBeCloseTo(150 * 0.85);
  });
});

test('only a Wingman paired with Overdrive joins odd volleys at triple chain', () => {
  const systems = { support: 'wingman', late: 'overdrive' } as const;
  expect(volley('lance', systems, 1, 2)).toHaveLength(1);
  expect(volley('lance', systems, 1, 3)).toHaveLength(2);
  expect(volley('lance', { ...systems, late: 'salvager' }, 1, 3)).toHaveLength(1);
});
