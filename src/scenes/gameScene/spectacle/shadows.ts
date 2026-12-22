import Phaser from 'phaser';
import type { Ground } from './grounds/ground';

const POOL = 28;

/**
 * Ships cast one soft-edged silhouette each on the ground. The offset sets their height above it. Still water
 * shows them upside down instead, further along, so a wave is seen there before it arrives.
 */
export function createShadows(scene: Phaser.Scene, depth: number, casts: Ground['casts'] = 'shadow') {
  const mirror = casts === 'reflection';
  const pool = Array.from({ length: POOL }, () =>
    scene.add
      .image(0, 0, 'mechanisms', '0')
      .setDepth(depth)
      .setTint(mirror ? 0x9aa6e0 : 0x050208)
      .setTintMode(mirror ? Phaser.TintModes.MULTIPLY : Phaser.TintModes.FILL)
      .setVisible(false)
  );
  let used = 0;
  return {
    begin() {
      used = 0;
    },
    cast(ship: Phaser.GameObjects.Sprite | Phaser.GameObjects.Image, height = 1) {
      if (!ship.visible || used === POOL || casts === 'nothing') return;
      const shade = pool[used++];
      const { texture, frame } = ship;
      if (shade.texture !== texture || shade.frame !== frame) shade.setTexture(texture.key, frame.name);
      const shrink = 1 - 0.18 * height;
      shade
        .setPosition(ship.x + (mirror ? 0 : 30 * height), ship.y + (mirror ? 96 : 38 * height))
        .setRotation(mirror ? -ship.rotation : ship.rotation)
        .setScale(ship.scaleX * shrink, ship.scaleY * shrink * (mirror ? -1 : 1))
        .setAlpha((mirror ? 0.34 : 0.42) * ship.alpha)
        .setVisible(true);
    },
    end() {
      for (let i = used; i < POOL && pool[i].visible; i++) pool[i].setVisible(false);
    },
  };
}
