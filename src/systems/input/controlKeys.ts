import type Phaser from 'phaser';
import { NEON } from '../../scenes/shared/neonUiTheme';
import { scaleUiGlowAlpha } from '../../utils/renderingCompat';
import { withCanvasFrameStrip, withCanvasTexture } from '../../utils/generatedTexture';
import { SPECIAL_GUN_CHARGE } from '../../config/shipSystems';

const CONTROLS_DEPTH = 1000;
export const PAUSE_BUTTON_SIZE = 44;
const SWAP_HINT_RING_OUTSET = 6;
const KEY_CELL = 56;
const KEYS_TEXTURE = 'control-keys';
const HINT_RING_TEXTURE = 'control-swap-hint-ring';

type KeyFrame = 'pause' | 'pauseActive' | 'swap' | 'swapActive' | 'swapDim' | 'swapDrain' | 'swapDrainActive' | 'bar';

export interface ControlKey {
  sprite: Phaser.GameObjects.Image;
  hitArea: Phaser.GameObjects.Zone;
}

export interface SwapControlKey extends ControlKey {
  barBg: Phaser.GameObjects.Image;
  barFill: Phaser.GameObjects.Image;
}

function rgba(hex: number, alpha: number): string {
  return `rgba(${(hex >> 16) & 255},${(hex >> 8) & 255},${hex & 255},${alpha})`;
}

function traceAngledRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, c: number): void {
  ctx.beginPath();
  ctx.moveTo(x + c, y);
  ctx.lineTo(x + w, y);
  ctx.lineTo(x + w, y + h - c);
  ctx.lineTo(x + w - c, y + h);
  ctx.lineTo(x, y + h);
  ctx.lineTo(x, y + c);
  ctx.closePath();
}

function paintKeyFrame(ctx: CanvasRenderingContext2D, active: boolean, alpha: number, edge: number = NEON.cyan): void {
  const cx = KEY_CELL / 2;
  const half = PAUSE_BUTTON_SIZE / 2;
  traceAngledRect(ctx, cx - half - 2, cx - half - 2, PAUSE_BUTTON_SIZE + 4, PAUSE_BUTTON_SIZE + 4, 12);
  ctx.lineWidth = 3;
  ctx.strokeStyle = rgba(edge, scaleUiGlowAlpha(active ? 0.3 : 0.1) * alpha);
  ctx.stroke();

  traceAngledRect(ctx, cx - half, cx - half, PAUSE_BUTTON_SIZE, PAUSE_BUTTON_SIZE, 11);
  ctx.fillStyle = rgba(active ? NEON.cyan : NEON.panel, active ? 0.95 : 0.7);
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = rgba(active ? NEON.cyanBright : edge, (active ? 1 : 0.75) * alpha);
  ctx.stroke();
}

function paintPauseGlyph(ctx: CanvasRenderingContext2D, active: boolean): void {
  const cx = KEY_CELL / 2;
  ctx.fillStyle = rgba(active ? NEON.ink : 0xe8f9ff, 1);
  ctx.fillRect(cx - 7, cx - 8, 4.5, 16);
  ctx.fillRect(cx + 2.5, cx - 8, 4.5, 16);
}

function paintSwapGlyph(ctx: CanvasRenderingContext2D, active: boolean, ready: boolean): void {
  const cx = KEY_CELL / 2;
  ctx.fillStyle = rgba(active ? NEON.ink : 0xe8f9ff, ready ? 1 : 0.45);
  ctx.fillRect(cx - 9, cx - 6, 12, 3);
  ctx.beginPath();
  ctx.moveTo(cx + 3, cx - 10);
  ctx.lineTo(cx + 3, cx + 1);
  ctx.lineTo(cx + 10, cx - 4.5);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(cx - 3, cx + 3, 12, 3);
  ctx.beginPath();
  ctx.moveTo(cx - 3, cx - 1);
  ctx.lineTo(cx - 3, cx + 10);
  ctx.lineTo(cx - 10, cx + 4.5);
  ctx.closePath();
  ctx.fill();
}

