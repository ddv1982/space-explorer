import Phaser from 'phaser';
import { NEON_TEXT, neonLabelStyle } from '../../ui/neonTheme';
import { withCanvasTexture } from '../../utils/generatedTexture';
import { getCombatBounds } from '../../utils/layout';

function destroyTweenTargets(_tween: Phaser.Tweens.Tween, targets: unknown[]): void {
  for (const target of targets) {
    if (target instanceof Phaser.GameObjects.GameObject) {
      target.destroy();
    }
  }
}

const SPAWN_WARNING_KEY = 'spawn-warning';
const SPAWN_WARNING_SIZE = 28;
const SPAWN_WARNING_Y = 30;
const SHIP_LABEL_FONT_SIZE = 16;
const SHIP_LABEL_OFFSET = 34;
const MAX_POOLED_LABELS = 12;

/** Keeps text clear of the status bar and the screen edges. */
const HUD_CLEARANCE = 132;
const EDGE_MARGIN = 34;
const FLOAT_DEPTH = 50;
const INK_STROKE = '#06101c';

function traceTriangle(context: CanvasRenderingContext2D, center: number, halfWidth: number, halfHeight: number): void {
  context.beginPath();
  context.moveTo(center - halfWidth, center - halfHeight);
  context.lineTo(center + halfWidth, center - halfHeight);
  context.lineTo(center, center + halfHeight);
  context.closePath();
}

/** Neon hazard chevron pointing down: wide glow pass, dark body, bright core outline, hot tip. */
function paintSpawnWarning(context: CanvasRenderingContext2D, size: number): void {
  const center = size / 2;
  traceTriangle(context, center, 7, 7);
  context.lineWidth = 4;
  context.strokeStyle = 'rgba(255,117,111,0.2)';
  context.stroke();
  traceTriangle(context, center, 6, 6);
  context.fillStyle = 'rgba(61,10,10,0.9)';
  context.fill();
  context.lineWidth = 1.5;
  context.strokeStyle = 'rgba(255,117,111,0.95)';
  context.stroke();
  traceTriangle(context, center, 2.5, 3);
  context.fillStyle = 'rgba(255,215,212,0.9)';
  context.fill();
}

function ensureSpawnWarningTexture(scene: Phaser.Scene): void {
  withCanvasTexture(scene, SPAWN_WARNING_KEY, SPAWN_WARNING_SIZE, SPAWN_WARNING_SIZE, paintSpawnWarning, 2);
}

// Fade in over the first tenth, hold steady, then fade out over the last third.
function popupAlpha(progress: number): number {
  return Math.min(1, progress * 10, (1 - progress) * 3);
}

interface PooledWarning {
  sprite: Phaser.GameObjects.Image;
  elapsed: number;
  active: boolean;
}

type PopupSprite = Phaser.GameObjects.Image | Phaser.GameObjects.Text;
interface Popup<T extends PopupSprite> {
  sprite: T;
  duration: number;
  elapsed: number;
  active: boolean;
}

interface PooledLabel extends Popup<Phaser.GameObjects.Text> {
  lastLabel: string;
  lastColor: string;
}

function updatePopups(entries: Popup<PopupSprite>[], delta: number) {
  for (const entry of entries) {
    if (!entry.active) continue;
    entry.elapsed += delta;
    if (entry.elapsed >= entry.duration) {
      entry.active = false;
      entry.sprite.setVisible(false);
    } else {
      const alpha = popupAlpha(entry.elapsed / entry.duration);
      if (alpha !== entry.sprite.alpha) entry.sprite.setAlpha(alpha);
    }
  }
}

const sceneOverlayPools = new WeakMap<Phaser.Scene, OverlayPool>();

/**
 * Reuses warning chevrons, score popups, and ship callout labels on gameplay delta instead of
 * creating and destroying GameObjects and Tweens on every kill, pickup, or wave callout.
 */
export class OverlayPool {
  private readonly warnings: PooledWarning[] = [];
  private readonly scores: Popup<Phaser.GameObjects.Image>[] = [];
  private readonly labels: PooledLabel[] = [];
  private readonly scoreTextures = new Map<number, Phaser.Textures.Texture>();
  private warningReady = false;

