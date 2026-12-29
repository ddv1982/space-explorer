import Phaser from 'phaser';
import { fleetCatalog } from '@/config/fleetCatalog';
import { SECTOR_PATHS } from '@/config/flightPaths';
import { getLevelConfig } from '@/config/LevelsConfig';
import { PARTICLE } from '@/systems/effects/particleTextureFactory';
import { farSky, nebula } from '@/systems/flight/farSky';
import { ease, planetOnLeft, projectPassage, projectedSize } from '@/systems/flight/passage';
import { Starfield } from '@/systems/parallax/Starfield';
import { createRunVariation, type SkyVariation } from '@/systems/runVariation';
import { mixColor } from '@/utils/colorUtils';
import { h, mountUiLayer } from '@/ui/dom';
import { createPlanet, createSunlight, expose, glint } from './shared/orbit';

const lerp = Phaser.Math.Linear;

export const transferSeconds = 7;

// Keep the two halves of the projection independent of the duration of a launch from the bay.
export function transferBeat(seconds: number) {
  const cruise = 3;
  return seconds < cruise ? 0.5 * (seconds / cruise) : 0.5 + 0.5 * ((seconds - cruise) / (transferSeconds - cruise));
}

export function preparingFlight(scene: Phaser.Scene) {
  let layer: HTMLElement | undefined;
  const timer = window.setTimeout(() => {
    layer = mountUiLayer();
    layer.append(h('div', { className: 'ui-modal', role: 'status' }, 'Preparing flight…'));
  }, 600);
  const clear = () => {
    window.clearTimeout(timer);
    layer?.remove();
    scene.events.off('shutdown', clear);
  };
  scene.events.once('shutdown', clear);
  return clear;
}

export function approachLandmark(scene: Phaser.Scene, level: number, sky: SkyVariation, left: boolean) {
  const path = SECTOR_PATHS[level - 1].paths[sky.pathIndex];
  const terrain = getLevelConfig(level).terrain;
  // Reserve the matching hulk, foundry and sail silhouettes for live cover.
  if (terrain === 'shadow' || terrain === 'lens' || (terrain === 'sail' && path.landmark === 'yard')) return;
  const model = fleetCatalog.orbit.structures[path.landmark];
  if (!model || !scene.textures.exists(model[0])) return;
  const structure = scene.add
    .image(0, 0, ...model)
    .setDepth(-14)
    .setFlipX(left);
  const side = left ? -1 : 1;
  return (opposite: number, h: number, span: number, approach: number, alpha: number) => {
    const depth = projectedSize(0.19, 0.62, approach) * sky.landmarkScale;
    const width = Math.min(span * depth, structure.frame.cutWidth);
    expose(
      structure,
      opposite + side * span * (0.18 - 0.14 * approach),
      h * (0.28 + 0.92 * approach),
      width,
      (width * structure.height) / structure.width,
      alpha
    )
      ?.setRotation(sky.landmarkRotation + side * (approach - 0.5) * 0.24)
      .setTint(mixColor(0xb9c9de, path.light, 0.38 - 0.24 * approach));
  };
}

