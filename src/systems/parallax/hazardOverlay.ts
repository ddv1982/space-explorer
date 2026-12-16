import Phaser from 'phaser';
import type { ScriptedHazardConfig } from '../../config/LevelsConfig';
import { mixColor } from '../../utils/colorUtils';
import { getFrameDampingAlpha } from '../../utils/frameDamping';

const ENERGY_STORM_RATIOS = [0.18, 0.48, 0.78] as const;
const DEBRIS_SURGE_RATIOS = [0.12, 0.28, 0.72, 0.88] as const;
const MINEFIELD_RATIOS = [0.15, 0.24, 0.76, 0.85] as const;

interface HazardIntensities {
  energyStorm: number;
  gravityWell: number;
  nebulaAmbush: number;
  ringCrossfire: number;
  debrisSurge: number;
  minefield: number;
}

// Other hazards, such as wormholes, supply their own visuals.
const OVERLAY_CHANNELS: Partial<Record<ScriptedHazardConfig['type'], keyof HazardIntensities>> = {
  'energy-storm': 'energyStorm',
  'gravity-well': 'gravityWell',
  'nebula-ambush': 'nebulaAmbush',
  'ring-crossfire': 'ringCrossfire',
  'debris-surge': 'debrisSurge',
  minefield: 'minefield',
};

function getHazardIntensities(activeHazards: ScriptedHazardConfig[]): HazardIntensities | null {
  let intensities: HazardIntensities | null = null;
  for (const hazard of activeHazards) {
    const channel = OVERLAY_CHANNELS[hazard.type];
    const intensity = hazard.intensity ?? 0.5;
    if (!channel || intensity <= 0) continue;
    intensities ??= { energyStorm: 0, gravityWell: 0, nebulaAmbush: 0, ringCrossfire: 0, debrisSurge: 0, minefield: 0 };
    intensities[channel] = Math.min(1.8, intensities[channel] + intensity);
  }
  return intensities;
}

interface HazardOverlayGraphics {
  lineStyle(lineWidth: number, color: number, alpha?: number): void;
  lineBetween(x1: number, y1: number, x2: number, y2: number): void;
  strokeEllipse(x: number, y: number, width: number, height: number): void;
  fillStyle(color: number, alpha?: number): void;
  fillEllipse(x: number, y: number, width: number, height: number): void;
  beginPath(): void;
  arc(x: number, y: number, radius: number, startAngle: number, endAngle: number): void;
  strokePath(): void;
  fillCircle(x: number, y: number, radius: number): void;
}

function strokeCrossfireArcs(overlay: HazardOverlayGraphics, width: number, height: number): void {
  overlay.beginPath();
  overlay.arc(width * 0.16, height * 0.26, width * 0.16, -0.35, 0.55);
  overlay.strokePath();
  overlay.beginPath();
  overlay.arc(width * 0.84, height * 0.26, width * 0.16, 2.59, 3.49);
  overlay.strokePath();
}

function strokeDebrisSurge(overlay: HazardOverlayGraphics, width: number, height: number): void {
  for (const ratio of DEBRIS_SURGE_RATIOS) {
    const x = width * ratio;
    overlay.lineBetween(x - 20, height * 0.18, x + 18, height * 0.34);
  }
}