  constructor(private readonly scene: Phaser.Scene) {
    sceneOverlayPools.set(scene, this);
  }

  spawnWarning(x: number): void {
    if (!this.warningReady) {
      ensureSpawnWarningTexture(this.scene);
      this.warningReady = true;
    }
    let slot = this.warnings.find((entry) => !entry.active);
    if (!slot) {
      const sprite = this.scene.add.image(x, SPAWN_WARNING_Y, SPAWN_WARNING_KEY).setDepth(150);
      slot = { sprite, elapsed: 0, active: false };
      this.warnings.push(slot);
    }
    slot.active = true;
    slot.elapsed = 0;
    slot.sprite.setPosition(x, SPAWN_WARNING_Y).setAlpha(1).setVisible(true);
  }

  spawnScore(x: number, y: number, score: number): void {
    const look = scorePopupLook(score);
    let texture = this.scoreTextures.get(score);
    if (!texture) {
      texture = this.scene.add.text(0, 0, `+${score}`, labelStyle(look)).setVisible(false).texture;
      this.scoreTextures.set(score, texture);
    }
    const viewport = getCombatBounds(this.scene);
    const startX = Math.min(Math.max(x, viewport.left + EDGE_MARGIN), viewport.right - EDGE_MARGIN);
    const startY = Math.max(y, viewport.top + HUD_CLEARANCE);

    let slot = this.scores.find((entry) => !entry.active);
    if (!slot) {
      const sprite = this.scene.add.image(startX, startY, texture).setOrigin(0.5).setDepth(FLOAT_DEPTH);
      slot = { sprite, duration: look.duration, elapsed: 0, active: false };
      this.scores.push(slot);
    } else if (slot.sprite.texture !== texture) {
      slot.sprite.setTexture(texture.key);
    }
    slot.active = true;
    slot.elapsed = 0;
    slot.duration = look.duration;
    slot.sprite.setPosition(startX, startY).setAlpha(0).setVisible(true);
  }

  spawnLabel(x: number, y: number, label: string, color: string, duration = 900): void {
    const viewport = getCombatBounds(this.scene);
    const top = viewport.top + HUD_CLEARANCE;

    // Prefer an inactive slot that already holds the exact same rendered glyph texture.
    let slot =
      this.labels.find((entry) => !entry.active && entry.lastLabel === label && entry.lastColor === color) ??
      this.labels.find((entry) => !entry.active);

    if (!slot) {
      if (this.labels.length < MAX_POOLED_LABELS) {
        const text = this.scene.add
          .text(x, y, label, labelStyle({ fontSize: SHIP_LABEL_FONT_SIZE, color, duration }))
          .setOrigin(0.5)
          .setDepth(FLOAT_DEPTH);
        slot = {
          sprite: text,
          lastLabel: label,
          lastColor: color,
          duration,
          elapsed: 0,
          active: false,
        };
        this.labels.push(slot);
      } else {
        // Recycle the oldest active callout if an extreme burst exceeds the pool cap.
        slot = this.labels.reduce((oldest, entry) => (entry.elapsed > oldest.elapsed ? entry : oldest));
      }
    }

    if (slot.lastLabel !== label) {
      if (slot.lastColor !== color) {
        // Assign colour before setText so Canvas2D redraws and uploads only once when text also changes.
        slot.sprite.style.color = color;
        slot.lastColor = color;
      }
      slot.sprite.setText(label);
      slot.lastLabel = label;
    } else if (slot.lastColor !== color) {
      // Phaser's setText skips updateText() when the string is unchanged, so call setColor() to redraw.
      slot.sprite.setColor(color);
      slot.lastColor = color;
    }

    const half = Math.min(viewport.width / 2, slot.sprite.width / 2 + 6);
    const clampedX = Math.min(viewport.right - half, Math.max(viewport.left + half, x));
    // A Magnet can collect several items on one frame. Assign a free line once,
    // leaving earlier messages where the player started reading them.
    const spacing = SHIP_LABEL_FONT_SIZE + 8;
    const below = Math.max(top, y + SHIP_LABEL_OFFSET);
    let line = y - SHIP_LABEL_OFFSET;
    if (line < top) line = below;
    while (
      this.labels.some(
        (other) =>
          other !== slot &&
          other.active &&
          Math.abs(other.sprite.y - line) < spacing &&
          Math.abs(other.sprite.x - clampedX) < half + other.sprite.width / 2
      )
    ) {
      // Stack above the hull first, then below it if the HUD is in the way.
      const next = line < y ? line - spacing : line + spacing;
      if (next > viewport.bottom - spacing) break;
      line = next < top ? below : next;
    }
    slot.active = true;
    slot.elapsed = 0;
    slot.duration = duration;
    slot.sprite.setPosition(clampedX, line).setAlpha(0).setVisible(true);
  }

