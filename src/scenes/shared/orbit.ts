import { combatWidth } from '@/utils/flightFrame';
import type { PlanetIntermissionProfile } from '@/config/planetProfiles';
import { createWeather } from '@/systems/weather/weather';
import Phaser from 'phaser';
import { horizonKey, ease } from '@/systems/flight/passage';
import type { FlightPath } from '@/config/flightPaths';
import { withCanvasTexture } from '@/utils/generatedTexture';
import { getPlanetPortraitKey, MENU_PLANETS } from '../planetIntermission/planetPortraits';
import { getPlanetIntermissionProfile, RING } from '@/config/planetSelectors';
import { PARTICLE, PARTICLE_ATLAS, generateEffectsParticleTextures } from '@/systems/effects/particleTextureFactory';

/** Reflect one high-resolution quadrant around the same pivot as the baked shadow. */
function createIceRings(scene: Phaser.Scene, profile: PlanetIntermissionProfile, depth: number) {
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

/** Orient the whole system together so shadows, visible ice and sun all agree. */
export function createPlanet(
  scene: Phaser.Scene,
  level: number,
  depth: number,
  flip = false,
  track?: FlightPath['track'],
  seed?: number,
  shared?: ReturnType<typeof import('@/systems/weather/forecast').forecast>
) {
  const close = track === 'horizon' && scene.textures.exists(horizonKey(level));
  const key = close ? horizonKey(level) : getPlanetPortraitKey(level);
  if (!scene.textures.exists(key)) return;
  const body = scene.add.image(0, 0, key).setDepth(depth).setFlipX(flip);
  const rings = track !== 'rings' ? createIceRings(scene, getPlanetIntermissionProfile(level), depth) : [];
  if (flip) for (const ring of rings) ring.setAngle(-ring.angle);
  const weather = createWeather(scene, level, seed ?? 0, depth, flip, track === 'rings', seed !== undefined, shared);
  // The route can stop moving during a duel. Keep each atmosphere on its
  // last projection while its own clock continues.
  let cx = 0,
    cy = 0,
    diameter = 0,
    opacity = 0;
  const advance = (dt: number, exposure = opacity * 0.82, storm = 0, signal = 0) =>
    weather?.(cx, cy, diameter, dt, exposure, storm, signal) ?? 0;
  const place = (x: number, y: number, d: number, tint: number, alpha = 1, delta?: number) => {
    cx = x;
    cy = y;
    diameter = d;
    opacity = alpha;
    if (delta !== undefined) advance(delta);
    const margin = d * (rings.length ? RING.span * 0.55 : 0.51);
    const visible =
      alpha > 0.002 &&
      x + margin > scene.cameras.main.scrollX &&
      y + margin > 0 &&
      x - margin < scene.cameras.main.scrollX + scene.scale.width &&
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
    // Let the foreground ring recede before it crosses the portrait firing lane.
    const ice = track === 'horizon' ? 1 - 0.62 * ease(d / scene.scale.width - 1) : 1;
    for (const ring of rings)
      ring
        .setPosition(x, y)
        .setScale((d * RING.span) / (2 * ring.width))
        .setTint(tint)
        .setAlpha(0.82 * alpha * ice);
  };
  return Object.assign(place, { advance, forecast: weather?.forecast, cue: weather?.cue });
}

export function createSunlight(scene: Phaser.Scene, accent: number, flip: boolean, combat = false) {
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
  const sun = { x: 0, y: 0, colour: accent, strength: 1, radius: 1 };
  const update = (x: number, y: number, d: number, brightness: number, eclipse = 0) => {
    const sx = x + (flip ? 1 : -1) * d * 0.432,
      sy = y - d * 0.25;
    sun.x = sx;
    sun.y = sy;
    // Keep a bright limb at the edges but roll off the flare stack in the flight lane.
    const { height } = scene.scale;
    const width = combatWidth(scene.scale);
    const glare = combat ? 1 - 0.54 * ease(Math.min(sx, width - sx) / (width * 0.26)) * ease(sy / (height * 0.25)) : 1;
    brightness *= glare;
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
    return glare;
  };
  return { sun, update };
}

export function createMenuOrbit(scene: Phaser.Scene) {
  const planet = createPlanet(scene, MENU_PLANETS[0], -18.6);
  const moon = createPlanet(scene, MENU_PLANETS[1], -18.2);
  const light = createSunlight(scene, getPlanetIntermissionProfile(MENU_PLANETS[0]).light, false);
  function resize() {
    const { width, height } = scene.scale;
    const wide = width >= 900 && height >= 560;
    const d = wide ? Math.min(width * 0.52, height * 0.88) : Math.min(width, height) * 0.81;
    const x = width * (wide ? 0.858 : 0.91),
      y = height * (wide ? 0.395 : 0.31);
    planet?.(x, y, d, 0xffffff, 1, 0);
    moon?.(x - d * 0.29, y + d * 0.44, d * 0.16, 0xffffff);
    light.update(x, y, d, 0.9);
  }
  resize();
  return { resize, update: (delta: number) => planet?.advance(delta) };
}
