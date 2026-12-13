import type Phaser from 'phaser';
import { NEON, NEON_FONT, NEON_TEXT, neonLabelStyle, neonReadoutStyle } from '../../scenes/shared/neonUiTheme';
import { getVisualQualityProfile } from '../../config/visualQuality';
import { SPECIAL_GUN_CHARGE } from '../../config/shipSystems';
import { mixColor } from '../../utils/colorUtils';
import { withCanvasFrameStrip, withCanvasTexture } from '../../utils/generatedTexture';
import { scaleUiGlowAlpha } from '../../utils/renderingCompat';
import {
  BOSS_BAR_HEIGHT,
  GUN_CHARGE_BAR_HEIGHT,
  HULL_CELL_HEIGHT,
  RESERVE_ICON_HEIGHT,
  SURGE_BAR_HEIGHT,
  type HudLayoutMetrics,
} from './statusBarLayout';

const HUD_CHROME_TEXTURE = 'hud-chrome';
const HUD_DIGITS_TEXTURE = 'hud-digits';
const SCORE_DIGIT_COUNT = 8;
const SCORE_DIGIT_ADVANCE = 14.5;

const DIGIT_CELL_W = 18;
const DIGIT_CELL_H = 30;
const TRACK_COLOR = 0x0b1a2b;
const TRACK_ALPHA = 0.78;
const SLANT = 4;
const HULL_CELL_GAP = 3;
const MAX_HULL_CELLS = 12;
const MAX_RESERVE_ICONS = 8;
const MAX_SHIELD_PIPS = 8;
const SURGE_COLOR = 0xb792ff;
const HULL_CRITICAL = 0xff5a55;
const HULL_READOUT_WIDTH = 86;
const SHIELD_PIP_STEP = 13;

type DigitFrame = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9';

