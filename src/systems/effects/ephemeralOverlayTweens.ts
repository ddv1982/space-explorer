import Phaser from 'phaser';
import { NEON_TEXT, neonLabelStyle } from '../../scenes/shared/neonUiTheme';
import { prefersReducedMotion } from '../../utils/device';
import { withCanvasTexture } from '../../utils/generatedTexture';
import { getViewportBounds } from '../../utils/layout';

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

/**
 * Reuses warning chevrons and score-popup sprites on gameplay delta instead of creating and
 * destroying Images and Tweens on every kill or wave warning.
 */
export class OverlayPool {
  private readonly warnings: PooledWarning[] = [];
  private readonly scores: PooledScore[] = [];
  private readonly scoreTextures = new Map<number, Phaser.Textures.Texture>();
  private warningReady = false;

  constructor(private readonly scene: Phaser.Scene) {}

  spawnWarning(x: number): void {
    if (!this.warningReady) {
      withCanvasTexture(this.scene, SPAWN_WARNING_KEY, SPAWN_WARNING_SIZE, SPAWN_WARNING_SIZE, paintSpawnWarning, 2);
      this.warningReady = true;
    }
    let slot = this.warnings.find((entry) => !entry.active);
    if (!slot) {
      const sprite = this.scene.add.image(x, SPAWN_WARNING_Y, SPAWN_WARNING_KEY).setDepth(150).setScrollFactor(0);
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
    const viewport = getViewportBounds(this.scene);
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
  }

  destroy(): void {
    for (const entry of this.warnings) entry.sprite.destroy();
    for (const entry of this.scores) entry.sprite.destroy();
    this.warnings.length = 0;
    this.scores.length = 0;
    this.scoreTextures.clear();
  }
}

/** Keeps floating text clear of the status bar and the screen edges for its whole flight. */
const HUD_CLEARANCE = 132;
const EDGE_MARGIN = 34;
const FLOAT_DEPTH = 50;
const INK_STROKE = '#06101c';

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
  value: string | Phaser.Textures.Texture,
  look: FloatingLabelLook,
  rowOffset = 0
): void {
  const viewport = getViewportBounds(scene);
  const startX = Math.min(Math.max(x, viewport.left + EDGE_MARGIN), viewport.right - EDGE_MARGIN);
  const startY = Math.max(y, viewport.top + HUD_CLEARANCE) + rowOffset;
  const text =
    typeof value === 'string'
      ? scene.add.text(startX, startY, value, labelStyle(look))
      : scene.add.image(startX, startY, value);
  text.setOrigin(0.5).setDepth(FLOAT_DEPTH);
  if (typeof value === 'string') {
    const half = Math.min(viewport.width / 2, text.width / 2 + 6);
    text.x = Math.min(viewport.right - half, Math.max(viewport.left + half, x));
  }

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
export function createShipLabel(scene: Phaser.Scene, x: number, y: number, label: string, color: string): void {
  floatLabel(scene, x, y - 34, label, { fontSize: 16, color, rise: 34, duration: 900 });
}
