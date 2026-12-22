import { expect, mock, test } from 'bun:test';
import { mockPhaserModule } from './helpers/phaserMock';

mockPhaserModule();
const { HullFragments, SINK_MS } = await import('../src/systems/effects/hullFragments');
const { PART } = await import('../src/entities/enemies/boss/hull');

test('a falling hull part always reaches the ground, however much scrap flies', () => {
  const image = (): object =>
    new Proxy(
      { x: 0, y: 0, rotation: 0, scale: 1 },
      {
        get: (target, key, self) => (key in target ? Reflect.get(target, key) : () => self),
      }
    );
  const fragments = new HullFragments({ add: { image } } as never);
  const boss = { hullScale: 4, x: 0, y: 0, rotation: 0, texture: { key: 'boss' } };
  for (const part of Object.values(PART)) fragments.shed(boss as never, part);
  for (let i = 0; i < 6; i++) fragments.scatter(0, 0, 12, 1, false);
  const land = mock();
  for (let t = 0; t < SINK_MS + 100; t += 50)
    fragments.update(
      50,
      () => {},
      land,
      () => {}
    );
  expect(land).toHaveBeenCalledTimes(3);
});
