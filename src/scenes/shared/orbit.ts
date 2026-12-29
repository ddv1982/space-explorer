import { combatWidth } from '@/utils/flightFrame';
import { getVisualQualityProfile } from '@/config/visualQuality';
import { fleetCatalog } from '@/config/fleetCatalog';
import { streamDestination, type OpeningHandoff } from '@/systems/flight/destinationPortrait';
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

/** These sprites already share a material. Keep placement and opacity together
 * so that a hidden pass can be restored directly at any distance. */
export function expose(
  image: Phaser.GameObjects.Image | null,
  x: number,
  y: number,
  width: number,
  height: number,
  alpha: number
) {
  return image?.setPosition(x, y).setDisplaySize(width, height).setAlpha(alpha);
}

export function glint(scene: Phaser.Scene, depth: number, colour: number, frame: string = PARTICLE.glow) {
  return scene.add
    .image(0, 0, PARTICLE_ATLAS, frame)
    .setDepth(depth)
    .setBlendMode(Phaser.BlendModes.ADD)
    .setTint(colour);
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
  const hemisphere = track === 'horizon' ? horizonKey(level) : undefined;
  const close = hemisphere && scene.textures.exists(hemisphere);
  const key = close ? hemisphere : getPlanetPortraitKey(level);
  if (!scene.textures.exists(key)) return;
  const body = scene.add.image(0, 0, key).setDepth(depth).setFlipX(flip);
  if (track && !close && getVisualQualityProfile().tier !== 'low') {
    const handoff = scene.sys.settings.data as OpeningHandoff;
    const { width, height } = scene.game.canvas;
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (
      handoff.horizon ||
      (!connection?.saveData &&
        (getVisualQualityProfile().tier === 'ultra' || !window.matchMedia('(pointer: coarse)').matches) &&
        Math.min(width, height) * fleetCatalog.orbit.tracks[track].sizes[1] > 1024 &&
        scene.renderer instanceof Phaser.Renderer.WebGL.WebGLRenderer &&
        scene.renderer.getMaxTextureSize() >= 2048)
    )
      void streamDestination(scene, body, level, undefined, handoff);
  }
  const rings = track !== 'rings' ? createIceRings(scene, getPlanetIntermissionProfile(level), depth) : [];
  if (flip) for (const ring of rings) ring.setAngle(-ring.angle);
  const weather = createWeather(scene, level, seed ?? 0, depth, flip, track === 'rings', seed !== undefined, shared);
  // Forecast-only portraits cannot claim a gameplay site. The crossing
  // supplies its sector explicitly while it is showing the journey.
  if (!track && weather) weather.cue[0] = 0;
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
    const cropped = hemisphere && body.texture.key === hemisphere;
    body
      .setPosition(cropped ? x + (flip ? 1 : -1) * d * 0.25 : x, y)
      .setDisplaySize(cropped ? d * 0.5 : d, d)
      .setTint(tint)
      .setAlpha(alpha);
    // Let the foreground ring recede before it crosses the portrait firing lane.
    const ice = track ? 1 - 0.62 * ease(d / scene.scale.width - 1) : 1;
    for (const ring of rings)
      ring
        .setPosition(x, y)
        .setScale((d * RING.span) / (2 * ring.width))
        .setTint(tint)
        .setAlpha(0.82 * alpha * ice);
  };
  return Object.assign(place, { advance, forecast: weather?.forecast, cue: weather?.cue, transit: weather?.transit });
}

export function createSunlight(scene: Phaser.Scene, accent: number, flip: boolean, escape = 0) {
  generateEffectsParticleTextures(scene);
  const halo = glint(scene, -18.9, accent);
  // Grazing sunlight scatters along the lit limb. Keep the unlit half of the sky black.
  const scatterKey = withCanvasTexture(scene, 'limb-scatter', 768, 768, (ctx, size) => {
    const c = size / 2;
    const edge = ctx.createRadialGradient(c, c, c * 0.75, c, c, c);
    for (const [stop, alpha] of [
      [0, 0],
      [0.42, 0.09],
      [0.545, 0.94],
      [0.58, 0.48],
      [0.72, 0.15],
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
  const scatter = scene.add
    .image(0, 0, scatterKey)
    .setDepth(-18.31)
    .setTint(accent)
    .setBlendMode(Phaser.BlendModes.ADD);
  const dawn = glint(scene, -18.3, 0xffffff, PARTICLE.flare);
  const arc = glint(scene, -18.3, 0xffbb78);
  scatter.setFlipX(flip);
  const sun = { x: 0, y: 0, colour: accent, strength: 1, radius: 1 };
  const update = (x: number, y: number, d: number, brightness: number, eclipse = 0, sunX = 0.432, sunY = 0.25) => {
    const sx = x + (flip ? 1 : -1) * d * sunX,
      sy = y - d * sunY;
    sun.x = sx;
    sun.y = sy;
    // Keep a bright limb at the edges but roll off the flare stack in the flight lane.
    const { height } = scene.scale;
    const width = combatWidth(scene.scale);
    const glare = escape ? 1 - 0.54 * ease(Math.min(sx, width - sx) / (width * 0.26)) * ease(sy / (height * 0.25)) : 1;
    brightness *= glare;
    expose(halo, x, y, d * 1.65, d * 1.65, brightness * 0.58);
    expose(scatter, x, y, d * 1.13, d * 1.13, Math.min(1, brightness * 1.18));
    const flare = brightness * (1 - eclipse) * (escape || 1);
    const disc = Math.min(d, scene.scale.width * 0.86, scene.scale.height * 0.95);
    expose(dawn, sx, sy, disc * 0.67 * (escape || 1), disc * 0.11, flare);
    expose(arc, sx, sy, disc * 0.24, disc * 0.24, flare * 0.62);
    return glare;
  };
  return { sun, update };
}

export function createMenuOrbit(scene: Phaser.Scene) {
  const planet = createPlanet(scene, MENU_PLANETS[0], -18.6);
  const moon = scene.textures.exists('deck-moon') ? scene.add.image(0, 0, 'deck-moon').setDepth(-18.2) : undefined;
  const light = createSunlight(scene, getPlanetIntermissionProfile(MENU_PLANETS[0]).light, false);
  function resize() {
    const { width, height } = scene.scale;
    const wide = width >= 900 && height >= 560;
    const d = wide ? Math.min(width * 0.52, height * 0.88) : Math.min(width, height) * 0.81;
    const x = width * (wide ? 0.858 : 0.91),
      y = height * (wide ? 0.395 : 0.31);
    planet?.(x, y, d, 0xffffff, 1, 0);
    moon?.setPosition(x - d * 0.29, y + d * 0.44).setDisplaySize(d * 0.16, d * 0.16);
    light.update(x, y, d, 0.9);
  }
  resize();
  return { resize, update: (delta: number) => planet?.advance(delta) };
}
