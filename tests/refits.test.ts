import { expect, mock, test } from 'bun:test';
import { mockPhaserModule } from './helpers/phaserMock';

mockPhaserModule();
mock.module('../src/systems/effects/ephemeralOverlayTweens', () => ({ createShipLabel: mock() }));

const { fleetCatalog } = await import('../src/config/fleetCatalog');
const { wornRefits } = await import('../src/config/UpgradesConfig');
const { loadout } = await import('../src/systems/battle/loadout');
const { refitEffects } = await import('../src/systems/battle/refitEffects');

test('every hull specialisation has its own frame, and the turrets carry theirs themselves', () => {
  const { branches, refitParts, sprites } = fleetCatalog;
  const listed = Object.entries(branches).flatMap(([key, parts]) => parts.map((part) => `${key} ${part.id}`));
  expect([...refitParts.map((part) => part.join(' ')), 'turrets drones', 'turrets missiles'].sort()).toEqual(
    listed.sort()
  );
  expect(sprites.find(({ key }) => key === 'refits')!.frames).toBe(refitParts.length);
  expect(wornRefits({ hp: 'armor', shield: 'reflect', turrets: 'drones' })).toEqual([1, 7]);
  expect(wornRefits(undefined)).toEqual([]);
});

function fit(parts: Parameters<typeof wornRefits>[0] & object) {
  const player = { isAlive: true, x: 100, y: 200, hp: 3, maxHp: 5, shields: 0, maxShields: 1 };
  const effectsManager = { createArmourChip: mock(), createReflection: mock(), createShieldReturn: mock() };
  const bulletPool = { fire: mock() };
  const mend = mock();
  const refits = refitEffects({ scene: {}, player, bulletPool, effectsManager } as never, parts, mend);
  return { refits, player, effectsManager, bulletPool, mend };
}
const hit = (outcome: 'absorbed' | 'damaged') => ({ outcome, source: 'bullet', hullDamage: 0 }) as never;

test('a regenerating hull lights up exactly when it repairs, and never at full health', () => {
  const { refits, player, mend } = fit({ hp: 'regen' });
  refits.update(14_999);
  expect(mend).not.toHaveBeenCalled();
  refits.update(1);
  expect(player.hp).toBe(4);
  expect(mend).toHaveBeenCalledTimes(1);
  player.hp = 5;
  refits.update(60_000);
  expect(mend).toHaveBeenCalledTimes(1);
});

test('armour chips on a hull hit, the reflector flares on an absorbed one', () => {
  const { refits, effectsManager, bulletPool } = fit({ hp: 'armor', shield: 'reflect' });
  refits.hit(hit('damaged'));
  expect(effectsManager.createArmourChip).toHaveBeenCalledTimes(1);
  expect(effectsManager.createReflection).not.toHaveBeenCalled();
  refits.hit(hit('absorbed'));
  expect(effectsManager.createArmourChip).toHaveBeenCalledTimes(1);
  expect(effectsManager.createReflection).toHaveBeenCalledTimes(1);
  expect(bulletPool.fire).toHaveBeenCalledTimes(3);
});

test('a returning shield says so, and a full one stays quiet', () => {
  const { refits, player, effectsManager } = fit({ shield: 'recharge' });
  refits.update(18_000);
  expect(player.shields).toBe(1);
  expect(effectsManager.createShieldReturn).toHaveBeenCalledTimes(1);
  player.shields = 99;
  refits.update(18_000);
  expect(effectsManager.createShieldReturn).toHaveBeenCalledTimes(1);
});

test('a repair cut short by a loss does not play on the next ship', () => {
  const images: { visible: boolean }[] = [];
  const image = () => {
    const made: Record<string, unknown> & { visible: boolean } = { visible: true, frame: { name: '4' } };
    for (const name of ['Depth', 'BlendMode', 'TintMode', 'Position', 'Rotation', 'Alpha', 'Scale', 'Frame', 'Tint'])
      made['set' + name] = () => made;
    made.setVisible = (on: boolean) => {
      made.visible = on;
      return made;
    };
    images.push(made);
    return made;
  };
  let sync = () => {};
  const events = { on: (_: string, run: () => void) => (sync = run), off: mock() };
  const player = { isAlive: true, visible: true, x: 0, y: 0, frame: { name: '4' }, hull: { textureKey: 'player' } };
  const gear = loadout({
    scene: { add: { image }, events },
    player,
    shipSystems: { getSystems: () => ({}) },
    enemyPool: {},
    bulletPool: {},
  } as never);
  gear.mend();
  const seam = images.at(-1)!;
  sync();
  expect(seam.visible).toBe(true);
  gear.clear();
  sync();
  expect(seam.visible).toBe(false);
});
