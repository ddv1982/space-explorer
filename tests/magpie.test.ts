import { describe, expect, mock, test } from 'bun:test';
import { mockPhaserModule } from './helpers/phaserMock';

mockPhaserModule();
const { Magpie } = await import('../src/entities/enemies/Magpie');
const { MAGPIE_HP, MAGPIE_SPEED } = await import('../src/config/constants');
type Pickup = { active: boolean; scripted: boolean; x: number; y: number; powerUpType: string; kill: () => void };

function pickup(x: number, y: number, extra: Partial<Pickup> = {}): Pickup {
  const item: Pickup = { active: true, scripted: false, x, y, powerUpType: 'shield', kill: () => {}, ...extra };
  item.kill = mock(() => (item.active = false));
  return item;
}

function thief(items: Pickup[], width = 1000) {
  const magpie = Object.create(Magpie.prototype);
  const loot = {
    setDepth: () => loot,
    setTexture: () => loot,
    setVisible: mock(() => loot),
    setPosition: mock(() => loot),
    destroy: mock(),
  };
  const cargo = { loose: () => items as never, drop: mock(), stolen: mock() };
  const velocity = { x: 0, y: 0 };
  Object.assign(magpie, {
    scene: {
      cameras: { main: { width, height: 600 } },
      scale: { width, height: 600 },
      add: { image: () => loot },
      events: { emit: mock() },
    },
    texture: { frameTotal: 6, firstFrame: '0' },
    frame: { name: '0' },
    maxHp: MAGPIE_HP,
    speed: MAGPIE_SPEED,
    cargo,
    visits: 0,
    active: true,
    setPosition: (x: number, y: number) => Object.assign(magpie, { x, y }),
    setVelocity: (x: number, y: number) => Object.assign(velocity, { x, y }),
  });
  for (const name of ['setFrame', 'setActive', 'setVisible', 'setTint', 'setTintMode', 'clearTint', 'setAlpha'])
    magpie[name] = mock(() => magpie);
  magpie.spawn(500, -40);
  let time = 0;
  const fly = (seconds: number, until = () => false) => {
    for (let i = 0; i < seconds * 60 && !until(); i++) {
      time += 1000 / 60;
      magpie.updateBehavior(time, 1000 / 60);
      magpie.x += velocity.x / 60;
      magpie.y += velocity.y / 60;
    }
  };
  return { magpie, cargo, loot, fly, velocity };
}

describe('Magpie', () => {
  test('takes one loose pickup and gives the same one back when shot', () => {
    const near = pickup(560, 200, { powerUpType: 'rapidfire' });
    const far = pickup(900, 380);
    const { magpie, cargo, fly } = thief([near, far]);
    fly(6, () => !near.active);
    expect(near.kill).toHaveBeenCalledTimes(1);
    expect(far.active).toBe(true);
    expect(cargo.stolen).toHaveBeenCalledTimes(1);
    const { x, y } = magpie;
    magpie.die();
    expect(cargo.drop).toHaveBeenCalledTimes(1);
    expect(cargo.drop).toHaveBeenCalledWith(x, y, 'rapidfire');
  });

  test('leaves scripted relief and pickups the pilot is about to collect', () => {
    const relief = pickup(500, 150, { scripted: true });
    const almost = pickup(500, 500);
    const { fly } = thief([relief, almost]);
    fly(4);
    expect(relief.active).toBe(true);
    expect(almost.active).toBe(true);
  });

  for (const width of [390, 1000, 1280])
    test(`leaves a ${width} px sky between two and six seconds after the theft, and takes the prize with it`, () => {
      const item = pickup(width * 0.5, 160);
      const { magpie, cargo, loot, fly } = thief([item], width);
      magpie.x = width * 0.45;
      fly(6, () => !item.active);
      expect(item.active).toBe(false);
      const gone = mock();
      const { despawn } = magpie;
      magpie.despawn = () => {
        gone();
        despawn.call(magpie);
      };
      fly(2, () => gone.mock.calls.length > 0);
      expect(gone).not.toHaveBeenCalled();
      fly(4, () => gone.mock.calls.length > 0);
      expect(gone).toHaveBeenCalledTimes(1);
      expect(cargo.drop).not.toHaveBeenCalled();
      expect(loot.setVisible).toHaveBeenLastCalledWith(false);
    });

  test('a pooled thief never keeps the last flight’s prize', () => {
    const item = pickup(500, 160);
    const { magpie, cargo, fly } = thief([item]);
    fly(6, () => !item.active);
    magpie.despawn();
    magpie.spawn(500, -40);
    magpie.die();
    expect(cargo.drop).not.toHaveBeenCalled();
  });

  test('with nothing loose it runs with a spare, so catching one always pays', () => {
    const { magpie, cargo, fly } = thief([]);
    fly(8, () => cargo.stolen.mock.calls.length > 0);
    magpie.die();
    expect(cargo.drop).toHaveBeenCalledTimes(1);
  });
});
