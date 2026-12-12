import Phaser from 'phaser';
import { getLevelConfig } from '@/config/LevelsConfig';
import { prefersReducedMotion } from '@/utils/device';
import { withCanvasTexture } from '@/utils/generatedTexture';
import { createSeededRandom } from '@/utils/seededRandom';
import { getPlanetPortraitKey } from '../planetIntermission/planetPortraits';
import { getPlanetIntermissionProfile } from '../planetIntermission/planetProfiles';
import { PARTICLE, generateEffectsParticleTextures } from '@/systems/effects/particleTextureFactory';

// The two halves pass behind and in front of the planet. Leave a dark division in the ice.
function iceRing(scene: Phaser.Scene, front: boolean) {
  return withCanvasTexture(scene, front ? 'ice-near' : 'ice-far', 1536, 432, (ctx, w, h) => {
    const random = createSeededRandom('ice');
    ctx.translate(w / 2, h / 2);
    ctx.scale(1, h / w);
    for (let r = 462; r < 765; r += 1.2) {
      if ((r > 632 && r < 659) || (r > 716 && r < 725)) continue;
      ctx.globalAlpha = (0.1 + random() * 0.8) * (r < 540 ? (r - 462) / 78 : r > 680 ? 0.46 : 1);
      ctx.strokeStyle = r < 632 ? '#ffe6c0' : '#b7dfff';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI, !front);
      ctx.stroke();
    }
  });
}

export function createStardust(scene: Phaser.Scene, level: number, alpha: number) {
  if (!scene.textures.exists('stellar-dust')) return;
  const texture = scene.add
    .image(0, 0, 'stellar-dust')
    .setDepth(-19.5)
    .setBlendMode(Phaser.BlendModes.ADD)
    .setTint(level === 1 ? 0xffffff : getLevelConfig(level).planetPalette[1])
    .setAlpha(alpha)
    .setFlip(level % 2 === 0, level % 3 === 0);
  return (width: number, height: number) => {
    const size = Math.max(width, height * 1.5) * (1 + (level % 5) * 0.065);
    texture.setPosition(width / 2, height / 2).setDisplaySize(size, size / 1.5);
  };
}

/** All sprites belong to the scene. The shared textures live across restarts just like the portraits. */
export function createOrbit(scene: Phaser.Scene, level: number, view: 'combat' | 'menu' = 'combat') {
  const menu = view === 'menu';
  const accent = getLevelConfig(level).planetPalette[1];
  const tilt = getPlanetIntermissionProfile(level).orbitTilt;
  const motion = !prefersReducedMotion();
  const dust = createStardust(scene, level, menu ? 0.96 : 0.46);
  const image = (key: string, depth: number) => scene.add.image(0, 0, key).setDepth(depth);
  const portrait = (n: number) =>
    scene.textures.exists(getPlanetPortraitKey(n)) ? image(getPlanetPortraitKey(n), -18.6) : null;
  generateEffectsParticleTextures(scene);
  const halo = image(PARTICLE.glow, -18.9).setTint(accent).setBlendMode(Phaser.BlendModes.ADD);
  const world = portrait(level);
  const origin = view !== 'combat' || level === 1 ? null : portrait(level - 1);
  const rings =
    world && [1, 4, 7, 9].includes(level)
      ? [false, true].map((front) => image(iceRing(scene, front), front ? -18.4 : -18.8).setAngle(tilt * 1.55))
      : [];
  // Grazing sunlight scatters along the lit limb. Keep the unlit half of the sky black.
  const scatterKey = withCanvasTexture(scene, 'limb-scatter', 768, 768, (ctx, size) => {
    const c = size / 2;
    const edge = ctx.createRadialGradient(c, c, c * 0.75, c, c, c);
    for (const [stop, alpha] of [
      [0, 0],
      [0.42, 0.12],
      [0.545, 0.94],
      [0.58, 0.34],
      [0.72, 0.1],
      [1, 0],
    ]) {
      edge.addColorStop(stop, `rgba(255,255,255,${alpha})`);
    }
    ctx.fillStyle = edge;
    ctx.fillRect(0, 0, size, size);
    ctx.globalCompositeOperation = 'destination-in';
    const light = ctx.createLinearGradient(0, 0, c * 1.1, c * 0.85);
    light.addColorStop(0, 'white');
    light.addColorStop(1, 'transparent');
    ctx.fillStyle = light;
    ctx.fillRect(0, 0, size, size);
  });
  const scatter = image(scatterKey, -18.31).setTint(accent).setBlendMode(Phaser.BlendModes.ADD);
  const dawn = image(PARTICLE.flare, -18.3).setBlendMode(Phaser.BlendModes.ADD);
  const arc = image(PARTICLE.glow, -18.3).setTint(0xffbb78).setBlendMode(Phaser.BlendModes.ADD);
  const satellite = menu ? portrait(6)?.setDepth(-18.2) : null;
  // The dawn light shares the same position as its diffraction spikes.
  const sun = { x: 0, y: 0 };
  const update = (progress: number, offsetX = 0, offsetY = 0) => {
    const width = Number(scene.scale.width),
      height = Number(scene.scale.height);
    const wide = width >= 900 && height >= 560;
    const p = motion ? Math.min(1, progress) : 0.48;
    const side = [2, 4, 5, 7, 10].includes(level) ? -1 : 1;
    const span = Math.min(width, height);
    const d = menu ? (wide ? Math.min(width * 0.52, height * 0.88) : span * 0.81) : span * (0.5 + p * p * 0.85);
    const x = menu ? width * (wide ? 0.858 : 0.91) : width * (0.5 + side * (0.3 + p * 0.21)) - offsetX;
    const y = menu ? height * (wide ? 0.395 : 0.31) : height * (0.24 + 0.29 * p) - offsetY;
    const brightness = menu ? 0.9 : 0.42 - p * 0.22;
    dust?.(width, height);
    world
      ?.setPosition(x, y)
      .setDisplaySize(d, d)
      .setTint(menu ? 0xffffff : 0x8094ac);
    origin
      ?.setPosition(width * (0.5 - side * 0.43), height * (0.98 + p * 1.9))
      .setDisplaySize(span * 1.16, span * 1.16)
      .setTint(0x485470);
    halo
      .setPosition(x, y)
      .setDisplaySize(d * 1.98, d * 1.98)
      .setAlpha(brightness * 0.69);
    for (const ring of rings)
      ring
        .setPosition(x, y)
        .setDisplaySize(d * 1.93, d * 0.543)
        .setAlpha(menu ? 0.91 : 0.32);
    const sx = x - d * 0.432,
      sy = y - d * 0.25;
    scatter
      .setPosition(x, y)
      .setDisplaySize(d * 1.13, d * 1.13)
      .setAlpha(brightness);
    dawn
      .setPosition(sx, sy)
      .setDisplaySize(d * 0.51, d * 0.1)
      .setAlpha(brightness);
    arc
      .setPosition(sx, sy)
      .setDisplaySize(d * 0.24, d * 0.24)
      .setAlpha(brightness * 0.62);
    satellite?.setDisplaySize(d * 0.16, d * 0.16).setPosition(x - d * 0.29, y + d * 0.44);
    sun.x = sx;
    sun.y = sy;
  };
  return { sun, update };
}
