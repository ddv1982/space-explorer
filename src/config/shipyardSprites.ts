import type { BossConfig, BossStyle } from './levels/types';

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

function sheet(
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

export const SHIPYARD_SPRITES: readonly ShipyardSpriteSpec[] = [
  sheet('player-ship', 'player', 36, 44, 9, 35),
  sheet('kestrel-ship', 'kestrel', 36, 44, 9, 38),
  sheet('bastion-ship', 'bastion', 36, 44, 9, 28),
  sheet('falcon-ship', 'falcon', 36, 44, 9, 40),
  sheet('spectre-ship', 'spectre', 36, 44, 9, 34),
  sheet('tempest-ship', 'tempest', 36, 44, 9, 32),
  sheet('leviathan-ship', 'leviathan', 36, 44, 9, 28),
  sheet('eclipse-ship', 'eclipse', 36, 44, 9, 37),
  sheet('oriole-ship', 'oriole', 36, 44, 9, 36),
  sheet('command', 'command', 88, 56, 3),
  sheet('fittings', 'fittings', 36, 44, 9),
  sheet('orbital', 'orbital', 92, 88, 3),
  sheet('frontier', 'frontier', 108, 88, 3),
  sheet('transit', 'transit', 96, 80, 5),
  sheet('mechanisms', 'mechanisms', 32, 32, MECHANISMS.length),
  sheet('helper-ship', 'helper', 24, 30),
  sheet('scout-texture', 'scout', 26, 28, 3, 26),
  sheet('fighter-texture', 'fighter', 36, 36, 5, 39),
  sheet('bomber-texture', 'bomber', 44, 38, 3),
  sheet('gunship-texture', 'gunship', 40, 40),
  sheet('swarm-texture', 'swarm', 20, 20, 3, 36),
  sheet('swarmling-texture', 'swarmling', 14, 14),
  sheet('diver-texture', 'diver', 24, 30, 3),
  sheet('dodger-texture', 'dodger', 30, 24, 5, 43),
  sheet('sower-texture', 'sower', 34, 34),
  sheet('lancer-texture', 'lancer', 22, 40, 3),
  sheet('splitter-texture', 'splitter', 30, 26),
  sheet('picket-turret', 'turret', 24, 24),
  sheet('sower-mine', 'mine', 16, 16),
  ...BOSS_STYLES.map((style) => sheet(bossTextureKey(style), `boss-${style}`, 88, 56)),
  sheet('asteroid-texture', 'asteroid', 44, 44, ASTEROID_VARIANTS),
];

// Barrage is the initial frame of a pooled boss. Other hulls are local to the fight.
export function isAlternateHull(spec: ShipyardSpriteSpec) {
  return spec.key.endsWith('-ship') && spec.file !== 'helper' && spec.file !== 'player';
}
export function shipyardFor(boss?: BossConfig | null, hull = 'vanguard') {
  return SHIPYARD_SPRITES.filter((spec) =>
    isAlternateHull(spec)
      ? spec.file === hull
      : !spec.key.startsWith('boss-') ||
        spec.key === 'boss-barrage' ||
        boss?.phases.some((p) => bossTextureKey(p.style) === spec.key)
  );
}

export const PLAYER_SPRITE = SHIPYARD_SPRITES[0]!;

export function bossTextureKey(style: BossStyle): string {
  return `boss-${style}`;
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
