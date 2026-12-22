import Phaser from 'phaser';

const POOL = 28;

/** Ships cast one soft-edged silhouette each on the ground. The offset sets their height above it. */
export function createShadows(scene: Phaser.Scene, depth: number) {
  const pool = Array.from({ length: POOL }, () =>
    scene.add
      .image(0, 0, 'mechanisms', '0')
      .setDepth(depth)
      .setTint(0x050208)
      .setTintMode(Phaser.TintModes.FILL)
      .setVisible(false)
  );
  let used = 0;
  return {
    begin() {
      used = 0;
    },
    cast(ship: Phaser.GameObjects.Sprite | Phaser.GameObjects.Image, height = 1) {
      if (!ship.visible || used === POOL) return;
      const shade = pool[used++];
      const { texture, frame } = ship;
      if (shade.texture !== texture || shade.frame !== frame) shade.setTexture(texture.key, frame.name);
      shade
        .setPosition(ship.x + 30 * height, ship.y + 38 * height)
        .setRotation(ship.rotation)
        .setScale(ship.scaleX * (1 - 0.18 * height), ship.scaleY * (1 - 0.18 * height))
        .setAlpha(0.42 * ship.alpha)
        .setVisible(true);
    },
    end() {
      for (let i = used; i < POOL && pool[i].visible; i++) pool[i].setVisible(false);
    },
  };
}
