import type Phaser from 'phaser';
import { shaders } from '@/config/shaders';

export function atmosphere(scene: Phaser.Scene, regionalKey: string, wind = 'atmosphere') {
  return scene.add.shader(
    {
      name: 'OrbitalAtmosphere',
      fragmentSource: shaders.atmosphere,
      initialUniforms: { uWind: 0, uRegion: 1, uRot: [1, 0, 1, 0] },
    },
    0,
    0,
    1,
    1,
    [wind, regionalKey]
  );
}
