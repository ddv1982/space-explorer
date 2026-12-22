import { describe, expect, mock, test } from 'bun:test';
import { mockPhaserModule } from './helpers/phaserMock';

mockPhaserModule();
const { Mirror } = await import('../src/entities/enemies/Mirror');
const { MIRROR_HP, MIRROR_SPEED } = await import('../src/config/constants');

function mirror() {
  const body = { velocity: { x: 0, y: 0 }, enable: true, reset: () => {}, stop: () => {} };
  const shot = { fire: mock(), fireAimed: mock() };
  const it = Object.create(Mirror.prototype);
  Object.assign(it, {
    scene: { cameras: { main: { width: 1000, height: 700 } }, events: { emit: mock() } },
    texture: { frameTotal: 6, firstFrame: '0' },
    frame: { name: '0' },
    active: true,
    displayWidth: 42,
    maxHp: MIRROR_HP,
    speed: MIRROR_SPEED,
    enemyType: 'mirror',
    body,
    bullets: { getFirstDead: () => shot },
    flightTarget: () => ({ x: 500, y: 600 }),
    setPosition: (x: number, y: number) => Object.assign(it, { x, y }),
    setVelocity: (x: number, y: number) => Object.assign(body.velocity, { x, y }),
  });
  it.setFrame = mock((name: string) => {
    it.frame = { name };
    return it;
  });
  for (const name of ['setActive', 'setVisible', 'setTint', 'setTintMode', 'clearTint', 'setAlpha'])
    it[name] = mock(() => it);
  it.spawn(500, 200);
  let now = 0;
  const run = (ms: number) => {
    for (const end = now + ms; now < end;) {
      it.gameplayTime = now += 1000 / 60;
      it.updateBehavior(now, 1000 / 60);
    }
  };
  /** A bolt from below, `y` measured from the middle of the ship. */
  const plate = () => it.setFrame.mock.calls.at(-1)?.[0];
  const hit = (y: number, x = 500) => it.takeDamage(1, x, 'combat', it.y + y);
  return { it: it as InstanceType<typeof Mirror>, shot, run, hit, plate };
}

describe('Mirror', () => {
  test('returns one slow bolt for three, down the lane it was struck in', () => {
    const { it, shot, run, hit } = mirror();
    run(500);
    for (let i = 0; i < 3; i++) hit(12, 507);
    expect(it.hp).toBeCloseTo(MIRROR_HP - 0.6);
    expect(shot.fire).toHaveBeenCalledTimes(1);
    const [x, , , vx, vy] = shot.fire.mock.calls[0] as number[];
    expect([x, vx]).toEqual([507, 0]);
    expect(vy).toBeLessThan(200);
  });

  test('a stream of bolts never comes back as a stream', () => {
    const { it, shot, run, hit } = mirror();
    run(100);
    it.maxHp = it.hp = 1000;
    for (let ms = 0; ms < 2000; ms += 50) {
      hit(12);
      run(50);
    }
    expect(shot.fire.mock.calls.length).toBeLessThanOrEqual(5);
  });

  test('shots from behind and blasts go past the plate', () => {
    const { it, shot, run, hit } = mirror();
    run(500);
    hit(-12);
    it.takeDamage(1);
    expect(it.hp).toBe(MIRROR_HP - 2);
    for (let i = 0; i < 4; i++) hit(-12);
    expect(shot.fire).not.toHaveBeenCalled();
  });

  test('the plate stands open before it fires, and an open plate stops nothing', () => {
    const { it, shot, run, hit } = mirror();
    let warned = 0;
    for (let i = 0; !shot.fireAimed.mock.calls.length && i < 600; i++) {
      run(1000 / 60);
      if (!it.guards(it.y + 12)) warned += 1000 / 60;
    }
    expect(warned).toBeGreaterThan(450);
    hit(12);
    expect(it.hp).toBe(MIRROR_HP - 1);
    expect(shot.fire).not.toHaveBeenCalled();
  });

  test('what the pilot sees is what the plate does', () => {
    const { it, run, plate } = mirror();
    // Shut, and drifting after the pilot.
    it.flightTarget = () => ({ x: 900, y: 600 });
    run(2000);
    expect(it.body!.velocity.x).toBeGreaterThan(0);
    expect(it.frame.name).toBe('0');
    run(1000);
    expect(plate()).toBe('4');
  });

  test('it breaks off after three turns', () => {
    const { it, run, plate } = mirror();
    run(3 * 4600 + 200);
    expect(it.body!.velocity.y).toBeGreaterThan(120);
    // A phone sees it leave for a few seconds. The plate stays shut all the way.
    for (let i = 0; i < 40; i++) {
      run(100);
      expect(it.guards(it.y + 12)).toBe(true);
    }
    expect(plate()).toBe('0');
  });
});
