import Phaser from 'phaser';
import { getVisualQualityProfile } from '../config/visualQuality';

export function scaleUiGlowAlpha(baseAlpha: number): number {
  const scaled = baseAlpha * getVisualQualityProfile().uiGlowStrength;
  return scaled < 0 ? 0 : scaled > 1 ? 1 : scaled;
}

export interface ColorGradeValues {
  brightness: number;
  contrast: number;
  saturation: number;
}

interface CameraPulseValues {
  brightness?: number;
  contrast?: number;
  saturation?: number;
}

/**
 * Composes the exact RGB coefficients `[diag, offDiag, bias]` produced by Phaser's
 * `ColorMatrix.brightness().contrast(..., true).saturate(..., true).getData()`, so the backdrop
 * shader reproduces the legacy camera ColorMatrix pass without an offscreen FBO copy.
 */
export function resolveColorGradeCoefficients(grade: ColorGradeValues | null | undefined): [number, number, number] {
  if (!grade) {
    return [1, 0, 0];
  }
  const b = Phaser.Math.Clamp(grade.brightness <= 0.35 ? 1.025 + grade.brightness : grade.brightness, 0.8, 1.4);
  const c = Phaser.Math.Clamp(grade.contrast >= 0.5 ? grade.contrast - 1 : grade.contrast, -0.8, 1);
  const s = Phaser.Math.Clamp((grade.saturation >= 0.5 ? grade.saturation - 1 : grade.saturation) + 0.04, -1, 1.2);

  const v = c + 1;
  const x = (s * 2) / 3 + 1;
  const y = (x - 1) * -0.5;
  const bias = (-0.5 * (v - 1) * b) / 255;

  return [b * v * x, b * v * y, bias];
}

/**
 * Registers the camera's ColorMatrix filter in an inactive state so normal frames render directly to
 * the backbuffer without an offscreen FBO copy, while transient hit/boss pulses activate immediately.
 */
export function prepareCameraColorFilter(
  camera: Phaser.Cameras.Scene2D.Camera,
  currentFilter: Phaser.Filters.ColorMatrix | null
): Phaser.Filters.ColorMatrix {
  const filter = currentFilter ?? camera.filters.internal.addColorMatrix();
  filter.setActive(false);
  return filter;
}

export function applyCameraColorPulse(
  camera: Phaser.Cameras.Scene2D.Camera,
  currentFilter: Phaser.Filters.ColorMatrix | null,
  pulse: CameraPulseValues
): Phaser.Filters.ColorMatrix {
  const filter = currentFilter ?? camera.filters.internal.addColorMatrix();
  const matrix = filter.colorMatrix;

  matrix.reset();
  matrix.brightness(pulse.brightness ?? 1);
  matrix.contrast(pulse.contrast ?? 0, true);
  matrix.saturate(pulse.saturation ?? 0, true);
  filter.setActive(true);

  return filter;
}

export function clearCameraFilters(camera: Phaser.Cameras.Scene2D.Camera): void {
  camera.filters.internal.clear();
  camera.filters.external.clear();
}