/** 0–½ open space, ½–1 approach. The bay also tracks the sky through a negative pre-roll. */
export function createTransfer(scene: Phaser.Scene, from: number, level: number, seed: number, bay = false) {
  // Direct resupply leaves the pilot and jets in place over a new sky.
  if (!bay)
    scene.cameras.main.ignore(scene.children.list.filter((item) => (item as Phaser.GameObjects.Image).depth < 5));
  const { sky } = createRunVariation(seed, level);
  const sector = SECTOR_PATHS[level - 1];
  const path = sector.paths[sky.pathIndex];
  const left = planetOnLeft(path, sky.mirrored);
  const stars = new Starfield(scene, getLevelConfig(level).planetPalette[1], -20, sky.starOffsets);
  const dust =
    scene.textures.exists('nebula-' + level) || scene.textures.exists('stellar-dust')
      ? nebula(scene, level, sky)
      : null;
  // Do not request a streaming hemisphere or switch materials partway through the reveal.
  const body = createPlanet(scene, level, -18.6, left, undefined, seed);
  const light = createSunlight(scene, path.light, left);
  const landmark = approachLandmark(scene, level, sky, left);
  const dawn = glint(scene, -18, path.light, PARTICLE.flare);
  const twin = level === 12 ? glint(scene, -18, 0xffafd7, PARTICLE.flare) : null;
  const ribbons = from === 1 || from === 13 || level === 13;
  const trails = Array.from({ length: 42 }, (_, i) =>
    glint(scene, -19, 0xffffff, ribbons && i % 4 === 0 ? PARTICLE.glow : PARTICLE.spark).setAlpha(0)
  );
  const fade = scene.add.rectangle(0, 0, 1, 1, 0x010514).setOrigin(0).setDepth(20);
  const tint = Phaser.Display.Color.GetColor(...sector.daylight);
  let streaking = false;
  let projection: ReturnType<typeof projectPassage> | undefined;
  let width = 0,
    height = 0;
  const draw = (t: number, delta: number) => {
    const { width: w, height: h } = scene.scale;
    // Combat subtracts flightInset in world space and scrolls the camera by the same amount.
    if (!projection || width !== w || height !== h) {
      width = w;
      height = h;
      projection = projectPassage(path, 0, sky.mirrored, w, h);
    }
    const { x, y, diameter, span, side, sunX, sunY } = projection;
    const rush = ease(t * 5) * ease((0.55 - t) * 4);
    const blend = ease(t * 2);
    const colour = mixColor(SECTOR_PATHS[from - 1].weather.tint, sector.weather.tint, blend);
    stars.resize(w, h);
    stars.scroll(delta * (1.8 + rush * 11));
    if (dust) {
      farSky(dust, sky, w, h, 0, 0, 1 - blend);
      dust
        .setTint(mixColor(colour, sky.tint, blend))
        .setAlpha(lerp(from === 8 || level === 8 ? 0.1 : 0.32, 0.65, blend));
    }
    if (rush || streaking) {
      streaking = rush > 0;
      for (let i = 0; i < trails.length; i++) {
        const z = (i * 0.37 + t * 3.6) % 1;
        const angle =
          i * 2.4 + sky.landmarkRotation + (level === 10 ? z * 0.34 : from === 10 ? z * 0.34 * (1 - blend) : 0);
        const r = 0.11 + z * z * 0.64;
        const dx = Math.cos(angle) * w,
          dy = Math.sin(angle) * h;
        const band = ribbons && i % 4 === 0;
        expose(
          trails[i],
          w / 2 + r * dx,
          h * 0.43 + r * dy,
          3 + span * z * rush * (band ? 0.8 : 0.14),
          band ? span * (level === 13 ? 0.09 : 0.03) : 1 + z * 2,
          rush * z * ease((1 - z) * 5)
        )
          ?.setRotation(Math.atan2(dy, dx))
          .setTint(colour);
      }
    }
    const arrival = ease((t - 0.5) / 0.43);
    const visible = ease((t - 0.5) * 10);
    const arc = Math.sin(Math.PI * arrival);
    const cx = lerp(w * (0.5 + side * 0.21), x, arrival) - side * span * 0.11 * arc;
    const cy = lerp(h * 0.38, y, arrival) - span * 0.12 * arc;
    const d = lerp(span * 0.012, diameter, arrival);
    body?.(cx, cy, d, tint, visible, delta);
    light.update(cx, cy, d, body ? visible * (level === 8 ? 0.32 : 0.8) : 0, 0, sunX + 0.055 * arc, sunY - 0.1 * arc);
    const flare = visible * (1 - arrival * 0.8);
    const size = span * (level === 14 ? 0.68 : 0.39);
    expose(dawn, light.sun.x, light.sun.y, size, size * 0.34, flare);
    expose(twin, light.sun.x - side * span * 0.13, light.sun.y + span * 0.07, size, size * 0.22, flare * 0.74);
    landmark?.(left ? w : 0, h, span, 0, 0.43 * arrival);
    fade.setDisplaySize(w, h).setAlpha(ease((t - 0.92) / 0.08));
    return side;
  };
  if (!bay) draw(0, 0);
  return draw;
}
