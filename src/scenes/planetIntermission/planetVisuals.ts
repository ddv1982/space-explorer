import Phaser from 'phaser';
import type { LevelConfig } from '../../config/LevelsConfig';
import { getViewportLayout } from '../../utils/layout';

function drawBackgroundStars(
  graphics: Phaser.GameObjects.Graphics,
  level: number,
  left: number,
  top: number,
  width: number,
  height: number,
  accent: number
): void {
  for (let index = 0; index < 54; index += 1) {
    const x = left + ((index * 137 + level * 83) % width);
    const y = top + ((index * 71 + level * 47) % height);
    const radius = index % 13 === 0 ? 1.4 : index % 5 === 0 ? 0.9 : 0.55;
    graphics.fillStyle(index % 7 === 0 ? accent : 0xd9f3ff, index % 5 === 0 ? 0.42 : 0.22);
    graphics.fillCircle(x, y, radius);
  }
}

export function createIntermissionBackdrop(scene: Phaser.Scene, levelConfig: LevelConfig, level: number) {
  const viewport = getViewportLayout(scene);
  if (scene.textures.exists('stellar-dust')) {
    const size = Math.max(viewport.width, viewport.height * 1.5) * (1 + (level % 5) * 0.065);
    scene.add
      .image(viewport.width / 2, viewport.height / 2, 'stellar-dust')
      .setDisplaySize(size, size / 1.5)
      .setDepth(-19.5)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(level === 1 ? 0xffffff : levelConfig.planetPalette[1])
      .setAlpha(0.65)
      .setFlip(level % 2 === 0, level % 3 === 0);
  }
  const wide = viewport.width >= 900 && viewport.height >= 560;
  const backdrop = scene.add.graphics().setDepth(-9);
  backdrop.fillStyle(0x01040b, viewport.height > viewport.width ? 0.52 : 0.4);
  backdrop.fillRect(viewport.left, viewport.top, viewport.width, viewport.height);
  drawBackgroundStars(
    backdrop,
    level,
    viewport.left,
    viewport.top,
    viewport.width,
    viewport.height,
    levelConfig.planetPalette[1]
  );

  const frame = scene.add.graphics().setDepth(0);
  frame.lineStyle(1, levelConfig.planetPalette[1], 0.07);
  const verticalSpacing = wide ? 84 : 58;
  for (let y = viewport.top + verticalSpacing; y < viewport.bottom; y += verticalSpacing) {
    frame.lineBetween(viewport.left, y, viewport.right, y);
  }
  frame.lineStyle(1, levelConfig.planetPalette[0], 0.045);
  const horizontalSpacing = wide ? 96 : 72;
  for (let x = viewport.left + horizontalSpacing; x < viewport.right; x += horizontalSpacing) {
    frame.lineBetween(x, viewport.top, x, viewport.bottom);
  }
  return frame;
}
