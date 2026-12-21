import { expect, test } from 'bun:test';
import { surfaces } from '../src/config/surfaces';
import { hasStandardVersion, requiredAssets } from '../src/scenes/surface/requiredAssets';

const sky = ['surface-air', 'surface-flow'];

test('only replaceable artwork can trigger a standard-resolution descent', () => {
  for (const id of ['profile-vanguard', 'surface-gear', 'surface-vehicle', 'surface-basalt', 'surface-grotto'])
    expect(hasStandardVersion(id)).toBe(true);
  for (const id of [...sky, 'surface-cyclones', 'surface-species', 'surface-sky', 'surface-normal'])
    expect(hasStandardVersion(id)).toBe(false);
});

test('Atlas films avoid driving assets and only replays need local weather sheets', () => {
  for (const world of surfaces) {
    for (const feature of ['home', 'origin'] as const) {
      expect(requiredAssets(world, 'spectre', feature)).toEqual(sky);
    }
    expect(requiredAssets(world, 'spectre', 'echo')).toEqual([...sky, 'surface-relics', 'surface-monuments']);
    const extra: Partial<Record<typeof world.event, string[]>> = {
      gravity: ['surface-stone'],
    };
    expect(requiredAssets(world, 'spectre', 'replay')).toEqual(sky.concat(extra[world.event] ?? []));
  }
});

test('each landing requires the chosen hull and vehicle, with no duplicate landmark sheets', () => {
  for (const world of surfaces) {
    const sheets = requiredAssets(world, 'falcon');
    expect(sheets).toEqual(expect.arrayContaining([...sky, 'profile-falcon', 'surface-basalt']));
    expect(new Set(sheets).size).toBe(sheets.length);
    for (const sheet of ['surface-vehicle', 'surface-gear']) {
      expect(sheets.includes(sheet)).toBe(world.vehicle === 'Atlas' || world.vehicle === 'Nomad');
    }
    expect(sheets.includes('surface-grotto')).toBe(world.event === 'shoal');
    expect(sheets.includes('surface-crystal')).toBe(world.event === 'shoal' || world.event === 'choir');
    expect(sheets.includes('surface-rail')).toBe(world.event === 'clock' || world.event === 'beacon');
    expect(sheets.includes('surface-relics')).toBe(world.event === 'shoal' || world.event === 'beacon');
    expect(sheets.includes('surface-monuments')).toBe(
      ['embers', 'clock', 'choir', 'sails', 'suns'].includes(world.event)
    );
    expect(sheets).not.toContain('surface-normal');
    expect(sheets).not.toContain('surface-cyclones');
    expect(sheets.includes('surface-escapement')).toBe(world.event === 'clock');
    expect(sheets.includes('surface-coaches')).toBe(world.event === 'clock' || world.event === 'beacon');
  }
});
