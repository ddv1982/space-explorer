import { fleetCatalog } from './fleetCatalog.ts';
import type { BossConfig } from './levels/types';

import { bossTextureKey, type ShipyardSpriteSpec } from './spriteSheet.ts';
export {
  ASTEROID_VARIANTS,
  BOSS_STYLES,
  PLAYER_SPRITE,
  SPRITE_DENSITY,
  MECHANISMS,
  bossTextureKey,
  type ShipyardSpriteSpec,
} from './spriteSheet.ts';
// Barrage is the initial frame of a pooled boss. Other hulls are local to the fight.
export function isAlternateHull(spec: ShipyardSpriteSpec) {
  return spec.key.endsWith('-ship') && spec.file !== 'helper' && spec.file !== 'player';
}
export function shipyardFor(boss?: BossConfig | null, hull = 'vanguard') {
  return fleetCatalog.sprites.filter((spec) =>
    isAlternateHull(spec)
      ? spec.file === hull
      : !spec.key.startsWith('boss-') ||
        spec.key === 'boss-barrage' ||
        boss?.phases.some((p) => bossTextureKey(p.style) === spec.key)
  );
}

export function shipyardAssetUrl(file: string, normal = false): string {
  return `assets/shipyard/${file}${normal ? '_n' : ''}.webp`;
}

export interface SheetLayout {
  frameWidth: number;
  frameHeight: number;
  sheetWidth: number;
  sheetHeight: number;
}

export function sheetLayout(spec: ShipyardSpriteSpec, density: number): SheetLayout {
  const frameWidth = spec.width * density;
  const frameHeight = spec.height * density;
  return { frameWidth, frameHeight, sheetWidth: frameWidth * spec.frames, sheetHeight: frameHeight };
}

/** The frame a sheet shows by default: the level pose for bank sheets, the first rock for variants. */
export function restingFrame(spec: ShipyardSpriteSpec): number {
  return spec.pose === 'bank' ? (spec.frames - 1) / 2 : 0;
}

/** Maps a bank in [-1, 1] to the nearest sheet frame; non-finite input shows the level frame. */
export function bankToFrame(bank: number, frames: number): number {
  if (frames <= 1) return 0;
  const centre = (frames - 1) / 2;
  if (!Number.isFinite(bank)) return centre;
  const clamped = Math.max(-1, Math.min(1, bank));
  return Math.round(centre + clamped * centre);
}
