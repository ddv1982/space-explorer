import type Phaser from 'phaser';
import type { Rover } from '@/systems/exploration/rover';
import { ease } from '@/systems/flight/passage';
import { withCanvasTexture } from '@/utils/generatedTexture';
import type { Light } from './light';

// Both vignettes are small enough to paint once on landing. A crossing
// belongs to the distant lake. The nurseries stand behind the actual road.
export function returning(scene: Phaser.Scene, rover: Rover) {
  const { event } = rover.world;
  const ferry = event === 'shoal';
  if (!ferry && event !== 'embers') return;
  const key = withCanvasTexture(scene, 'surface-return', 256, 124, (pen) => {
    function fill(color: string, path: string) {
      pen.fillStyle = color;
      pen.fill(new Path2D(path));
    }
    if (ferry) {
      fill('#c0fdee88', 'M0 80L219 73L253 79L191 81L78 85L158 81Z');
      fill('#0d2032', 'M58 62H225L210 77H83ZM83 65L98 44H181L203 65ZM119 45L125 32H151L159 45Z');
      fill('#af6348', 'M63 65H221L215 70H73ZM89 47L95 40H187L194 47Z');
      fill('#243344', 'M132 33V6H135V32ZM102 41L105 24H114V41Z');
      fill('#f09350', 'M135 8l26 7-26 3Z');
      pen.fillStyle = '#ffde8a';
      for (let j = 0; j < 8; j++) {
        pen.fillRect(101 + j * 11, 50, 7, 9);
        pen.fillRect(103 + j * 11, 86 + 4 * (j % 3), 6, 2);
        pen.fillRect(99 + j * 11, 97, 5, 1);
      }
      pen.fillRect(127, 35, 20, 4);
      return;
    }
    // The foundry crew recovers a nursery. Reuse the glasshouse from the
    // monument sheet already loaded for the kiln, with a crane above it.
    const art = scene.textures.get('surface-monuments').getSourceImage() as HTMLImageElement;
    pen.fillStyle = '#42262a';
    pen.fillRect(15, 100, 202, 24);
    pen.drawImage(art, 320, 320, 320, 320, 5, 50, 78, 78);
    pen.drawImage(art, 320, 320, 320, 320, 136, 35, 94, 94);
    pen.drawImage(art, 320, 320, 320, 320, 59, 31, 104, 104);
  });
  const image = scene.add.image(0, 0, key).setDepth(-0.8);
  const x = 13870,
    floor = rover.surface(x);
  return (left: number, base: number, z: number, sky: Light, branch: number) => {
    if (ferry) {
      const { width: w, height: h } = scene.scale;
      const [sx, sy, ox, bottom] = sky.view;
      const oy = 1 - sy - bottom;
      const p = sky.time ? (sky.time / 48) % 1 : 0.65;
      const u = 0.33 + 0.42 * p;
      const strength = sky.weight(0, u) * ease(p * 7) * ease((1 - p) * 7) * (1 - branch);
      image
        .setVisible(strength > 0.01)
        .setPosition(((u - ox) * w) / sx, ((0.576 - oy) * h) / sy)
        .setScale((0.00034 * h) / sy)
        .setAlpha(strength * (0.81 - 0.35 * sky.storm));
    } else {
      const px = (x - left) * z;
      image
        .setVisible(px > -120 * z && px < scene.scale.width + 120 * z)
        .setPosition(px, base - (floor + 34) * z)
        .setScale(z * 0.87)
        .setTint(0xffbf94)
        .setAlpha(0.68 + 0.14 * sky.day);
    }
  };
}