/** Paints the shared HUD sprite atlas (2x density) and monospace score digits once per game. */
function ensureHudTextures(scene: Phaser.Scene): void {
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

export interface HudSpritePool {
  plateLeft: Phaser.GameObjects.Image;
  accentLeft: Phaser.GameObjects.Image;
  plateRight: Phaser.GameObjects.Image;
  accentRight: Phaser.GameObjects.Image;
  surgeTrack: Phaser.GameObjects.Image;
  surgeFill: Phaser.GameObjects.Image;
  gunTrack: Phaser.GameObjects.Image;
  gunTick: Phaser.GameObjects.Image;
  gunFill: Phaser.GameObjects.Image;
  progressTrack: Phaser.GameObjects.Image;
  progressTicks: Phaser.GameObjects.Image[];
  progressFill: Phaser.GameObjects.Image;
  progressHighlight: Phaser.GameObjects.Image;
  progressGlow: Phaser.GameObjects.Image;
  progressMarker: Phaser.GameObjects.Image;
  hullTracks: Phaser.GameObjects.Image[];
  hullFills: Phaser.GameObjects.Image[];
  shieldPips: Phaser.GameObjects.Image[];
  reserveIcons: Phaser.GameObjects.Image[];
  chainBg: Phaser.GameObjects.Image;
  chainTop: Phaser.GameObjects.Image;
  chainBottom: Phaser.GameObjects.Image;
  bossTrack: Phaser.GameObjects.Image;
  bossFill: Phaser.GameObjects.Image;
  bossQuarters: Phaser.GameObjects.Image[];
  scoreDigits: Phaser.GameObjects.Image[];
}

function createHudSpritePool(scene: Phaser.Scene, baseDepth: number, labelDepth: number): HudSpritePool {
  ensureHudTextures(scene);
  const quad = (frame: string, depth = baseDepth, ox = 0, oy = 0) =>
    scene.add.image(0, 0, HUD_CHROME_TEXTURE, frame).setOrigin(ox, oy).setDepth(depth).setScrollFactor(0);
  const digit = () =>
    scene.add.image(0, 0, HUD_DIGITS_TEXTURE, '0').setOrigin(0.5, 0).setDepth(labelDepth).setScrollFactor(0);

  return {
    plateLeft: quad('white', baseDepth - 1),
    accentLeft: quad('white', baseDepth - 1),
    plateRight: quad('white', baseDepth - 1),
    accentRight: quad('white', baseDepth - 1),
    surgeTrack: quad('white', baseDepth - 1),
    surgeFill: quad('white', baseDepth),
    gunTrack: quad('white', baseDepth - 1).setVisible(false),
    gunTick: quad('white', baseDepth - 1).setVisible(false),
    gunFill: quad('white', baseDepth).setVisible(false),
    progressTrack: quad('white', baseDepth - 1),
    progressTicks: Array.from({ length: 11 }, () => quad('white', baseDepth - 1)),
    progressFill: quad('white', baseDepth),
    progressHighlight: quad('white', baseDepth),
    progressGlow: quad('glow', baseDepth, 0.5, 0.5),
    progressMarker: quad('diamond', baseDepth, 0.5, 0.5),
    hullTracks: Array.from({ length: MAX_HULL_CELLS }, () => quad('flat', baseDepth)),
    hullFills: Array.from({ length: MAX_HULL_CELLS }, () => quad('lit', baseDepth)),
    shieldPips: Array.from({ length: MAX_SHIELD_PIPS }, () => quad('shield', baseDepth, 0.5, 0).setVisible(false)),
    reserveIcons: Array.from({ length: MAX_RESERVE_ICONS }, () => quad('reserve', baseDepth, 0.5, 0).setVisible(false)),
    chainBg: quad('white', baseDepth).setVisible(false),
    chainTop: quad('white', baseDepth).setVisible(false),
    chainBottom: quad('white', baseDepth).setVisible(false),
    bossTrack: quad('white', baseDepth).setVisible(false),
    bossFill: quad('white', baseDepth).setVisible(false),
    bossQuarters: Array.from({ length: 3 }, () => quad('white', baseDepth).setVisible(false)),
    scoreDigits: Array.from({ length: SCORE_DIGIT_COUNT }, digit),
  };
}

function hullColor(ratio: number): number {
  return ratio > 0.5 ? NEON.cyan : ratio > 0.25 ? NEON.amber : HULL_CRITICAL;
}

function layoutHudSprites(
  pool: HudSpritePool,
  layout: HudLayoutMetrics,
  accentColor: number,
  showPlates: boolean,
  showGunTrack: boolean
): void {
  const clusterTop = layout.hullLabelY - 5;
  const hullClusterHeight = layout.hullClusterBottom + 6 - clusterTop;
  const scoreClusterWidth = layout.compact ? 126 : 148;
  const scoreClusterBottom = layout.compact ? layout.levelY + 19 : layout.scoreY + 31;

  pool.plateLeft
    .setVisible(showPlates)
    .setPosition(layout.hullX - 9, clusterTop)
    .setDisplaySize(layout.hullWidth + 18, hullClusterHeight)
    .setTint(NEON.panel)
    .setAlpha(0.36);
  pool.accentLeft
    .setVisible(showPlates)
    .setPosition(layout.hullX - 9, clusterTop)
    .setDisplaySize(2, hullClusterHeight)
    .setTint(accentColor)
    .setAlpha(0.85);
  pool.plateRight
    .setVisible(showPlates)
    .setPosition(layout.scoreRight + 9 - scoreClusterWidth, clusterTop)
    .setDisplaySize(scoreClusterWidth, scoreClusterBottom - clusterTop)
    .setTint(NEON.panel)
    .setAlpha(0.36);
  pool.accentRight
    .setVisible(showPlates)
    .setPosition(layout.scoreRight + 7, clusterTop)
    .setDisplaySize(2, scoreClusterBottom - clusterTop)
    .setTint(accentColor)
    .setAlpha(0.85);

  pool.surgeTrack
    .setPosition(layout.hullX, layout.surgeY)
    .setDisplaySize(layout.hullWidth, SURGE_BAR_HEIGHT)
    .setTint(TRACK_COLOR)
    .setAlpha(TRACK_ALPHA);

  const gunY = layout.gunY + 2;
  pool.gunTrack
    .setVisible(showGunTrack)
    .setPosition(layout.gunBarX, gunY)
    .setDisplaySize(layout.gunBarWidth, GUN_CHARGE_BAR_HEIGHT)
    .setTint(TRACK_COLOR)
    .setAlpha(TRACK_ALPHA);
  pool.gunTick
    .setVisible(showGunTrack)
    .setPosition(layout.gunBarX + layout.gunBarWidth * SPECIAL_GUN_CHARGE.minToLeaveLance + SLANT / 2, gunY - 2)
    .setDisplaySize(1, GUN_CHARGE_BAR_HEIGHT + 4)
    .setTint(NEON.cyan)
    .setAlpha(0.55);

  pool.progressTrack
    .setPosition(layout.progressX, layout.progressY)
    .setDisplaySize(layout.progressWidth, layout.progressHeight)
    .setTint(TRACK_COLOR)
    .setAlpha(TRACK_ALPHA);
  for (let i = 0; i < pool.progressTicks.length; i += 1) {
    const tickX = layout.progressX + (layout.progressWidth - 1) * (i / 10);
    pool.progressTicks[i]!.setPosition(tickX, layout.progressY - 2)
      .setDisplaySize(1, layout.progressHeight + 4)
      .setTint(accentColor)
      .setAlpha(0.4);
  }

  // Position 8 right-aligned monospace score digits
  const digitScale = layout.compact ? 22 / 24 : 1;
  const step = SCORE_DIGIT_ADVANCE * digitScale;
  const rightX = layout.scoreRight - step * 0.5;
  for (let i = 0; i < SCORE_DIGIT_COUNT; i += 1) {
    const fromRight = SCORE_DIGIT_COUNT - 1 - i;
    pool.scoreDigits[i]!.setScale(digitScale).setPosition(rightX - fromRight * step, layout.scoreY - 1);
  }
}

export function updateScoreDigits(pool: HudSpritePool, score: number): void {
  let value = Math.max(0, Math.floor(score));
  for (let i = SCORE_DIGIT_COUNT - 1; i >= 0; i -= 1) {
    const d = String(value % 10);
    value = Math.floor(value / 10);
    const sprite = pool.scoreDigits[i]!;
    if (sprite.frame.name !== d) sprite.setFrame(d);
  }
}

export function updateHullSprites(
  pool: HudSpritePool,
  hp: number | null,
  maxHp: number | null,
  layout: HudLayoutMetrics
): void {
  const valid = hp !== null && maxHp !== null && maxHp > 0;
  const cellCount = valid ? Math.min(Math.ceil(maxHp), MAX_HULL_CELLS) : 0;
  const ratio = valid ? Math.max(0, Math.min(1, hp / maxHp)) : 0;
  const litCells = ratio * cellCount;
  const cellWidth = cellCount > 0 ? (layout.hullWidth - SLANT - HULL_CELL_GAP * (cellCount - 1)) / cellCount : 0;
  const color = hullColor(ratio);

  for (let i = 0; i < MAX_HULL_CELLS; i += 1) {
    const track = pool.hullTracks[i]!;
    const fill = pool.hullFills[i]!;
    if (i >= cellCount) {
      track.setVisible(false);
      fill.setVisible(false);
      continue;
    }
    const x = layout.hullX + i * (cellWidth + HULL_CELL_GAP);
    track
      .setVisible(true)
      .setPosition(x, layout.hullCellsY)
      .setDisplaySize(cellWidth + SLANT, HULL_CELL_HEIGHT)
      .setTint(TRACK_COLOR)
      .setAlpha(TRACK_ALPHA);
    const lit = Math.max(0, Math.min(1, litCells - i));
    if (lit > 0) {
      fill
        .setVisible(true)
        .setPosition(x, layout.hullCellsY)
        .setDisplaySize(cellWidth * lit + SLANT, HULL_CELL_HEIGHT)
        .setTint(color)
        .setAlpha(1);
    } else {
      fill.setVisible(false);
    }
  }
}

export function updateShieldSprites(pool: HudSpritePool, shields: number, layout: HudLayoutMetrics): void {
  const count = Math.min(Math.max(0, shields), MAX_SHIELD_PIPS);
  const room = layout.hullWidth - HULL_READOUT_WIDTH - 10;
  const step = count > 1 ? Math.min(SHIELD_PIP_STEP, room / (count - 1)) : SHIELD_PIP_STEP;
  for (let i = 0; i < MAX_SHIELD_PIPS; i += 1) {
    const pip = pool.shieldPips[i]!;
    if (i >= count) {
      pip.setVisible(false);
      continue;
    }
    const slotFromRight = count - 1 - i;
    const centerX = layout.hullX + layout.hullWidth - 5 - slotFromRight * step;
    pip
      .setVisible(true)
      .setPosition(centerX, layout.hullLabelY + 1)
      .setAlpha(0.95);
  }
}

export function updateReserveSprites(pool: HudSpritePool, lives: number, layout: HudLayoutMetrics): void {
  const count = Math.min(Math.max(0, lives), MAX_RESERVE_ICONS);
  for (let i = 0; i < MAX_RESERVE_ICONS; i += 1) {
    const icon = pool.reserveIcons[i]!;
    if (i >= count) {
      icon.setVisible(false);
      continue;
    }
    icon
      .setVisible(true)
      .setPosition(layout.reserveIconsX + 5 + i * 14, layout.reserveY - 1)
      .setAlpha(0.95);
  }
}

export function updateSurgeSprites(pool: HudSpritePool, ratio: number | null, layout: HudLayoutMetrics): void {
  if (ratio === null || ratio <= 0) {
    pool.surgeFill.setVisible(false);
    return;
  }
  const charged = ratio >= 1;
  const width = (layout.hullWidth - SLANT) * Math.min(1, ratio);
  pool.surgeFill
    .setVisible(true)
    .setPosition(layout.hullX, layout.surgeY)
    .setDisplaySize(width + SLANT, SURGE_BAR_HEIGHT)
    .setTint(charged ? mixColor(SURGE_COLOR, 0xffffff, 0.55) : SURGE_COLOR)
    .setAlpha(1);
}

export function updateGunChargeSprites(
  pool: HudSpritePool,
  visible: boolean,
  charge: number,
  draining: boolean,
  layout: HudLayoutMetrics
): void {
  if (!visible || charge <= 0) {
    pool.gunFill.setVisible(false);
    return;
  }
  const width = layout.gunBarWidth * Math.min(1, charge);
  const y = layout.gunY + 2;
  const color = draining ? NEON.amber : charge >= 1 ? mixColor(NEON.cyan, 0xffffff, 0.45) : NEON.cyan;
  pool.gunFill
    .setVisible(true)
    .setPosition(layout.gunBarX, y)
    .setDisplaySize(width, GUN_CHARGE_BAR_HEIGHT)
    .setTint(color)
    .setAlpha(!draining && charge < SPECIAL_GUN_CHARGE.minToLeaveLance ? 0.45 : 1);
}

export function updateProgressSprites(
  pool: HudSpritePool,
  progress: number | null,
  color: number,
  layout: HudLayoutMetrics
): void {
  if (progress === null) {
    pool.progressFill.setVisible(false);
    pool.progressHighlight.setVisible(false);
    pool.progressGlow.setVisible(false);
    pool.progressMarker.setVisible(false);
    return;
  }
  const fillWidth = Math.max(0.01, layout.progressWidth * progress);
  const { progressX: x, progressY: y, progressHeight: height } = layout;
  pool.progressFill.setVisible(true).setPosition(x, y).setDisplaySize(fillWidth, height).setTint(color).setAlpha(0.95);
  pool.progressHighlight
    .setVisible(true)
    .setPosition(x, y)
    .setDisplaySize(fillWidth, 1)
    .setTint(mixColor(color, 0xffffff, 0.45))
    .setAlpha(0.7);
  const markerX = x + layout.progressWidth * progress;
  const markerY = y + height / 2;
  pool.progressGlow.setVisible(true).setPosition(markerX, markerY).setTint(color).setAlpha(scaleUiGlowAlpha(0.3));
  pool.progressMarker.setVisible(true).setPosition(markerX, markerY).setAlpha(1);
}

export function updateChainSprites(
  pool: HudSpritePool,
  bounds: { x: number; y: number; width: number; height: number } | null,
  color: number
): void {
  if (!bounds) {
    pool.chainBg.setVisible(false);
    pool.chainTop.setVisible(false);
    pool.chainBottom.setVisible(false);
    return;
  }
  const x = bounds.x - 8;
  const y = bounds.y - 2;
  const w = bounds.width + 14 + SLANT;
  const h = bounds.height + 4;
  pool.chainBg
    .setVisible(true)
    .setPosition(x, y)
    .setDisplaySize(w, h)
    .setTint(mixColor(NEON.panel, color, 0.2))
    .setAlpha(0.82);
  pool.chainTop
    .setVisible(true)
    .setPosition(x + SLANT, y)
    .setDisplaySize(w - SLANT, 1)
    .setTint(color)
    .setAlpha(0.75);
  pool.chainBottom
    .setVisible(true)
    .setPosition(x, y + h - 1)
    .setDisplaySize(w - SLANT, 1)
    .setTint(color)
    .setAlpha(0.75);
}

const SWAP_HINT_TEXT = 'Q  SPECIAL GUN';
/** Room the announcement title keeps around its letters so the glow is never clipped. */
export const ANNOUNCEMENT_GLOW_PADDING = 18;
/** Dark outline that keeps HUD text legible over bright scenery and explosions. */
const OUTLINE = { stroke: '#030a14', strokeThickness: 3 } as const;
const LABEL_DEPTH = 102;

export interface HudWidgets {
  sprites: HudSpritePool;
  hullLabel: Phaser.GameObjects.Text;
  hpText: Phaser.GameObjects.Text;
  reserveLabel: Phaser.GameObjects.Text;
  gunName: Phaser.GameObjects.Text;
  gunHint: Phaser.GameObjects.Text;
  scoreLabel: Phaser.GameObjects.Text;
  sectorText: Phaser.GameObjects.Text;
  levelText: Phaser.GameObjects.Text;
  bossNameText: Phaser.GameObjects.Text;
  announcementRule: Phaser.GameObjects.Graphics;
  announcementText: Phaser.GameObjects.Text;
  chainText: Phaser.GameObjects.Text;
}

export function createHudWidgets({
  scene,
  labelColor,
  sectorColor,
}: {
  scene: Phaser.Scene;
  labelColor: string;
  sectorColor: string;
}): HudWidgets {
  const label = (text: string, style: Phaser.Types.GameObjects.Text.TextStyle): Phaser.GameObjects.Text =>
    scene.add
      .text(0, 0, text, { ...style, ...OUTLINE })
      .setDepth(LABEL_DEPTH)
      .setScrollFactor(0);

  const sprites = createHudSpritePool(scene, 100, LABEL_DEPTH);
  const hullLabel = label('HULL', neonLabelStyle(12, labelColor));
  const hpText = label('', neonReadoutStyle(12, NEON_TEXT.primary));
  const reserveLabel = label('RES', neonLabelStyle(11, labelColor));
  const gunName = label('', neonLabelStyle(11, NEON_TEXT.cyan)).setVisible(false);
  const gunHint = label(SWAP_HINT_TEXT, neonLabelStyle(11, NEON_TEXT.gold)).setVisible(false);
  const scoreLabel = label('SCORE', neonLabelStyle(11, NEON_TEXT.gold)).setOrigin(1, 0);
  const sectorText = label('', neonLabelStyle(11, sectorColor));
  const levelText = label('', neonLabelStyle(13, NEON_TEXT.primary, 0.6)).setOrigin(1, 0);

  const bossNameText = scene.add
    .text(0, 0, 'BOSS', {
      fontSize: '13px',
      color: '#ffb1ac',
      fontFamily: NEON_FONT.display,
      fontStyle: 'bold',
      letterSpacing: 3,
      stroke: '#14040a',
      strokeThickness: 3,
    })
    .setOrigin(0.5)
    .setDepth(LABEL_DEPTH)
    .setScrollFactor(0)
    .setVisible(false);

  const announcementRule = scene.add.graphics().setDepth(200).setScrollFactor(0).setAlpha(0).setVisible(false);
  const announcementText = scene.add
    .text(0, 0, '', {
      fontSize: '30px',
      color: NEON_TEXT.title,
      fontFamily: NEON_FONT.display,
      fontStyle: 'bold',
      letterSpacing: 2,
      padding: { x: ANNOUNCEMENT_GLOW_PADDING, y: ANNOUNCEMENT_GLOW_PADDING },
      stroke: '#030a14',
      strokeThickness: 4,
    })
    .setOrigin(0.5)
    .setDepth(201)
    .setScrollFactor(0)
    .setAlpha(0)
    .setVisible(false);

  const chainText = scene.add
    .text(0, 0, '', {
      fontSize: '12px',
      color: NEON_TEXT.gold,
      fontFamily: NEON_FONT.display,
      fontStyle: 'bold',
      letterSpacing: 1,
    })
    .setDepth(LABEL_DEPTH)
    .setScrollFactor(0)
    .setVisible(false);

  return {
    sprites,
    hullLabel,
    hpText,
    reserveLabel,
    gunName,
    gunHint,
    scoreLabel,
    sectorText,
    levelText,
    bossNameText,
    announcementRule,
    announcementText,
    chainText,
  };
}

export function relayoutHudWidgets(
  widgets: HudWidgets,
  layout: HudLayoutMetrics,
  accentColor: number,
  showGunTrack: boolean
): void {
  layoutHudSprites(widgets.sprites, layout, accentColor, getVisualQualityProfile().menuAtmosphere >= 2, showGunTrack);

  widgets.hullLabel.setPosition(layout.hullX, layout.hullLabelY);
  widgets.hpText.setPosition(layout.hullX + 42, layout.hullLabelY);
  widgets.reserveLabel.setPosition(layout.hullX, layout.reserveY - 3);
  widgets.gunName.setPosition(layout.hullX, layout.gunY - 3);
  widgets.gunHint.setPosition(layout.gunHintX, layout.gunY - 3);
  widgets.scoreLabel.setPosition(layout.scoreRight, layout.scoreLabelY).setVisible(!layout.compact);
  widgets.sectorText.setOrigin(layout.sectorOriginX, 0).setPosition(layout.sectorX, layout.sectorY);
  widgets.levelText.setPosition(layout.levelX, layout.levelY);
  widgets.chainText.setOrigin(layout.chainOriginX, 0).setPosition(layout.chainX, layout.chainY);
  widgets.bossNameText.setPosition(layout.centerX, layout.bossNameY);
  widgets.announcementText.setFontSize(layout.compact ? 22 : 30);
}

export function updateBossBarSprites(
  pool: HudSpritePool,
  visible: boolean,
  hp: number | null,
  maxHp: number | null,
  layout: HudLayoutMetrics
): void {
  if (!visible) {
    pool.bossTrack.setVisible(false);
    pool.bossFill.setVisible(false);
    for (const q of pool.bossQuarters) q.setVisible(false);
    return;
  }
  const { bossBarX: x, bossBarY: y, bossBarWidth } = layout;
  const width = bossBarWidth - SLANT;
  pool.bossTrack
    .setVisible(true)
    .setPosition(x, y)
    .setDisplaySize(bossBarWidth, BOSS_BAR_HEIGHT)
    .setTint(0x260c14)
    .setAlpha(0.86);

  const valid = hp !== null && maxHp !== null && maxHp > 0;
  const ratio = valid ? Math.max(0, Math.min(1, hp / maxHp)) : 0;
  const color = ratio > 0.5 ? 0xff4d5e : ratio > 0.25 ? 0xff8a3c : NEON.gold;
  if (ratio > 0) {
    pool.bossFill
      .setVisible(true)
      .setPosition(x, y)
      .setDisplaySize(width * ratio + SLANT, BOSS_BAR_HEIGHT)
      .setTint(color)
      .setAlpha(1);
  } else {
    pool.bossFill.setVisible(false);
  }
  for (let i = 0; i < 3; i += 1) {
    pool.bossQuarters[i]!.setVisible(valid)
      .setPosition(x + SLANT / 2 + (width * (i + 1)) / 4, y + 1)
      .setDisplaySize(1.5, BOSS_BAR_HEIGHT - 2)
      .setTint(0x12040a)
      .setAlpha(0.7);
  }
}
