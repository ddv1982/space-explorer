import { expect, test } from 'bun:test';
import { mockPhaserModule } from './helpers/phaserMock';

mockPhaserModule();
const { incomingThreat, assistOffset } = await import('../src/systems/battle/Veyra');

function moving(x: number, y: number, vx: number, vy: number, halfWidth = 4, halfHeight = 4) {
  return { active: true, x, y, body: { halfWidth, halfHeight, velocity: { x: vx, y: vy } } };
}

test('guard saves its interception for the earliest real threat along the pilot’s glide', () => {
  const pilot = moving(100, 300, 120, 0, 12, 16);
  const passing = moving(100, 180, 0, 300);
  const leaving = moving(100, 280, 0, -280);
  const pooled = { ...moving(100, 290, 0, 400), active: false };
  const late = moving(148, 180, 0, 300);
  const soon = moving(124, 240, 0, 300);
  expect(incomingThreat(pilot, [passing, leaving, pooled])).toBeUndefined();
  expect(incomingThreat(pilot, [late, passing, soon, pooled])).toBe(soon);
});

test('Veyra follows partial damage and switches to the core only after both wings break', () => {
  const aim = (driveDamage: number, batteryDamage: number) => assistOffset({ driveDamage, batteryDamage });
  expect(aim(0, 0)).toBeGreaterThan(0);
  expect(aim(0.6, 0.4)).toBeLessThan(0);
  expect(aim(1, 0.4)).toBeGreaterThan(0);
  expect(aim(0.3, 1)).toBeLessThan(0);
  expect(aim(1, 1)).toBe(0);
});

test('a Bulwark wall is intercepted in the pilot’s lane regardless of bullet pool order', () => {
  const pilot = moving(100, 300, 0, 0, 12, 16);
  const direct = moving(88, 200, 0, 250);
  const passing = moving(132, 200, 0, 250);
  expect(incomingThreat(pilot, [passing])).toBeUndefined();
  expect(incomingThreat(pilot, [direct, passing])).toBe(direct);
  expect(incomingThreat(pilot, [passing, direct])).toBe(direct);
  const centre = moving(100, 200, 0, 250);
  expect(incomingThreat(pilot, [centre, direct])).toBe(centre);
});
