import { describe, expect, mock, test } from 'bun:test';
import { mockPhaserModule } from './helpers/phaserMock';

mockPhaserModule();
const { Tether, TURN_MS } = await import('../src/entities/enemies/Tether');
const { Sleeper, WAKE_MS, WAKE_REACH } = await import('../src/entities/enemies/Sleeper');
const { SLEEPER_HP, SLEEPER_SPEED, TETHER_HP, TETHER_SPEED } = await import('../src/config/constants');

function beamImage() {
  const beam: Record<string, unknown> = { visible: false, frame: '' };
  for (const name of ['setDepth', 'setTint', 'setPosition', 'setRotation', 'setScale', 'setAlpha'])
    beam[name] = () => beam;
  beam.setVisible = (visible: boolean) => Object.assign(beam, { visible });
  beam.setFrame = (frame: string) => Object.assign(beam, { frame });
  beam.destroy = mock();
  return beam as { visible: boolean; frame: string };
}

function ship<T>(Kind: { prototype: object }, x: number, y: number, extra: object, width = 1000) {
  const body = { velocity: { x: 0, y: 0 }, enable: true, reset: () => {}, stop: () => {} };
  const beam = beamImage();
  const it = Object.create(Kind.prototype);
  Object.assign(it, {
    scene: {
      cameras: { main: { width, height: 700 } },
      scale: { width, height: 700 },
      add: { image: () => beam },
      textures: { exists: () => true, get: () => ({ has: () => true }) },
      events: { emit: mock() },
    },
    texture: { frameTotal: 6, firstFrame: '0' },
    frame: { name: '0' },
    active: true,
    rotation: 0,
    body,
    setPosition: (px: number, py: number) => Object.assign(it, { x: px, y: py }),
    setVelocity: (vx: number, vy: number) => Object.assign(body.velocity, { x: vx, y: vy }),
    ...extra,
  });
  for (const name of ['setFrame', 'setActive', 'setVisible', 'setTint', 'setTintMode', 'clearTint', 'setAlpha'])
    it[name] = mock(() => it);
  it.spawn(x, y);
  return { it: it as T, beam, body };
}

interface Pilotable {
  x: number;
  y: number;
  updateBehavior(time: number, delta: number): void;
}

const step = (time: number, ...ships: ReturnType<typeof ship<Pilotable>>[]) => {
  // As in play: every ship decides before physics moves any of them.
  for (const { it } of ships) it.updateBehavior(time, 1000 / 60);
  for (const { it, body } of ships) {
    it.x += body.velocity.x / 60;
    it.y += body.velocity.y / 60;
  }
};

