import { describe, expect, it } from 'bun:test';
import { DESCENT_SECONDS, setPieceAt } from '../src/systems/flight/setPiece';

const at = (seconds: number, more = {}, still = false) =>
  setPieceAt({ seconds, start: 54, bossSeconds: 0, ended: 0, ...more }, still);

describe('set piece', () => {
  it('stays in orbit until the climax', () => {
    expect(at(53.9)).toMatchObject({ cover: 0, ground: false });
  });
  it('swaps the view only behind full cover', () => {
    let previous = at(54);
    for (let t = 54; t < 54 + DESCENT_SECONDS + 1; t += 1 / 60) {
      const now = at(t);
      if (now.ground !== previous.ground) expect(Math.min(now.cover, previous.cover)).toBe(1);
      previous = now;
    }
    expect(previous).toMatchObject({ cover: 0, ground: true });
  });
  it('holds the ground through the boss and climbs out behind the same veil', () => {
    expect(at(78, { bossSeconds: 90 })).toMatchObject({ cover: 0, ground: true });
    expect(at(78, { bossSeconds: 90, ended: DESCENT_SECONDS / 2 - 0.01 })).toMatchObject({ cover: 1, ground: true });
    expect(at(78, { bossSeconds: 90, ended: DESCENT_SECONDS })).toMatchObject({ cover: 0, ground: false });
  });
  it('climbs back to orbit in a sector without a boss', () => {
    const climb = (ended: number) => at(68 + ended, { ended });
    expect(climb(0)).toMatchObject({ cover: 0, ground: true });
    let previous = climb(0);
    for (let t = 0; t < DESCENT_SECONDS + 1; t += 1 / 60) {
      const now = climb(t);
      if (now.ground !== previous.ground) expect(Math.min(now.cover, previous.cover)).toBe(1);
      expect(now.travel).toBeGreaterThanOrEqual(previous.travel);
      previous = now;
    }
    expect(previous).toMatchObject({ cover: 0, ground: false });
  });
  it('never flies backwards', () => {
    let last = -1;
    for (let t = 50; t < 78; t += 0.1) {
      expect(at(t).travel).toBeGreaterThanOrEqual(last);
      last = at(t).travel;
    }
    expect(at(78, { bossSeconds: 10 }).travel).toBeGreaterThan(last);
  });
  it('holds one pose in Still', () => {
    expect(at(60, {}, true).travel).toBe(at(78, { bossSeconds: 30 }, true).travel);
  });
});
