import { describe, expect, test } from 'bun:test';
import { normalizePersistedPlayerState, getAvailableCredits } from '../src/systems/PlayerState';
import { activeKit, claim } from '../src/systems/exploration/rewards';
import { getLevelConfig } from '../src/config/LevelsConfig';
import { loadoutPressure, tuneSector } from '../src/config/pressure';

describe('campaign surface rewards', () => {
  test('revisits and restored saves cannot farm score or shop balance', () => {
    let state = normalizePersistedPlayerState(null);
    state.score = 8100;
    state.creditsSpent = 500;
    for (let level = 1; level <= 14; level++) {
      state.level = level;
      for (const i of [5, 3, 1, 0, 2, 6, 4]) {
        const reward = claim(state, i)!;
        state = normalizePersistedPlayerState(JSON.parse(JSON.stringify({ ...state, ...reward })));
        expect(claim(state, i)).toBeUndefined();
      }
      expect(state.score).toBe(8100 + level * 1450);
      expect(getAvailableCredits(state)).toBe(7600 + level * 200);
    }
  });
  test('the field kit lasts for the chosen sector and never crosses into a daily', () => {
    const state = normalizePersistedPlayerState(null);
    const work = { claims: [32], kit: { sector: 2, item: 'Barrier' } };
    const next = normalizePersistedPlayerState({ ...state, fieldwork: work, level: 2, score: 500 });
    expect(activeKit(next)).toBe('Barrier');
    expect(activeKit({ ...next, level: 3 })).toBeUndefined();
    expect(
      normalizePersistedPlayerState({ ...next, voyage: { mode: 'daily', leg: 1, seed: 14 } }).fieldwork
    ).toBeUndefined();
  });
  test('only stronger builds raise active wave pace, with relief and warnings preserved', () => {
    const base = getLevelConfig(6);
    const full = { hp: 4, damage: 5, fireRate: 5, shield: 3, turrets: 2 };
    expect(loadoutPressure(2, full, true)).toBe(0);
    expect(loadoutPressure(6, normalizePersistedPlayerState(null).upgrades, false)).toBe(0);
    expect(loadoutPressure(14, full, true)).toBe(0.08);
    const extra = loadoutPressure(6, full, true);
    const normal = tuneSector(base, 6, 'normal'),
      hard = tuneSector(base, 6, 'normal', extra);
    expect(tuneSector(base, 6, 'low', extra)).toBe(base);
    expect(hard.sections.some((s, i) => s.spawnRateMultiplier! > normal.sections[i].spawnRateMultiplier!)).toBe(true);
    hard.sections.forEach((s, i) => {
      if (s.phase !== 'build' && s.phase !== 'climax') expect(s).toEqual(normal.sections[i]);
    });
    const final = hard.boss!.phases.length - 1;
    expect(hard.boss!.phases[final].attacks[0].cooldownMs).toBeLessThan(
      normal.boss!.phases[final].attacks[0].cooldownMs
    );
    expect(hard.boss!.phases[0]).toEqual(normal.boss!.phases[0]);
  });
});

test('v25 partial survey keeps its completion bonus and wallet without locking the next planet to legacy scoring', () => {
  let state = normalizePersistedPlayerState({ level: 1, score: 3000, fieldwork: { claims: [63] } });
  const balance = getAvailableCredits(state);
  expect(claim(state, 'stories')).toBeUndefined();
  expect(claim(state, 'skills')).toBeUndefined();
  const last = claim(state, 6)!;
  expect(last.points).toBe(850);
  state = normalizePersistedPlayerState({ ...state, ...last, level: 2 });
  expect(getAvailableCredits(state)).toBe(balance);
  expect(claim(state, 'stories')?.points).toBe(300);
});
