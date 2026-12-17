import type { BossStyle } from './levels/types';
/**
 * Every ship, boss, turret, mine and asteroid is a code-built 3D model rendered by `scripts/shipyard`
 * into a one-row sprite sheet: albedo with baked key light plus a matching XY normal and material map, so the scene's
 * dynamic lights shade them per pixel. Boss scale applies to both the sprite and its inset body.
 * Sheets are authored at `SPRITE_DENSITY` physical pixels per logical pixel.
 */
export const SPRITE_DENSITY = 4;

/**
 * `bank` frames roll the model about its nose-to-tail axis (centre frame is level);
 * `variant` frames are distinct shapes of the same object (e.g. asteroid rocks).
 */
type SpritePose = 'bank' | 'variant';

export interface ShipyardSpriteSpec {
  key: string;
  file: string;
  width: number;
  height: number;
  frames: number;
  pose: SpritePose;
  /** Bank sheets only: roll of the outermost frames. */
  maxBankDeg: number;
}

export function sheet(
  key: string,
  file: string,
  width: number,
  height: number,
  frames = 1,
  maxBankDeg = 0
): ShipyardSpriteSpec {
  const pose = frames === 1 || maxBankDeg ? 'bank' : 'variant';
  return { key, file, width, height, frames, pose, maxBankDeg };
}

export const BOSS_STYLES = [
  'barrage',
  'bulwark',
  'carrier',
  'pursuit',
  'maelstrom',
  'pressure',
  'breaker',
  'gemini',
  'harvester',
  'architect',
] as const satisfies readonly BossStyle[];

export const ASTEROID_VARIANTS = 4;

export const MECHANISMS = ['turret', 'plate', 'door', 'fin', 'rotor', 'reactor', 'breach'] as const;

export const PLAYER_SPRITE = sheet('player-ship', 'player', 36, 44, 9, 35);
export function bossTextureKey(style: BossStyle): string {
  return `boss-${style}`;
}
