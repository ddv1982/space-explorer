import Phaser from 'phaser';
import { PARTICLE, PARTICLE_ATLAS } from '@/systems/effects/particleTextureFactory';
import type { Rover } from '@/systems/exploration/rover';

export function visitorLight(
  scene: Phaser.Scene,
  rover: Rover,
  tint: number,
  strength = 0.45,
  width = 470,
  height = 220
) {
  const glow = scene.add
    .image(0, 0, PARTICLE_ATLAS, PARTICLE.glow)
    .setBlendMode(Phaser.BlendModes.ADD)
    .setTint(tint)
    .setDepth(6.9)
    .setVisible(false);
  return (left: number, base: number, z: number, power: number) => {
    glow
      .setVisible(power > 0.01)
      .setPosition((rover.x - left) * z, base - (rover.y + 34) * z)
      .setDisplaySize(width * z, height * z)
      .setAlpha(strength * power);
  };
}
