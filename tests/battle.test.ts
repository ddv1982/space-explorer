import { getTotalLevels } from '../src/config/LevelsConfig';
import { test, expect } from 'bun:test';
import { fleetCatalog } from '../src/config/fleetCatalog';
const { wings } = fleetCatalog.patrols;
import { chooseMission, lane, rosterFor, shelter } from '../src/systems/battle/tactics';

const pass = { level: 6, pass: 1, alert: true, wind: 0.25, chain: 0, crowded: false, hurt: false };

test('a report changes the next contact, unless the pilot needs relief', () => {
  expect(chooseMission(pass)).toBe('intercept');
  expect(chooseMission({ ...pass, alert: false })).toBe('courier');
  expect(chooseMission({ ...pass, hurt: true })).toBe('courier');
  expect(chooseMission({ ...pass, crowded: true })).toBeNull();
});

test('each wing has one commander and leaves space on a narrow phone during a reversal', () => {
  const missions = Object.keys(wings) as (keyof typeof wings)[];
  for (const wing of missions.flatMap((mission) =>
    Array.from({ length: getTotalLevels() }, (_, i) => rosterFor(mission, i + 1))
  )) {
    expect(wing.filter((o) => o.role === 'lead')).toEqual([wing[0]]);
    for (const member of wing)
      for (const side of [-1, 1]) {
        const goal = lane({ ...member, side }, 320, side < 0 ? 0 : 320, 800 * side, 310, 4000);
        expect(goal).toBeGreaterThanOrEqual(34);
        expect(goal).toBeLessThanOrEqual(286);
      }
  }
});

test('route contacts obey pressure, recovery and the first guaranteed escort', () => {
  const later = { ...pass, track: 'rings' as const, pass: 4 };
  expect(chooseMission(later)).toBe('ambush');
  expect(chooseMission({ ...later, track: 'moons' })).toBe('escort');
  expect(chooseMission({ ...later, pass: 2 })).toBe('escort');
  expect(chooseMission({ ...later, crowded: true })).toBeNull();
  expect(chooseMission({ ...later, hurt: true })).toBe('courier');
});

test('a damaged ship uses only live cover between it and the pilot', () => {
  const rock = { active: true, x: 110, y: 190, blocksEnemyProjectiles: () => true };
  const wrong = [
    { ...rock, y: 0 },
    { ...rock, active: false },
    { ...rock, blocksEnemyProjectiles: () => false },
  ];
  expect(shelter(120, 100, 170, 375, wrong)).toBe(170);
  expect(shelter(120, 100, 170, 375, [...wrong, { ...rock, x: 180 }, rock])).toBe(110);
  expect(shelter(120, 100, 170, 375, [rock], { x: 125, y: 170 })).toBe(125);
  expect(shelter(120, 100, 170, 375, [rock], { x: 125, y: 125 })).toBe(110);
});

test('crossing wings trade shoulders on a committed turn and yield to relief', () => {
  const late = { ...pass, pass: 4, wind: 0.84, crossing: true };
  expect(chooseMission(late)).toBe('scissors');
  expect(chooseMission({ ...late, hurt: true })).toBe('courier');
  expect(chooseMission({ ...late, crowded: true })).toBeNull();
  const turn = (age: number) => lane({ role: 'cross', side: 1 }, 390, 116, 0, 195, age, true);
  expect(turn(500)).toBeGreaterThan(195);
  expect(turn(2600)).toBeLessThan(195);
  expect(turn(6100)).toBeGreaterThan(195);
});
