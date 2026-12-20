import type Phaser from 'phaser';
import type { Rover } from '@/systems/exploration/rover';
import { ease } from '@/systems/flight/passage';
import { withCanvasTexture } from '@/utils/generatedTexture';
import type { Light } from './light';

function crossing(scene: Phaser.Scene) {
  const sheet = 'surface-ferry';
  const loaded = scene.textures.exists(sheet);
  const key = loaded
    ? sheet
    : withCanvasTexture(scene, 'surface-return', 384, 192, (pen) => {
        pen.fillStyle = '#153848';
        pen.fill(
          new Path2D('M86 96H289L346 87L301 128H115ZM108 98L120 68H272L287 98ZM197 69L206 42H262V69ZM189 68V9H195V68Z')
        );
        pen.fillStyle = '#ffdb84';
        for (let x = 126; x < 272; x += 19) pen.fillRect(x, 77, 12, 16);
        pen.fillRect(209, 49, 45, 10);
      });
  const layers = (loaded ? ['0', '1', '2', '3'] : [undefined]).map((frame) =>
    scene.add
      .image(0, 0, key, frame)
      .setOrigin(216 / 384, 128 / 192)
      .setDepth(-0.8)
  );
  const [mirror, hull, lamps, foam] = layers;
  return (_left: number, _base: number, _z: number, sky: Light, branch: number) => {
    const { width: w, height: h } = scene.scale;
    const { time, storm, day, view } = sky;
    const p = time ? (time / 48) % 1 : 0.65;
    const u = 0.33 + 0.42 * p;
    const strength = sky.weight(0, u) * ease(p * 7) * ease((1 - p) * 7) * (1 - branch);
    const visible = strength > 0.01;
    if (visible !== mirror.visible) for (let i = 0; i < layers.length; i++) layers[i].setVisible(visible);
    if (!visible) return;

    const scale = (0.00024 * h) / view[1];
    const x = ((u - view[2]) * w) / view[0];
    const y = ((view[1] + view[3] - 0.419) * h) / view[1] + scale * (3 + 4 * storm) * Math.sin(time * 2.2);
    const roll = (0.014 + 0.026 * storm) * Math.sin(time * 1.8);
    const alpha = strength * (0.94 - 0.35 * storm);
    (hull ?? mirror).setPosition(x, y).setRotation(roll).setScale(scale).setAlpha(alpha);
    if (!loaded) return;
    hull.setTint(0xffffff - 0x040302 * Math.round(36 * (1 - day)));
    lamps
      .setPosition(x, y)
      .setRotation(roll)
      .setScale(scale)
      .setAlpha(alpha * (1 - 0.76 * day));
    const ripple = Math.sin(time * 3.5);
    mirror
      .setPosition(x + scale * 4 * ripple, y)
      .setScale(scale, scale * (1 + 0.12 * ripple - 0.32 * storm))
      .setAlpha(alpha * (0.8 - 0.31 * day));
    foam
      .setPosition(x, y)
      .setScale(scale, scale * (1 + 0.46 * storm + 0.18 * Math.sin(time * 4.7)))
      .setAlpha(alpha * (0.44 + 0.29 * day + 0.25 * storm));
  };
}

export function returning(scene: Phaser.Scene, rover: Rover) {
  const { event } = rover.world;
  if (event === 'shoal') return crossing(scene);
  if (event !== 'embers') return;
  const key = withCanvasTexture(scene, 'surface-return', 256, 124, (pen) => {
    // The nursery reclaims the kiln's vaulted foundation.
    const art = scene.textures.get('surface-monuments').getSourceImage() as HTMLImageElement;
    pen.drawImage(art, 336, 230, 284, 69, 13, 85, 228, 40);
    pen.globalAlpha = 0.79;
    pen.drawImage(art, 320, 320, 320, 320, 4, 33, 86, 62);
    pen.scale(-1, 1);
    pen.drawImage(art, 320, 320, 320, 320, -246, 17, 91, 82);
    pen.globalAlpha = 1;
    pen.scale(-1, 1);
    pen.drawImage(art, 320, 320, 320, 320, 52, 4, 146, 97);
  });
  const image = scene.add.image(0, 0, key).setDepth(-0.8).setTint(0xffbf94);
  const x = 13870,
    floor = rover.surface(x);
  return (left: number, base: number, z: number, sky: Light) => {
    const px = (x - left) * z;
    image
      .setVisible(px > -120 * z && px < scene.scale.width + 120 * z)
      .setPosition(px, base - (floor + 34) * z)
      .setScale(z * 0.87)
      .setAlpha(0.68 + 0.14 * sky.day);
  };
}
