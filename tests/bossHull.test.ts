import { describe, expect, it } from 'bun:test';
import { CAPITAL_HULL } from '../src/config/shipyardSprites';
import { PART, capitalReach, capitalScale, partAt } from '../src/entities/enemies/boss/hull';

const { width: W, height: H } = CAPITAL_HULL;
const none = { drive: false, battery: false };

/** A core 20 wide with a wing on each side and clear air between them. */
function mask() {
  const cells = new Uint8Array(W * H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const at = x + 0.5 - W / 2;
      if (Math.abs(at) < 10) cells[y * W + x] |= 1 << PART.core;
      if (at < -20) cells[y * W + x] |= 1 << PART.drive;
      if (at > 20) cells[y * W + x] |= 1 << PART.battery;
    }
  return cells;
}

describe('capital hull', () => {
  it('stops a shot only where the ship is drawn', () => {
    const cells = mask();
    expect(partAt(cells, 0, 0, none)).toBe(PART.core);
    expect(partAt(cells, -30, 4, none)).toBe(PART.drive);
    expect(partAt(cells, 30, -4, none)).toBe(PART.battery);
    expect(partAt(cells, 15, 0, none)).toBeNull();
    expect(partAt(cells, 0, H, none)).toBeNull();
    expect(partAt(cells, W, 0, none)).toBeNull();
  });

  it('lets shots through where a wing used to be', () => {
    const cells = mask();
    expect(partAt(cells, -30, 0, { drive: true, battery: false })).toBeNull();
    expect(partAt(cells, 30, 0, { drive: true, battery: false })).toBe(PART.battery);
  });

  it('spans 28–35% of a desktop view and stays in the upper 45%', () => {
    const size = capitalScale('barrage', 1280, 720);
    expect((size * W) / 1280).toBeGreaterThan(0.28);
    expect((size * W) / 1280).toBeLessThan(0.35);
    expect(22 + 27 * size + (H / 2) * size).toBeLessThan(720 * 0.45);
  });

  it.each([
    [390, 844],
    [360, 640],
    [844, 390],
  ])('keeps the core and both batteries on a %i × %i phone', (width, height) => {
    const inset = 70;
    const size = capitalScale('barrage', width, height);
    const reach = capitalReach(size, width, inset);
    expect(reach).toBeLessThanOrEqual((width - inset) / 2);
    expect(reach + 24).toBeGreaterThanOrEqual(24 * size - 1);
  });
});
