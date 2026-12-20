import Phaser from 'phaser';
import { mixColor } from '@/utils/colorUtils';
import { orbitPalette } from './orbitPalette';
import type { SkyVariation } from '../runVariation';

export interface SkyHandoff {
  travel: number;
  alpha: number;
  drift: number;
}

export function nebula(scene: Phaser.Scene, level: number, sky: SkyVariation) {
  const key = 'nebula-' + level;
  const [night, day] = orbitPalette[level - 1];
  const cool = mixColor(sky.tint, night, 0.46);
  const warm = mixColor(sky.tint, day, 0.4);
  const left = sky.mirrored ? warm : cool;
  const right = sky.mirrored ? cool : warm;
  return scene.add
    .image(0, 0, scene.textures.exists(key) ? key : 'stellar-dust')
    .setDepth(-21)
    .setBlendMode(Phaser.BlendModes.ADD)
    .setFlip(sky.mirrored, level % 3 === 0)
    .setTint(left, sky.tint, sky.tint, right)
    .setAlpha(0.65);
}

// A pullback removes both the overscan and the off-centre crop. The only
// coordinate change across scenes is the combat camera's horizontal inset.
export function farSky(
  image: Phaser.GameObjects.Image,
  sky: SkyVariation,
  w: number,
  h: number,
  travel: number,
  inset = 0,
  pullback = 0
) {
  const [u, v] = sky.starOffsets[0];
  const base = Math.max(w, h * 1.5);
  const close = base * (1.08 + sky.pathIndex * 0.13);
  const width = Phaser.Math.Linear(close, base, pullback);
  const x = Phaser.Math.Linear(u, sky.mirrored ? 0.8 : 0.2, travel * 0.32);
  const y = Phaser.Math.Linear(v, 1, travel * 0.48);
  image
    .setDisplaySize(width, width / 1.5)
    .setPosition(
      w / 2 - inset + (close - w) * (x - 0.5) * (1 - pullback),
      h / 2 + (close / 1.5 - h) * (y - 0.5) * (1 - pullback)
    );
}
