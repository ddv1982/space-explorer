import type Phaser from 'phaser';
import { fleetCatalog } from '@/config/fleetCatalog';
import type { BossStyle } from '@/config/LevelsConfig';
import { CAPITAL_HULL } from '@/config/shipyardSprites';

/** Sheet frames of a capital ship. Each part has one bit in the hit mask. */
export const PART = { core: 0, drive: 1, battery: 2 } as const;
const { width: W, height: H } = CAPITAL_HULL;

/** Half the width of a hull in model units, and the stretch a phone must keep on screen. */
const HALF = 44;
const VITAL = 28;

export function capitalScale(style: BossStyle, width: number, height: number) {
  const { scale, capital } = fleetCatalog.fittings[style];
  if (capital) {
    // A phone crops the wing tips instead of shrinking the ship.
    const vital = (width * 0.74) / (VITAL * 2);
    return Math.min(6.4, vital, (capital.span * height * 16) / 9 / (HALF * 2));
  }
  const span = style === 'gemini' ? 0.28 : 0.42;
  return Math.max(1, Math.min(scale * 1.16, (width * span) / 88, height / 245));
}

/** How close the centre may come to an edge of the combat width. */
export function capitalReach(size: number, width: number, inset: number) {
  return Math.min(HALF * size, Math.max(VITAL * size, (width - inset) / 2 - 24));
}

/** The part under a point in model units, or null where a shot flies through. */
export function partAt(mask: Uint8Array, x: number, y: number, lost: { drive: boolean; battery: boolean }) {
  const column = Math.floor(x + W / 2);
  const row = Math.floor(y + H / 2);
  if (column < 0 || row < 0 || column >= W || row >= H) return null;
  const bits = mask[row * W + column];
  if (bits & (1 << PART.core)) return PART.core;
  if (bits & (1 << PART.drive) && !lost.drive) return PART.drive;
  if (bits & (1 << PART.battery) && !lost.battery) return PART.battery;
  return null;
}

/** Hulls drawn in one piece carry their wings either side of a core 20 model units wide. */
export const partBeside = (offset: number) =>
  Math.abs(offset) <= 10 ? PART.core : offset < 0 ? PART.drive : PART.battery;

const masks = new WeakMap<Phaser.Textures.Texture, Uint8Array>();

/** What can be hit is what is drawn: one cell per model unit, read from the sheet once. */
export function hullMask(texture: Phaser.Textures.Texture) {
  const known = masks.get(texture);
  if (known) return known;
  const image = texture.source[0]?.image as CanvasImageSource | undefined;
  if (!image || typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = W * 3;
  canvas.height = H;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) return null;
  context.drawImage(image, 0, 0, W * 3, H);
  const { data } = context.getImageData(0, 0, W * 3, H);
  const mask = new Uint8Array(W * H);
  for (let i = 0; i < W * 3 * H; i++) {
    const column = i % (W * 3);
    if (data[i * 4 + 3] > 110) mask[Math.floor(i / (W * 3)) * W + (column % W)] |= 1 << Math.floor(column / W);
  }
  masks.set(texture, mask);
  return mask;
}

/** Turn a wing about its joint. The three frames share one centre. */
export function poseWing(
  wing: Phaser.GameObjects.Image,
  { x, y, scale, rotation }: { x: number; y: number; scale: number; rotation: number },
  [jx, jy]: readonly [number, number],
  fold: number
) {
  const turn = (angle: number) => {
    const c = Math.cos(angle) * scale;
    const s = Math.sin(angle) * scale;
    return [jx * c - jy * s, jx * s + jy * c];
  };
  const [ax, ay] = turn(rotation);
  const [bx, by] = turn(rotation + fold);
  return wing
    .setPosition(x + ax - bx, y + ay - by)
    .setRotation(rotation + fold)
    .setScale(scale);
}
