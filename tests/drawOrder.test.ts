import { describe, expect, test } from 'bun:test';

import {
  BLAST_DEPTH,
  BEAM_DEPTH,
  FRAGMENT_DEPTH,
  PICKUP_DEPTH,
  BOMB_DEPTH,
  ENEMY_BULLET_DEPTH,
  ENEMY_DEPTH,
  MINE_DEPTH,
  textureGroupedDepth,
} from '../src/utils/drawOrder';

describe('gameplay draw order', () => {
  test('sprites that share a texture share a depth, so they stay adjacent and batch together', () => {
    const swarm = textureGroupedDepth(ENEMY_DEPTH, 'swarm-texture');
    const fighter = textureGroupedDepth(ENEMY_DEPTH, 'fighter-texture');

    expect(textureGroupedDepth(ENEMY_DEPTH, 'swarm-texture')).toBe(swarm);
    expect(fighter).not.toBe(swarm);
  });

  test('ships stay below pickups and live threats stay above explosion flashes', () => {
    const depths = Array.from({ length: 40 }, (_, index) => textureGroupedDepth(ENEMY_DEPTH, `hull-${index}`));

    for (const depth of depths) {
      expect(depth).toBeGreaterThan(ENEMY_DEPTH);
      expect(depth).toBeLessThan(FRAGMENT_DEPTH);
    }
    expect(FRAGMENT_DEPTH).toBeLessThan(PICKUP_DEPTH);
    expect(PICKUP_DEPTH).toBeLessThan(BLAST_DEPTH);
    expect(BLAST_DEPTH).toBeLessThan(BEAM_DEPTH);
    expect(BEAM_DEPTH).toBeLessThan(MINE_DEPTH);
    expect(MINE_DEPTH).toBeLessThan(BOMB_DEPTH);
    expect(BOMB_DEPTH).toBeLessThan(ENEMY_BULLET_DEPTH);
  });
});