describe('Tether', () => {
  function pair(width = 1000, x = [0.4, 0.6]) {
    const extra = { maxHp: TETHER_HP, speed: TETHER_SPEED, enemyType: 'tether', partner: null };
    const a = ship<InstanceType<typeof Tether>>(Tether, width * x[0]!, -30, extra, width);
    const b = ship<InstanceType<typeof Tether>>(Tether, width * x[1]!, -30, extra, width);
    const cable = mock();
    a.it.cable = b.it.cable = cable;
    a.it.join(b.it);
    return { a, b, cable };
  }

  for (const width of [390, 1280])
    test(`warns for most of a second before it cuts, and leaves room on a ${width} px sky`, () => {
      const { a, b, cable } = pair(width);
      let warned = 0;
      let time = 1000;
      while (!cable.mock.calls.length && time < 20000) {
        step((time += 1000 / 60), a, b);
        if (a.beam.visible && a.beam.frame === 'crossWarning') warned += 1000 / 60;
      }
      expect(warned).toBeGreaterThan(900);
      const [from, to] = cable.mock.calls[0] as { x: number }[];
      const span = Math.abs(from!.x - to!.x);
      expect(span).toBeGreaterThan(120);
      expect(width - span).toBeGreaterThan(120);
    });

  test('two ships that start at the same x still spread the cable', () => {
    for (const x of [0.23, 0.5, 0.77]) {
      const { a, b, cable } = pair(390, [x, x]);
      for (let time = 1000; !cable.mock.calls.length && time < 20000; time += 1000 / 60) step(time, a, b);
      const [from, to] = cable.mock.calls[0] as { x: number }[];
      expect(Math.abs(from!.x - to!.x)).toBeGreaterThan(120);
    }
  });

  test('a ship that lost its partner never takes the next one, until it is spawned again', () => {
    for (const lost of ['a', 'b'] as const) {
      const both = pair();
      expect(both.a.it.waiting || both.b.it.waiting).toBe(false);
      both[lost].it.despawn();
      const other = lost === 'a' ? both.b : both.a;
      expect(other.it.waiting).toBe(false);
      other.it.spawn(500, -30);
      expect(other.it.waiting).toBe(true);
    }
  });

  test('losing either ship drops the cable for good', () => {
    for (const lost of ['a', 'b'] as const) {
      const both = pair();
      let time = 1000;
      while (!both.cable.mock.calls.length && time < 20000) step((time += 1000 / 60), both.a, both.b);
      const other = lost === 'a' ? both.b : both.a;
      both[lost].it.despawn();
      const cuts = both.cable.mock.calls.length;
      for (let i = 0; i < 600; i++) step((time += 1000 / 60), other);
      expect(both.cable.mock.calls.length).toBe(cuts);
      expect(both.a.beam.visible).toBe(false);
    }
  });

  test('the pair lets go after three turns and flies off the bottom', () => {
    const { a, b, cable } = pair();
    let time = 1000;
    for (; time < 1000 + 6000 + TURN_MS * 3; time += 1000 / 60) step(time, a, b);
    const cuts = cable.mock.calls.length;
    for (let i = 0; i < 480; i++) step((time += 1000 / 60), a, b);
    expect(cuts).toBeGreaterThan(0);
    expect(cable.mock.calls.length).toBe(cuts);
    expect(Math.min(a.it.y, b.it.y)).toBeGreaterThan(700);
  });
});

describe('Sleeper', () => {
  function sleeper(pilot: { x: number; y: number }) {
    const shot = { fireAimed: mock() };
    const made = ship<InstanceType<typeof Sleeper>>(Sleeper, 500, -30, {
      maxHp: SLEEPER_HP,
      speed: SLEEPER_SPEED,
      enemyType: 'sleeper',
      flightTarget: () => pilot,
      bullets: { getFirstDead: () => shot },
      stirred: mock(),
    });
    return { ...made, shot };
  }

  test('drifts past a pilot who keeps away without a shot', () => {
    const it = sleeper({ x: 500 + WAKE_REACH + 60, y: 400 });
    for (let time = 0; time < 14000; time += 1000 / 60) step(time + 1, it);
    expect(it.it.asleep).toBe(true);
    expect(it.shot.fireAimed).not.toHaveBeenCalled();
  });

  test('stirs when the pilot comes close, and cannot fire while it unfolds', () => {
    const it = sleeper({ x: 500, y: 300 });
    let time = 1;
    while (it.it.asleep && time < 10000) step((time += 1000 / 60), it);
    expect(it.it.stirred).toHaveBeenCalledTimes(1);
    const woke = time;
    while (!it.shot.fireAimed.mock.calls.length && time < 20000) step((time += 1000 / 60), it);
    expect(time - woke).toBeGreaterThan(WAKE_MS);
    expect(it.shot.fireAimed).toHaveBeenCalledTimes(3);
  });

  test('takes double damage folded, and a hit wakes it', () => {
    const it = sleeper({ x: 0, y: 5000 });
    it.it.takeDamage(1);
    expect(it.it.hp).toBe(SLEEPER_HP - 2);
    step(100, it);
    expect(it.it.asleep).toBe(false);
    it.it.takeDamage(1);
    expect(it.it.hp).toBe(SLEEPER_HP - 3);
  });
});
