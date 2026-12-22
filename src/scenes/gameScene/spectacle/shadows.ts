import Phaser from 'phaser';
import type { Ground } from './grounds/ground';

const POOL = 28;

/**
 * Each ship leaves one mark on the ground, and its offset sets the height above it. Still water shows ships upside
 * down, and cloud takes a large silhouette. Both lie further along, so a wave is seen there before it arrives.
 */
const MARKS = {
  shadow: { x: 30, y: 38, size: 0.82, flip: 1, alpha: 0.42, tint: 0x050208 },
  silhouette: { x: 22, y: 96, size: 1.2, flip: 1, alpha: 0.36, tint: 0x030a18 },
  reflection: { x: 0, y: 96, size: 0.82, flip: -1, alpha: 0.34, tint: 0x9aa6e0 },
};

export function createShadows(scene: Phaser.Scene, depth: number, casts: Ground['casts'] = 'shadow') {
  const mark = MARKS[casts === 'nothing' ? 'shadow' : casts];
  const pool = Array.from({ length: POOL }, () =>
    scene.add
      .image(0, 0, 'mechanisms', '0')
      .setDepth(depth)
      .setTint(mark.tint)
      .setTintMode(mark.flip < 0 ? Phaser.TintModes.MULTIPLY : Phaser.TintModes.FILL)
      .setVisible(false)
  );
  let used = 0,
    alpha = mark.alpha;
  return {
    begin(strike = 0) {
      used = 0;
      alpha = mark.alpha * (1 + 0.9 * strike);
    },
    cast(ship: Phaser.GameObjects.Sprite | Phaser.GameObjects.Image, height = 1) {
      if (!ship.visible || used === POOL || casts === 'nothing') return;
      const shade = pool[used++];
      const { texture, frame } = ship;
      if (shade.texture !== texture || shade.frame !== frame) shade.setTexture(texture.key, frame.name);
      const size = 1 + (mark.size - 1) * height;
      shade
        .setPosition(ship.x + mark.x * height, ship.y + mark.y * height)
        .setRotation(mark.flip * ship.rotation)
        .setScale(ship.scaleX * size, ship.scaleY * size * mark.flip)
        .setAlpha(alpha * ship.alpha)
        .setVisible(true);
    },
    end() {
      for (let i = used; i < POOL && pool[i].visible; i++) pool[i].setVisible(false);
    },
  };
}
