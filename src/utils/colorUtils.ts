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
  const channels = [color >> 16, (color >> 8) & 255, color & 255] as const;
  const gain = level / (0.3 * channels[0] + 0.59 * channels[1] + 0.11 * channels[2]);
  const [r, g, b] = channels.map((channel) => Math.min(255, Math.round(channel * gain)));
  return (r! << 16) | (g! << 8) | b!;
}
