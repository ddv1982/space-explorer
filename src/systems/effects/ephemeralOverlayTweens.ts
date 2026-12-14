import Phaser from 'phaser';
import { NEON_TEXT, neonLabelStyle } from '../../ui/neonTheme';
import { prefersReducedMotion } from '../../utils/device';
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
const SHIP_LABEL_RISE = 34;
const MAX_POOLED_LABELS = 12;

/** Keeps floating text clear of the status bar and the screen edges for its whole flight. */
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

function backOut(t: number): number {
  const s = 1.70158;
  const u = t - 1;
  return u * u * ((s + 1) * u + s) + 1;
}

interface PooledWarning {
  sprite: Phaser.GameObjects.Image;
  elapsed: number;
  active: boolean;
}

interface PooledScore {
  sprite: Phaser.GameObjects.Image;
  startY: number;
  rise: number;
  duration: number;
  elapsed: number;
  animateScale: boolean;
  active: boolean;
}

interface PooledLabel {
  text: Phaser.GameObjects.Text;
  lastLabel: string;
  lastColor: string;
  startY: number;
  duration: number;
  elapsed: number;
  animateScale: boolean;
  active: boolean;
}

const sceneOverlayPools = new WeakMap<Phaser.Scene, OverlayPool>();

/**
 * Reuses warning chevrons, score popups, and ship callout labels on gameplay delta instead of
 * creating and destroying GameObjects and Tweens on every kill, pickup, or wave callout.
 */
export class OverlayPool {
  private readonly warnings: PooledWarning[] = [];
  private readonly scores: PooledScore[] = [];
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
    const animateScale = !prefersReducedMotion();

    let slot = this.scores.find((entry) => !entry.active);
    if (!slot) {
      const sprite = this.scene.add.image(startX, startY, texture).setOrigin(0.5).setDepth(FLOAT_DEPTH);
      slot = { sprite, startY, rise: look.rise, duration: look.duration, elapsed: 0, animateScale, active: false };
      this.scores.push(slot);
    } else if (slot.sprite.texture !== texture) {
      slot.sprite.setTexture(texture.key);
    }
    slot.active = true;
    slot.elapsed = 0;
    slot.startY = startY;
    slot.rise = look.rise;
    slot.duration = look.duration;
    slot.animateScale = animateScale;
    slot.sprite
      .setPosition(startX, startY)
      .setAlpha(1)
      .setScale(animateScale ? 0.55 : 1)
      .setVisible(true);
  }

  spawnLabel(x: number, y: number, label: string, color: string, duration = 900): void {
    const viewport = getCombatBounds(this.scene);
    const startY = Math.max(y - SHIP_LABEL_RISE, viewport.top + HUD_CLEARANCE);
    const animateScale = !prefersReducedMotion();

    // Prefer an inactive slot that already holds the exact same rendered glyph texture.
    let slot =
      this.labels.find((entry) => !entry.active && entry.lastLabel === label && entry.lastColor === color) ??
      this.labels.find((entry) => !entry.active);

    if (!slot) {
      if (this.labels.length < MAX_POOLED_LABELS) {
        const text = this.scene.add
          .text(
            x,
            startY,
            label,
            labelStyle({ fontSize: SHIP_LABEL_FONT_SIZE, color, rise: SHIP_LABEL_RISE, duration })
          )
          .setOrigin(0.5)
          .setDepth(FLOAT_DEPTH);
        slot = {
          text,
          lastLabel: label,
          lastColor: color,
          startY,
          duration,
          elapsed: 0,
          animateScale,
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
        slot.text.style.color = color;
        slot.lastColor = color;
      }
      slot.text.setText(label);
      slot.lastLabel = label;
    } else if (slot.lastColor !== color) {
      // Phaser's setText skips updateText() when the string is unchanged, so call setColor() to redraw.
      slot.text.setColor(color);
      slot.lastColor = color;
    }

    const half = Math.min(viewport.width / 2, slot.text.width / 2 + 6);
    const clampedX = Math.min(viewport.right - half, Math.max(viewport.left + half, x));
    slot.active = true;
    slot.elapsed = 0;
    slot.startY = startY;
    slot.duration = duration;
    slot.animateScale = animateScale;
    slot.text
      .setPosition(clampedX, startY)
      .setAlpha(1)
      .setScale(animateScale ? 0.55 : 1)
      .setVisible(true);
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

    for (let i = 0; i < this.scores.length; i += 1) {
      const entry = this.scores[i]!;
      if (!entry.active) continue;
      entry.elapsed += delta;
      if (entry.elapsed >= entry.duration) {
        entry.active = false;
        entry.sprite.setVisible(false);
        continue;
      }
      const p = entry.elapsed / entry.duration;
      const eased = p * p * p;
      entry.sprite.setY(entry.startY - entry.rise * eased).setAlpha(1 - eased);
      if (entry.animateScale) {
        const s = entry.elapsed >= 170 ? 1 : 0.55 + 0.45 * backOut(entry.elapsed / 170);
        entry.sprite.setScale(s);
      }
    }

    for (let i = 0; i < this.labels.length; i += 1) {
      const entry = this.labels[i]!;
      if (!entry.active) continue;
      entry.elapsed += delta;
      if (entry.elapsed >= entry.duration) {
        entry.active = false;
        entry.text.setVisible(false);
        continue;
      }
      const p = entry.elapsed / entry.duration;
      const eased = p * p * p;
      entry.text.setY(entry.startY - SHIP_LABEL_RISE * eased).setAlpha(1 - eased);
      if (entry.animateScale) {
        const s = entry.elapsed >= 170 ? 1 : 0.55 + 0.45 * backOut(entry.elapsed / 170);
        entry.text.setScale(s);
      }
    }
  }

  destroy(): void {
    if (sceneOverlayPools.get(this.scene) === this) sceneOverlayPools.delete(this.scene);
    for (const entry of this.warnings) entry.sprite.destroy();
    for (const entry of this.scores) entry.sprite.destroy();
    for (const entry of this.labels) entry.text.destroy();
    this.warnings.length = 0;
    this.scores.length = 0;
    this.labels.length = 0;
    this.scoreTextures.clear();
  }
}