function drawHazardOverlayPrimitives(
  overlay: HazardOverlayGraphics,
  input: HazardIntensities & { width: number; height: number; time: number; accentColor: number; overlayAlpha: number }
): void {
  const {
    width,
    height,
    time,
    accentColor,
    overlayAlpha,
    energyStorm,
    gravityWell,
    nebulaAmbush,
    ringCrossfire,
    debrisSurge,
    minefield,
  } = input;

  if (energyStorm > 0) {
    const stormAlpha = overlayAlpha * 0.45 * energyStorm;
    const coreColor = mixColor(accentColor, 0xffffff, 0.45);
    for (const ratio of ENERGY_STORM_RATIOS) {
      const x = width * ratio;
      const pulse = (Math.sin(time * 0.01 + ratio * 10) + 1) / 2;
      const alpha = stormAlpha * (0.35 + pulse * 0.45);
      const endX = x + Math.sin(time * 0.004 + ratio) * 12;
      overlay.lineStyle(8, accentColor, alpha * 0.28);
      overlay.lineBetween(x, 0, endX, height * 0.34);
      overlay.lineStyle(2, coreColor, alpha);
      overlay.lineBetween(x, 0, endX, height * 0.34);
    }
  }

  if (gravityWell > 0) {
    const ringAlpha = overlayAlpha * 0.32 * gravityWell;
    const cx = width * 0.5 + Math.sin(time * 0.001) * 24;
    const cy = height * 0.24;
    overlay.lineStyle(7, accentColor, ringAlpha * 0.25);
    overlay.strokeEllipse(cx, cy, width * 0.18, height * 0.11);
    overlay.lineStyle(2, mixColor(accentColor, 0xffffff, 0.3), ringAlpha);
    overlay.strokeEllipse(cx, cy, width * 0.18, height * 0.11);
    overlay.lineStyle(5, accentColor, ringAlpha * 0.18);
    overlay.strokeEllipse(cx, cy, width * 0.26, height * 0.15);
    overlay.lineStyle(1.2, mixColor(accentColor, 0xffffff, 0.48), ringAlpha * 0.75);
    overlay.strokeEllipse(cx, cy, width * 0.26, height * 0.15);
  }

  if (nebulaAmbush > 0) {
    const fogAlpha = overlayAlpha * 0.2 * nebulaAmbush;
    overlay.fillStyle(accentColor, fogAlpha * 0.45);
    overlay.fillEllipse(width * 0.08, height * 0.45, width * 0.22, height * 0.56);
    overlay.fillEllipse(width * 0.92, height * 0.42, width * 0.24, height * 0.5);
    overlay.fillStyle(mixColor(accentColor, 0xffffff, 0.22), fogAlpha);
    overlay.fillEllipse(width * 0.08, height * 0.45, width * 0.18, height * 0.52);
    overlay.fillEllipse(width * 0.92, height * 0.42, width * 0.2, height * 0.46);
  }

  if (ringCrossfire > 0) {
    overlay.lineStyle(12, accentColor, overlayAlpha * 0.14);
    strokeCrossfireArcs(overlay, width, height);
    overlay.lineStyle(6, accentColor, overlayAlpha * 0.28);
    strokeCrossfireArcs(overlay, width, height);
    overlay.lineStyle(2, mixColor(accentColor, 0xffffff, 0.62), overlayAlpha * 0.95);
    strokeCrossfireArcs(overlay, width, height);
  }

  if (debrisSurge > 0) {
    const streakAlpha = overlayAlpha * 1.4;
    overlay.lineStyle(11, accentColor, streakAlpha * 0.18);
    strokeDebrisSurge(overlay, width, height);
    overlay.lineStyle(6, accentColor, streakAlpha * 0.42);
    strokeDebrisSurge(overlay, width, height);
    overlay.lineStyle(2.25, mixColor(0x9aabba, 0xffffff, 0.6), streakAlpha);
    strokeDebrisSurge(overlay, width, height);
  }

  if (minefield > 0) {
    const mineAlpha = overlayAlpha * 0.18 * minefield;
    const haloColor = mixColor(accentColor, 0xffaa55, 0.35);
    const coreColor = mixColor(accentColor, 0xffe4b8, 0.5);
    for (const ratio of MINEFIELD_RATIOS) {
      const x1 = width * ratio;
      const y1 = height * 0.62;
      const x2 = width * (ratio + 0.02);
      const y2 = height * 0.68;
      overlay.fillStyle(haloColor, mineAlpha * 0.42);
      overlay.fillCircle(x1, y1, 6);
      overlay.fillCircle(x2, y2, 4.8);
      overlay.fillStyle(coreColor, mineAlpha);
      overlay.fillCircle(x1, y1, 2);
      overlay.fillCircle(x2, y2, 1.6);
    }
  }
}

interface HazardOverlayRuntimeUpdateInput {
  overlay: Phaser.GameObjects.Graphics | null;
  width: number;
  height: number;
  time: number;
  delta: number;
  accentColor: number;
  overlayAlpha: number;
  targetOverlayAlpha: number;
  activeHazards: ScriptedHazardConfig[];
}

// Each section owns an immutable hazard list. Keep static drawing commands
// until its bounds or palette change. Pulsing storms and wells still animate.
const staticArt = new WeakMap<
  Phaser.GameObjects.Graphics,
  Pick<HazardOverlayRuntimeUpdateInput, 'width' | 'height' | 'activeHazards' | 'accentColor' | 'overlayAlpha'>
>();
export function updateHazardOverlay(input: HazardOverlayRuntimeUpdateInput): number {
  const { overlay, width, height, time, delta, accentColor, overlayAlpha, targetOverlayAlpha, activeHazards } = input;

  if (!overlay) {
    return overlayAlpha;
  }

  const nextOverlayAlpha = Phaser.Math.Linear(overlayAlpha, targetOverlayAlpha, getFrameDampingAlpha(0.12, delta));

  const previous = staticArt.get(overlay);
  if (
    previous &&
    overlay.visible &&
    nextOverlayAlpha > 0.005 &&
    nextOverlayAlpha <= previous.overlayAlpha &&
    previous.activeHazards === activeHazards &&
    previous.width === width &&
    previous.height === height &&
    previous.accentColor === accentColor
  ) {
    overlay.setAlpha(nextOverlayAlpha / previous.overlayAlpha);
    return nextOverlayAlpha;
  }
  if (previous) staticArt.delete(overlay);
  const intensities = nextOverlayAlpha > 0.005 ? getHazardIntensities(activeHazards) : null;
  if (!intensities) {
    if (overlay.visible) {
      overlay.clear();
      overlay.setVisible(false);
    }
    return nextOverlayAlpha;
  }

  const fixed = !intensities.energyStorm && !intensities.gravityWell;
  // Use the maximum overlay alpha so every component stays below 1.0.
  const opacity = fixed ? Math.max(0.25, nextOverlayAlpha) : nextOverlayAlpha;
  if (fixed) staticArt.set(overlay, { width, height, accentColor, activeHazards, overlayAlpha: opacity });
  overlay.setAlpha(nextOverlayAlpha / opacity);
  overlay.setVisible(true);
  overlay.clear();

  drawHazardOverlayPrimitives(overlay, {
    width,
    height,
    time,
    accentColor,
    overlayAlpha: opacity,
    ...intensities,
  });

  return nextOverlayAlpha;
}
