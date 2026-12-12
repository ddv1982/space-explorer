import Phaser from 'phaser';
import type { LevelConfig, ScriptedHazardConfig } from '../../config/LevelsConfig';
import { drawHazardOverlayPrimitives } from './hazardOverlayRenderer';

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

interface HazardOverlayRuntimeUpdateInput {
  overlay: Phaser.GameObjects.Graphics | null;
  scene: Phaser.Scene | null;
  width: number;
  height: number;
  time: number;
  delta: number;
  levelConfig?: LevelConfig;
  overlayAlpha: number;
  targetOverlayAlpha: number;
  activeHazards: ScriptedHazardConfig[];
}

export function updateHazardOverlay(input: HazardOverlayRuntimeUpdateInput): number {
  const { overlay, scene, width, height, time, delta, levelConfig, overlayAlpha, targetOverlayAlpha, activeHazards } =
    input;

  if (!overlay) {
    return overlayAlpha;
  }

  const dampingAlpha =
    Number.isFinite(delta) && delta > 0 ? Phaser.Math.Clamp(1 - Math.pow(1 - 0.12, delta / (1000 / 60)), 0, 1) : 0;
  const nextOverlayAlpha = Phaser.Math.Linear(overlayAlpha, targetOverlayAlpha, dampingAlpha);

  const intensities = scene && nextOverlayAlpha > 0.005 ? getHazardIntensities(activeHazards) : null;
  if (!intensities) {
    // Clear once when the last visible frame expires, then hide the dormant overlay: its glow filter
    // would otherwise run its full-screen passes over an empty picture every frame.
    if (overlay.visible) {
      overlay.clear();
      overlay.setVisible(false);
    }
    return nextOverlayAlpha;
  }

  overlay.setVisible(true);
  overlay.clear();
  const accentColor = levelConfig?.accentColor ?? 0xffffff;

  drawHazardOverlayPrimitives(overlay, {
    width,
    height,
    time,
    accentColor,
    overlayAlpha: nextOverlayAlpha,
    ...intensities,
  });

  return nextOverlayAlpha;
}
