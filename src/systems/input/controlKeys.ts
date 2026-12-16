import type Phaser from 'phaser';
import { NEON } from '../../ui/neonTheme';
import { withCanvasFrameStrip } from '../../utils/generatedTexture';
import { SPECIAL_GUN_CHARGE } from '../../config/shipSystems';

const CONTROLS_DEPTH = 1000;
export const PAUSE_BUTTON_SIZE = 44;
const KEY_CELL = 56;
const KEYS_TEXTURE = 'control-keys';

type KeyFrame =
  'pause' | 'pauseActive' | 'swap' | 'swapActive' | 'swapDim' | 'swapDrain' | 'swapDrainActive' | 'bar' | 'hint';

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

function paintKeyFrame(ctx: CanvasRenderingContext2D, active: boolean, draining = false) {
  const inset = (KEY_CELL - PAUSE_BUTTON_SIZE) / 2;
  traceAngledRect(ctx, inset + 0.5, inset + 0.5, PAUSE_BUTTON_SIZE - 1, PAUSE_BUTTON_SIZE - 1, 10);
  ctx.fillStyle = rgba(active ? (draining ? NEON.amber : NEON.cyan) : NEON.glass, 0.95);
  ctx.fill();
  ctx.strokeStyle = rgba(active ? (draining ? NEON.gold : NEON.cyanBright) : NEON.keyEdge, 1);
  ctx.stroke();
}

function paintPauseGlyph(ctx: CanvasRenderingContext2D, active: boolean): void {
  const cx = KEY_CELL / 2;
  ctx.fillStyle = rgba(active ? NEON.ink : NEON.keyLabel, 1);
  ctx.fillRect(cx - 7, cx - 8, 4.5, 16);
  ctx.fillRect(cx + 2.5, cx - 8, 4.5, 16);
}

function paintSwapGlyph(ctx: CanvasRenderingContext2D, active: boolean, ready: boolean): void {
  const cx = KEY_CELL / 2;
  ctx.fillStyle = rgba(active ? NEON.ink : NEON.keyLabel, ready ? 1 : 0.45);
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
        paintKeyFrame(ctx, false);
        paintPauseGlyph(ctx, false);
      },
      pauseActive: (ctx) => {
        paintKeyFrame(ctx, true);
        paintPauseGlyph(ctx, true);
      },
      swap: (ctx) => {
        paintKeyFrame(ctx, false);
        paintSwapGlyph(ctx, false, true);
      },
      swapActive: (ctx) => {
        paintKeyFrame(ctx, true);
        paintSwapGlyph(ctx, true, true);
      },
      swapDim: (ctx) => {
        paintKeyFrame(ctx, false);
        paintSwapGlyph(ctx, false, false);
      },
      swapDrain: (ctx) => {
        paintKeyFrame(ctx, false, true);
        paintSwapGlyph(ctx, false, true);
      },
      swapDrainActive: (ctx) => {
        paintKeyFrame(ctx, true, true);
        paintSwapGlyph(ctx, true, true);
      },
      hint: (ctx) => {
        const c = KEY_CELL / 2;
        ctx.fillStyle = rgba(NEON.cyanBright, 1);
        ctx.beginPath();
        ctx.moveTo(c - 4, c - 6);
        ctx.lineTo(c + 3, c);
        ctx.lineTo(c - 4, c + 6);
        ctx.closePath();
        ctx.fill();
      },
      bar: (ctx) => {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, KEY_CELL, KEY_CELL);
      },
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

export function createSwapHintArrow(scene: Phaser.Scene): Phaser.GameObjects.Image {
  ensureKeyTextures(scene);
  return scene.add.image(0, 0, KEYS_TEXTURE, 'hint').setDepth(CONTROLS_DEPTH).setScrollFactor(0);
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
