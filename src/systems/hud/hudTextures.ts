import type Phaser from 'phaser';
import { NEON_FONT, NEON_TEXT } from '../../scenes/shared/neonUiTheme';
import { withCanvasFrameStrip, withCanvasTexture } from '../../utils/generatedTexture';
import { RESERVE_ICON_HEIGHT } from './statusBarLayout';

export const HUD_CHROME_TEXTURE = 'hud-chrome';
export const HUD_DIGITS_TEXTURE = 'hud-digits';
const DIGIT_CELL_W = 18;
const DIGIT_CELL_H = 30;
type DigitFrame = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9';

/** Paints the shared HUD sprite atlas (2x density) and monospace score digits once per game. */
export function ensureHudTextures(scene: Phaser.Scene): void {
  if (!scene.textures.exists(HUD_CHROME_TEXTURE)) {
    const density = 2;
    withCanvasTexture(
      scene,
      HUD_CHROME_TEXTURE,
      128,
      64,
      (ctx) => {
        // (2,2, 8x8) solid white pixel for stretched bars, plates and ticks
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(1, 1, 10, 10);

        // (16,2, 24x12) slanted lit cell/segment (white top highlight + neutral lower body)
        const sx = 16;
        const sy = 2;
        const sw = 24;
        const sh = 12;
        ctx.beginPath();
        ctx.moveTo(sx + 4, sy);
        ctx.lineTo(sx + sw, sy);
        ctx.lineTo(sx + sw - 4, sy + sh);
        ctx.lineTo(sx, sy + sh);
        ctx.closePath();
        ctx.fillStyle = '#dcdcdc';
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(sx + 4, sy);
        ctx.lineTo(sx + sw, sy);
        ctx.lineTo(sx + sw - 2.2, sy + sh * 0.55);
        ctx.lineTo(sx + 1.8, sy + sh * 0.55);
        ctx.closePath();
        ctx.fillStyle = '#ffffff';
        ctx.fill();

        // (48,2, 24x12) slanted flat track
        const tx = 48;
        ctx.beginPath();
        ctx.moveTo(tx + 4, sy);
        ctx.lineTo(tx + sw, sy);
        ctx.lineTo(tx + sw - 4, sy + sh);
        ctx.lineTo(tx, sy + sh);
        ctx.closePath();
        ctx.fillStyle = '#ffffff';
        ctx.fill();

        // (80,2, 12x13) shield crest
        const px = 86;
        const py = 3;
        ctx.fillStyle = '#63a4ff';
        ctx.beginPath();
        ctx.moveTo(px - 5, py);
        ctx.lineTo(px + 5, py);
        ctx.lineTo(px + 5, py + 6);
        ctx.lineTo(px, py + 11);
        ctx.lineTo(px - 5, py + 6);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = 'rgba(205,232,255,0.92)';
        ctx.fillRect(px - 3, py + 2, 6, 2);

        // (98,2, 12x12) reserve ship silhouette
        const rx = 104;
        const ry = 3;
        ctx.fillStyle = '#7ff3ff';
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx + 5, ry + RESERVE_ICON_HEIGHT);
        ctx.lineTo(rx, ry + RESERVE_ICON_HEIGHT - 3);
        ctx.lineTo(rx - 5, ry + RESERVE_ICON_HEIGHT);
        ctx.closePath();
        ctx.fill();

        // (2,20, 14x14) progress rail diamond marker
        const dx = 9;
        const dy = 27;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(dx, dy - 4);
        ctx.lineTo(dx + 4, dy);
        ctx.lineTo(dx, dy + 4);
        ctx.lineTo(dx - 4, dy);
        ctx.closePath();
        ctx.fill();

        // (20,20, 14x14) soft marker halo
        const gx = 27;
        const gy = 27;
        const grad = ctx.createRadialGradient(gx, gy, 0, gx, gy, 6);
        grad.addColorStop(0, 'rgba(255,255,255,1)');
        grad.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = grad;
        ctx.fillRect(gx - 6, gy - 6, 12, 12);
      },
      density
    );
    const tex = scene.textures.get(HUD_CHROME_TEXTURE);
    const add = (name: string, x: number, y: number, w: number, h: number) => {
      const f = tex.add(name, 0, x * density, y * density, w * density, h * density);
      f?.setTrim(w, h, 0, 0, w, h);
    };
    add('white', 2, 2, 8, 8);
    add('lit', 16, 2, 24, 12);
    add('flat', 48, 2, 24, 12);
    add('shield', 80, 2, 12, 13);
    add('reserve', 98, 2, 12, 12);
    add('diamond', 2, 20, 14, 14);
    add('glow', 20, 20, 14, 14);
  }

  if (!scene.textures.exists(HUD_DIGITS_TEXTURE)) {
    const frames = {} as Record<DigitFrame, (ctx: CanvasRenderingContext2D, w: number, h: number) => void>;
    for (let d = 0; d <= 9; d += 1) {
      const label = String(d) as DigitFrame;
      frames[label] = (ctx, w, h) => {
        ctx.font = `bold 24px ${NEON_FONT.mono}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineJoin = 'round';
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#030a14';
        ctx.strokeText(label, w / 2, h / 2 + 1);
        ctx.fillStyle = NEON_TEXT.primary;
        ctx.fillText(label, w / 2, h / 2 + 1);
      };
    }
    withCanvasFrameStrip<DigitFrame>(scene, HUD_DIGITS_TEXTURE, DIGIT_CELL_W, DIGIT_CELL_H, frames, 2);
  }
}
