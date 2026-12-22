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
 * `variant` frames are distinct shapes of the same object (e.g. asteroid rocks);
 * `parts` frames share one origin: a capital ship's core, drive wing and battery wing.
 */
type SpritePose = 'bank' | 'variant' | 'parts';

export interface ShipyardSpriteSpec {
  key: string;
  file: string;
  width: number;
  height: number;
  frames: number;
  pose: SpritePose;
  /** Bank sheets only: roll of the outermost frames. */
  maxBankDeg: number;
  /** Physical pixels per logical pixel, where a hull is drawn far above its logical size. */
  density?: number;
  /** 0–1. A light line inside the silhouette and a dark one outside, so a small hull reads on any sky. */
  edge?: number;
  /** Hostiles come in one sheet per make. Every make shares the frame, hitbox and texture key. */
  makes?: true;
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

/** Who built a sector's hostiles. The Foundry line keeps the plain file names. */
export const MAKES = ['foundry', 'blockade', 'veil'] as const;
export type Make = (typeof MAKES)[number];

export function hostile(...spec: Parameters<typeof sheet>): ShipyardSpriteSpec {
  return { ...sheet(...spec), makes: true, edge: 1 };
}

/** The same sheet, pointing at the file for one make. */
export function madeBy(spec: ShipyardSpriteSpec, make: Make): ShipyardSpriteSpec {
  return spec.makes && make !== 'foundry' ? { ...spec, file: `${spec.file}-${make}` } : spec;
}

/** Capital ships fight at several times their logical size, one frame per breakable part. */
export const CAPITAL_HULL = { width: 88, height: 62 };
export function capital(key: string, file: string, density = 9): ShipyardSpriteSpec {
  return { key, file, ...CAPITAL_HULL, frames: 3, pose: 'parts', maxBankDeg: 0, density };
}

export const BOSS_STYLES = [
  'barrage',
  'bulwark',
  'carrier',
  'pursuit',
  'maelstrom',
  'pressure',
  'choir',
  'eclipse',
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
