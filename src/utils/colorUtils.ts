import Phaser from 'phaser';

export function mixColor(baseColor: number, accentColor: number, weight: number): number {
  const clampedWeight = Phaser.Math.Clamp(weight, 0, 1);

  const baseR = (baseColor >> 16) & 0xff;
  const baseG = (baseColor >> 8) & 0xff;
  const baseB = baseColor & 0xff;

  const accentR = (accentColor >> 16) & 0xff;
  const accentG = (accentColor >> 8) & 0xff;
  const accentB = accentColor & 0xff;

  const r = Math.round(baseR + (accentR - baseR) * clampedWeight);
  const g = Math.round(baseG + (accentG - baseG) * clampedWeight);
  const b = Math.round(baseB + (accentB - baseB) * clampedWeight);

  return (r << 16) | (g << 8) | b;
}

export function colorToHexString(color: number): string {
  return `#${color.toString(16).padStart(6, '0')}`;
}

/** The same hue at a chosen strength. */
export function tinted(color: number, level: number): number {
  const gain = level / (0.3 * (color >> 16) + 0.59 * ((color >> 8) & 255) + 0.11 * (color & 255));
  return shaded(color, gain, gain, gain);
}

/** A colour under light of the given strength per channel. */
export function shaded(color: number, red: number, green: number, blue: number): number {
  const r = Math.min(255, Math.round((color >> 16) * red));
  const g = Math.min(255, Math.round(((color >> 8) & 255) * green));
  const b = Math.min(255, Math.round((color & 255) * blue));
  return (r << 16) | (g << 8) | b;
}