  reframe(scaleX: number) {
    for (const entry of this.warnings) if (entry.active) entry.sprite.x *= scaleX;
  }

  update(delta: number): void {
    if (!Number.isFinite(delta) || delta <= 0) return;

    for (let i = 0; i < this.warnings.length; i += 1) {
      const entry = this.warnings[i]!;
      if (!entry.active) continue;
      entry.elapsed += delta;
      if (entry.elapsed >= 600) {
        entry.active = false;
        entry.sprite.setVisible(false);
        continue;
      }
      const inv = 1 - entry.elapsed / 600;
      entry.sprite.setAlpha(inv * inv * inv);
    }

    updatePopups(this.scores, delta);
    updatePopups(this.labels, delta);
  }

  destroy(): void {
    if (sceneOverlayPools.get(this.scene) === this) sceneOverlayPools.delete(this.scene);
    for (const entry of this.warnings) entry.sprite.destroy();
    for (const entry of this.scores) entry.sprite.destroy();
    for (const entry of this.labels) entry.sprite.destroy();
    this.warnings.length = 0;
    this.scores.length = 0;
    this.labels.length = 0;
    this.scoreTextures.clear();
  }
}

interface LabelLook {
  fontSize: number;
  color: string;
  duration: number;
}

/** Bigger awards (heavy hulls, chain multipliers, bosses) read bigger, brighter and for longer. */
function scorePopupLook(score: number): LabelLook {
  if (score >= 1000) return { fontSize: 28, color: '#fff3cf', duration: 1100 };
  if (score >= 300) return { fontSize: 22, color: '#ffe09a', duration: 950 };
  return { fontSize: 17, color: NEON_TEXT.gold, duration: 800 };
}

function labelStyle(look: LabelLook) {
  return {
    ...neonLabelStyle(look.fontSize, look.color, 1),
    stroke: INK_STROKE,
    strokeThickness: Math.max(4, Math.round(look.fontSize * 0.23)),
  };
}

function fadeLabel(scene: Phaser.Scene, x: number, y: number, value: string, look: LabelLook, rowOffset = 0): void {
  const viewport = getCombatBounds(scene);
  const startY = Math.max(y, viewport.top + HUD_CLEARANCE) + rowOffset;
  const text = scene.add.text(x, startY, value, labelStyle(look)).setOrigin(0.5).setDepth(FLOAT_DEPTH);
  const half = Math.min(viewport.width / 2, text.width / 2 + 6);
  text.x = Math.min(viewport.right - half, Math.max(viewport.left + half, x));

  text.alpha = 0;
  scene.tweens.add({
    targets: text,
    alpha: 1,
    duration: look.duration,
    ease: popupAlpha,
    onComplete: destroyTweenTargets,
  });
}

/** The bonus for killing a boss under par, labelled so it reads apart from the kill's own score. */
export function createFastKillPopup(scene: Phaser.Scene, x: number, y: number, bonus: number): void {
  // Offset after clamping so both labels stay separate when the boss is near the HUD.
  fadeLabel(scene, x, y, `FAST KILL +${bonus}`, scorePopupLook(bonus), 38);
}

/** Short label above the ship: a pickup in its own colour, or the gun just swapped in. */
export function createShipLabel(
  scene: Phaser.Scene,
  x: number,
  y: number,
  label: string,
  color: string,
  duration = 900
): void {
  const pool = sceneOverlayPools.get(scene);
  if (pool) {
    pool.spawnLabel(x, y, label, color, duration);
    return;
  }
  fadeLabel(scene, x, y - SHIP_LABEL_OFFSET, label, {
    fontSize: SHIP_LABEL_FONT_SIZE,
    color,
    duration,
  });
}
