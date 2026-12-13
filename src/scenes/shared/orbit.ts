import Phaser from 'phaser';
import { horizonKey } from '@/systems/flight/passage';
import type { FlightPath } from '@/config/flightPaths';
import { getLevelConfig } from '@/config/LevelsConfig';
import { withCanvasTexture } from '@/utils/generatedTexture';
import { getPlanetPortraitKey } from '../planetIntermission/planetPortraits';
import {
  getPlanetIntermissionProfile,
  RING,
  type PlanetIntermissionProfile,
} from '../planetIntermission/planetProfiles';
import { PARTICLE, PARTICLE_ATLAS, generateEffectsParticleTextures } from '@/systems/effects/particleTextureFactory';

/** Reflect one high-resolution quadrant around the same pivot as the baked shadow. */
export function createIceRings(scene: Phaser.Scene, profile: PlanetIntermissionProfile, depth: number) {
  if (!profile.rings || !scene.textures.exists('ring-arc')) return [];
  return [false, true].flatMap((front) =>
    [false, true].map((left) =>
      scene.add
        .image(0, 0, 'ring-arc')
        .setOrigin(left ? 1 : 0, front ? 0 : 1)
        .setFlip(left, !front)
        .setDepth(depth + (front ? 0.2 : -0.2))
        .setAngle(profile.orbitTilt * RING.tiltScale)
    )
  );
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

/** Orient the whole system together so shadows, visible ice and sun all agree. */
export function createPlanet(
  scene: Phaser.Scene,
  level: number,
  depth: number,
  flip = false,
  track?: FlightPath['track']
) {
  const close = track === 'horizon' && scene.textures.exists(horizonKey(level));
  const key = close ? horizonKey(level) : getPlanetPortraitKey(level);
  if (!scene.textures.exists(key)) return;
  const body = scene.add.image(0, 0, key).setDepth(depth).setFlipX(flip);
  const rings = track !== 'rings' ? createIceRings(scene, getPlanetIntermissionProfile(level), depth) : [];
  if (flip) for (const ring of rings) ring.setAngle(-ring.angle);
  return (x: number, y: number, d: number, tint: number, alpha = 1) => {
    const margin = d * (rings.length ? RING.span * 0.55 : 0.51);
    const visible =
      alpha > 0.002 &&
      x + margin > 0 &&
      y + margin > 0 &&
      x - margin < scene.scale.width &&
      y - margin < scene.scale.height;
    body.setVisible(visible);
    for (const ring of rings) ring.setVisible(visible);
    if (!visible) return;
    // Horizon views never expose the far hemisphere. Align the half-width crop with the sphere.
    body
      .setPosition(close ? x + (flip ? 1 : -1) * d * 0.25 : x, y)
      .setDisplaySize(close ? d * 0.5 : d, d)
      .setTint(tint)
      .setAlpha(alpha);
    for (const ring of rings)
      ring
        .setPosition(x, y)
        .setScale((d * RING.span) / (2 * ring.width))
        .setTint(tint)
        .setAlpha(0.82 * alpha);
  };
}

export function createSunlight(scene: Phaser.Scene, accent: number, flip: boolean) {
  generateEffectsParticleTextures(scene);
  const image = (key: string, depth: number, frame?: string) => scene.add.image(0, 0, key, frame).setDepth(depth);
  const halo = image(PARTICLE_ATLAS, -18.9, PARTICLE.glow).setTint(accent).setBlendMode(Phaser.BlendModes.ADD);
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
  const dawn = image(PARTICLE_ATLAS, -18.3, PARTICLE.flare).setBlendMode(Phaser.BlendModes.ADD);
  const arc = image(PARTICLE_ATLAS, -18.3, PARTICLE.glow).setTint(0xffbb78).setBlendMode(Phaser.BlendModes.ADD);
  scatter.setFlipX(flip);
  const sun = { x: 0, y: 0, colour: accent, strength: 1 };
  const update = (x: number, y: number, d: number, brightness: number, eclipse = 0) => {
    const sx = x + (flip ? 1 : -1) * d * 0.432,
      sy = y - d * 0.25;
    sun.x = sx;
    sun.y = sy;
    halo
      .setPosition(x, y)
      .setDisplaySize(d * 1.65, d * 1.65)
      .setAlpha(brightness * 0.72);
    scatter
      .setPosition(x, y)
      .setDisplaySize(d * 1.13, d * 1.13)
      .setAlpha(brightness);
    const flare = brightness * (1 - eclipse);
    const disc = Math.min(d, scene.scale.width * 0.86, scene.scale.height * 0.95);
    dawn
      .setPosition(sx, sy)
      .setDisplaySize(disc * 0.67, disc * 0.11)
      .setAlpha(flare);
    arc
      .setPosition(sx, sy)
      .setDisplaySize(disc * 0.24, disc * 0.24)
      .setAlpha(flare * 0.62);
  };
  return { sun, update };
}

export function createMenuOrbit(scene: Phaser.Scene) {
  const { width, height } = scene.scale;
  const wide = width >= 900 && height >= 560;
  const d = wide ? Math.min(width * 0.52, height * 0.88) : Math.min(width, height) * 0.81;
  const x = width * (wide ? 0.858 : 0.91),
    y = height * (wide ? 0.395 : 0.31);
  createPlanet(scene, 1, -18.6)?.(x, y, d, 0xffffff);
  createPlanet(scene, 6, -18.2)?.(x - d * 0.29, y + d * 0.44, d * 0.16, 0xffffff);
  createSunlight(scene, getPlanetIntermissionProfile(1).light, false).update(x, y, d, 0.9);
}