function ensureKeyTextures(scene: Phaser.Scene): void {
  withCanvasFrameStrip<KeyFrame>(
    scene,
    KEYS_TEXTURE,
    KEY_CELL,
    KEY_CELL,
    {
      pause: (ctx) => {
        paintKeyFrame(ctx, false, 1);
        paintPauseGlyph(ctx, false);
      },
      pauseActive: (ctx) => {
        paintKeyFrame(ctx, true, 1);
        paintPauseGlyph(ctx, true);
      },
      swap: (ctx) => {
        paintKeyFrame(ctx, false, 1, NEON.cyan);
        paintSwapGlyph(ctx, false, true);
      },
      swapActive: (ctx) => {
        paintKeyFrame(ctx, true, 1, NEON.cyan);
        paintSwapGlyph(ctx, true, true);
      },
      swapDim: (ctx) => {
        paintKeyFrame(ctx, false, 0.55, NEON.cyan);
        paintSwapGlyph(ctx, false, false);
      },
      swapDrain: (ctx) => {
        paintKeyFrame(ctx, false, 1, NEON.amber);
        paintSwapGlyph(ctx, false, true);
      },
      swapDrainActive: (ctx) => {
        paintKeyFrame(ctx, true, 1, NEON.amber);
        paintSwapGlyph(ctx, true, true);
      },
      bar: (ctx) => {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, KEY_CELL, KEY_CELL);
      },
    },
    2
  );
  const ringSize = PAUSE_BUTTON_SIZE + SWAP_HINT_RING_OUTSET * 2 + 12;
  withCanvasTexture(
    scene,
    HINT_RING_TEXTURE,
    ringSize,
    ringSize,
    (ctx, w, h) => {
      const size = PAUSE_BUTTON_SIZE + SWAP_HINT_RING_OUTSET * 2;
      const left = (w - size) / 2;
      const top = (h - size) / 2;
      traceAngledRect(ctx, left, top, size, size, 14);
      ctx.lineWidth = 6;
      ctx.strokeStyle = rgba(NEON.cyan, scaleUiGlowAlpha(0.3));
      ctx.stroke();
      ctx.lineWidth = 2;
      ctx.strokeStyle = rgba(NEON.cyanBright, 0.95);
      ctx.stroke();
    },
    2
  );
}

export function createControlKey(scene: Phaser.Scene): ControlKey {
  ensureKeyTextures(scene);
  return {
    sprite: scene.add.image(0, 0, KEYS_TEXTURE, 'pause').setDepth(CONTROLS_DEPTH).setScrollFactor(0),
    hitArea: scene.add
      .zone(0, 0, PAUSE_BUTTON_SIZE, PAUSE_BUTTON_SIZE)
      .setOrigin(0.5)
      .setDepth(CONTROLS_DEPTH + 2)
      .setScrollFactor(0)
      .setInteractive({ useHandCursor: true }),
  };
}

export function createSwapControlKey(scene: Phaser.Scene): SwapControlKey {
  const base = createControlKey(scene);
  base.sprite.setFrame('swap');
  return {
    ...base,
    barBg: scene.add.image(0, 0, KEYS_TEXTURE, 'bar').setOrigin(0, 0).setDepth(CONTROLS_DEPTH).setScrollFactor(0),
    barFill: scene.add.image(0, 0, KEYS_TEXTURE, 'bar').setOrigin(0, 0).setDepth(CONTROLS_DEPTH).setScrollFactor(0),
  };
}

export function createSwapHintRing(scene: Phaser.Scene): Phaser.GameObjects.Image {
  ensureKeyTextures(scene);
  return scene.add.image(0, 0, HINT_RING_TEXTURE).setDepth(CONTROLS_DEPTH).setScrollFactor(0);
}

export function drawPause(key: ControlKey, x: number, y: number, active: boolean): void {
  key.sprite.setPosition(x, y).setFrame(active ? 'pauseActive' : 'pause');
  key.hitArea.setPosition(x, y);
}

export function drawSwap(
  key: SwapControlKey,
  x: number,
  y: number,
  active: boolean,
  charge: number,
  draining: boolean
): void {
  const ready = draining || charge >= SPECIAL_GUN_CHARGE.minToLeaveLance;
  const frame: KeyFrame = draining
    ? active
      ? 'swapDrainActive'
      : 'swapDrain'
    : active
      ? 'swapActive'
      : ready
        ? 'swap'
        : 'swapDim';
  const half = PAUSE_BUTTON_SIZE / 2;
  const barWidth = PAUSE_BUTTON_SIZE - 20;
  const barX = x - barWidth / 2;
  const barY = y + half - 8;
  const barColor = draining ? NEON.amber : NEON.cyanBright;

  key.sprite.setPosition(x, y).setFrame(frame);
  key.barBg.setPosition(barX, barY).setDisplaySize(barWidth, 3).setTint(barColor).setAlpha(0.25);
  key.barFill
    .setPosition(barX, barY)
    .setDisplaySize(Math.max(0.01, barWidth * charge), 3)
    .setTint(barColor)
    .setAlpha(charge > 0 ? 0.95 : 0);
  key.hitArea.setPosition(x, y);
}

export function setControlKeyVisible(
  key: ControlKey | SwapControlKey | null,
  visible: boolean,
  interactive: boolean
): void {
  if (!key) return;
  key.sprite.setVisible(visible);
  if ('barBg' in key) {
    key.barBg.setVisible(visible);
    key.barFill.setVisible(visible);
  }
  key.hitArea.setVisible(visible);
  if (key.hitArea.input) key.hitArea.input.enabled = interactive;
}