interface FloatingLabelLook {
  fontSize: number;
  color: string;
  rise: number;
  duration: number;
}

/** Bigger awards (heavy hulls, chain multipliers, bosses) read bigger, brighter and for longer. */
function scorePopupLook(score: number): FloatingLabelLook {
  if (score >= 1000) return { fontSize: 28, color: '#fff3cf', rise: 54, duration: 1100 };
  if (score >= 300) return { fontSize: 22, color: '#ffe09a', rise: 46, duration: 950 };
  return { fontSize: 17, color: NEON_TEXT.gold, rise: 38, duration: 800 };
}

function labelStyle(look: FloatingLabelLook) {
  return {
    ...neonLabelStyle(look.fontSize, look.color, 1),
    stroke: INK_STROKE,
    strokeThickness: Math.max(4, Math.round(look.fontSize * 0.23)),
  };
}

function floatLabel(
  scene: Phaser.Scene,
  x: number,
  y: number,
  value: string,
  look: FloatingLabelLook,
  rowOffset = 0
): void {
  const viewport = getCombatBounds(scene);
  const startY = Math.max(y, viewport.top + HUD_CLEARANCE) + rowOffset;
  const text = scene.add.text(x, startY, value, labelStyle(look)).setOrigin(0.5).setDepth(FLOAT_DEPTH);
  const half = Math.min(viewport.width / 2, text.width / 2 + 6);
  text.x = Math.min(viewport.right - half, Math.max(viewport.left + half, x));

  if (!prefersReducedMotion()) {
    text.setScale(0.55);
    scene.tweens.add({ targets: text, scale: 1, duration: 170, ease: 'Back.easeOut' });
  }

  scene.tweens.add({
    targets: text,
    y: startY - look.rise,
    alpha: { from: 1, to: 0 },
    duration: look.duration,
    ease: 'Cubic.easeIn',
    onComplete: destroyTweenTargets,
  });
}

/** The bonus for killing a boss under par, labelled so it reads apart from the kill's own score. */
export function createFastKillPopup(scene: Phaser.Scene, x: number, y: number, bonus: number): void {
  // Offset after clamping so both labels stay separate when the boss is near the HUD.
  floatLabel(scene, x, y, `FAST KILL +${bonus}`, scorePopupLook(bonus), 38);
}

/** Short tracked label lifted off the ship: a pickup in its own colour, or the gun just swapped in. */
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
  floatLabel(scene, x, y - SHIP_LABEL_RISE, label, {
    fontSize: SHIP_LABEL_FONT_SIZE,
    color,
    rise: SHIP_LABEL_RISE,
    duration,
  });
}
