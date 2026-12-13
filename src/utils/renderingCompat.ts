import Phaser from 'phaser';
import { getVisualQualityProfile } from '../config/visualQuality';

export function scaleUiGlowAlpha(baseAlpha: number): number {
  const scaled = baseAlpha * getVisualQualityProfile().uiGlowStrength;
  return scaled < 0 ? 0 : scaled > 1 ? 1 : scaled;
}

interface CameraPulseValues {
  brightness?: number;
  contrast?: number;
  saturation?: number;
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
