import Phaser from 'phaser';
import { getLevelConfig } from '@/config/LevelsConfig';
import { prefersReducedMotion } from '@/utils/device';
import { withCanvasTexture } from '@/utils/generatedTexture';
import { createSeededRandom } from '@/utils/seededRandom';
import { getPlanetPortraitKey } from '../planetIntermission/planetPortraits';
import {
  getPlanetIntermissionProfile,
  RING,
  type PlanetIntermissionProfile,
} from '../planetIntermission/planetProfiles';
import { PARTICLE, PARTICLE_ATLAS, generateEffectsParticleTextures } from '@/systems/effects/particleTextureFactory';

// The two halves pass behind and in front of the planet. Leave a dark division in the ice.
function iceRing(scene: Phaser.Scene, front: boolean) {
  const diameter = RING.radius * 2;
  return withCanvasTexture(scene, front ? 'ice-near' : 'ice-far', diameter, diameter * RING.aspect, (ctx, w, h) => {
    const random = createSeededRandom('ice');
    ctx.translate(w / 2, h / 2);
    ctx.scale(1, h / w);
    for (const [inner, outer] of RING.bands) {
      for (let r = inner; r < outer; r += 1.2) {
        ctx.globalAlpha = (0.1 + random() * 0.8) * (r < 540 ? (r - 462) / 78 : r > 680 ? 0.46 : 1);
        ctx.strokeStyle = r < 632 ? '#ffe6c0' : '#b7dfff';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI, !front);
        ctx.stroke();
      }
    }
  });
}

export function createIceRings(scene: Phaser.Scene, profile: PlanetIntermissionProfile, depth: number) {
  if (!profile.rings) return [];
  return [false, true].map((front) =>
    scene.add
      .image(0, 0, iceRing(scene, front))
      .setDepth(depth + (front ? 0.2 : -0.2))
      .setAngle(profile.orbitTilt * RING.tiltScale)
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

/** All sprites belong to the scene. The shared textures live across restarts just like the portraits. */
export function createOrbit(scene: Phaser.Scene, level: number, view: 'combat' | 'menu' = 'combat') {
  const menu = view === 'menu';
  const profile = getPlanetIntermissionProfile(level);
  const accent = profile.light;
  const motion = !prefersReducedMotion();
  const dust = createStardust(scene, level, menu ? 0.96 : 0.46);
  const image = (key: string, depth: number, frame?: string) => scene.add.image(0, 0, key, frame).setDepth(depth);
  const portrait = (n: number) =>
    scene.textures.exists(getPlanetPortraitKey(n)) ? image(getPlanetPortraitKey(n), -18.6) : null;
  generateEffectsParticleTextures(scene);
  const halo = image(PARTICLE_ATLAS, -18.9, PARTICLE.glow).setTint(accent).setBlendMode(Phaser.BlendModes.ADD);
  const placePlanet = (planet: PlanetIntermissionProfile, depth: number, tint: number) => {
    const body = portrait(planet.level)?.setDepth(depth).setTint(tint);
    if (!body) return;
    const rings = createIceRings(scene, planet, depth);
    for (const ring of rings) ring.setTint(tint).setAlpha(menu ? 0.91 : 0.43);
    return (x: number, y: number, diameter: number, viewportWidth?: number, viewportHeight?: number) => {
      const margin = diameter * (rings.length > 0 ? RING.span * 0.55 : 0.55);
      const visible =
        viewportWidth === undefined ||
        viewportHeight === undefined ||
        (x + margin >= 0 && x - margin <= viewportWidth && y + margin >= 0 && y - margin <= viewportHeight);
      body.setVisible(visible);
      for (const ring of rings) ring.setVisible(visible);
      if (!visible) return;
      body.setPosition(x, y).setDisplaySize(diameter, diameter);
      for (const ring of rings) ring.setPosition(x, y).setScale((diameter * RING.span) / (2 * RING.radius));
    };
  };
  const world = placePlanet(profile, -18.6, menu ? 0xffffff : 0x99a6ba);
  const origin = menu || level === 1 ? null : placePlanet(getPlanetIntermissionProfile(level - 1), -19.2, 0x485470);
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
  const satellite = menu ? portrait(6)?.setDepth(-18.2) : null;
  // The dawn light shares the same position as its diffraction spikes.
  const sun = { x: 0, y: 0, colour: accent };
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
    world?.(x, y, d);
    origin?.(width * (0.5 - side * 0.43), height * (0.98 + p * 1.9), span * 1.16, width, height);
    halo
      .setPosition(x, y)
      .setDisplaySize(d * 1.65, d * 1.65)
      .setAlpha(brightness * 0.72);
    const sx = x - d * 0.432,
      sy = y - d * 0.25;
    scatter
      .setPosition(x, y)
      .setDisplaySize(d * 1.13, d * 1.13)
      .setAlpha(brightness);
    dawn
      .setPosition(sx, sy)
      .setDisplaySize(d * 0.67, d * 0.11)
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
