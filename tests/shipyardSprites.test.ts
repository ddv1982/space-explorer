import { sprites as SHIPYARD_SPRITES } from '../src/config/fleet/sprites';
import { describe, expect, test } from 'bun:test';
import {
  ASTEROID_VARIANTS,
  BOSS_STYLES,
  SPRITE_DENSITY,
  bankToFrame,
  bossTextureKey,
  restingFrame,
  sheetLayout,
} from '../src/config/shipyardSprites';

const sprite = (file: string) => SHIPYARD_SPRITES.find((candidate) => candidate.file === file)!;

describe('shipyard sprite sheets', () => {
  test('asteroid variants are unrolled distinct frames that rest on the first rock', () => {
    const asteroid = sprite('asteroid');
    expect(asteroid.frames).toBe(ASTEROID_VARIANTS);
    expect(asteroid.maxBankDeg).toBe(0);
    expect(sheetLayout(asteroid, SPRITE_DENSITY).sheetWidth).toBe(asteroid.width * SPRITE_DENSITY * ASTEROID_VARIANTS);
    expect(restingFrame(asteroid)).toBe(0);
  });

  test('every boss style has its own sheet and every key and file is unique', () => {
    for (const style of BOSS_STYLES)
      expect(SHIPYARD_SPRITES.filter((sheet) => sheet.key === bossTextureKey(style))).toHaveLength(1);
    expect(new Set(SHIPYARD_SPRITES.map((candidate) => candidate.key)).size).toBe(SHIPYARD_SPRITES.length);
    expect(new Set(SHIPYARD_SPRITES.map((candidate) => candidate.file)).size).toBe(SHIPYARD_SPRITES.length);
  });

  test('bankToFrame maps -1, 0 and 1 to the edge and centre frames and clamps', () => {
    expect(bankToFrame(-1, 9)).toBe(0);
    expect(bankToFrame(0, 9)).toBe(4);
    expect(bankToFrame(1, 9)).toBe(8);
    expect(bankToFrame(5, 9)).toBe(8);
    expect(bankToFrame(-5, 9)).toBe(0);
    expect(bankToFrame(Number.NaN, 9)).toBe(4);
    expect(bankToFrame(0.3, 1)).toBe(0);
  });
});
