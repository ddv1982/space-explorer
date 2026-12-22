import { fleetCatalog } from './fleetCatalog.ts';
import type { BossConfig } from './levels/types';

import { bossTextureKey, madeBy, type Make, type ShipyardSpriteSpec } from './spriteSheet.ts';
export {
  ASTEROID_VARIANTS,
  BOSS_STYLES,
  CAPITAL_HULL,
  PLAYER_SPRITE,
  SPRITE_DENSITY,
  MAKES,
  MECHANISMS,
  bossTextureKey,
  madeBy,
  type ShipyardSpriteSpec,
} from './spriteSheet.ts';
// Boss hulls load with their fight.
export function isAlternateHull(spec: ShipyardSpriteSpec) {
  return spec.key.endsWith('-ship') && spec.file !== 'helper' && spec.file !== 'player';
}
/** The Foundry holds the inner sectors, the Blockade the middle ones and the Veil everything past Aurelia. */
function makeFor(level: number): Make {
  return level < 6 ? 'foundry' : level < 10 ? 'blockade' : 'veil';
}
export function shipyardFor(boss?: BossConfig | null, hull = 'vanguard', level = 1) {
  const sheets = fleetCatalog.sprites.filter((spec) =>
    isAlternateHull(spec)
      ? spec.file === hull
      : !spec.key.startsWith('boss-') || boss?.phases.some((p) => bossTextureKey(p.style) === spec.key)
  );
  return sheets.map((spec) => madeBy(spec, makeFor(level)));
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
  const pixels = spec.density ?? density;
  const frameWidth = spec.width * pixels;
  const frameHeight = spec.height * pixels;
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
