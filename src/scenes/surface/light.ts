import { trails } from '@/config/trails';
import { circumference } from '@/systems/exploration/survey';
import { backdrop, coastline, plates } from './plates';
import Phaser from 'phaser';
import { surfaces, type Surface } from '@/config/surfaces';
import { surfaceDetail, type Conditions } from './climate';

export function hasFoliage(world: Surface) {
  return world.event === 'garden' || world.event === 'shoal' || world.event === 'nursery';
}

export function daylight(scene: Phaser.Scene, world: Surface) {
  const level = surfaces.indexOf(world) + 1;
  const foliage = hasFoliage(world);
  const lava = world.event === 'embers';
  const fragmentSource: string = scene.cache.text.get('landscape');
  const current = plates.find((key) => scene.textures.exists(key))!;
  const sky = scene.add
    .shader(
      { name: 'SurfaceDay', fragmentSource, initialUniforms: { uSky: 0, uFlow: 1, uFront: 2, uStone: 3, uAir: 4 } },
      0,
      0,
      1,
      1,
      backdrop(current, current)
    )
    .setDepth(-5);
  const stream = coastline(scene, level, sky);
  const trail = [0, level, 0, 0];
  const path = trails[world.event].path;
  sky.setUniform('uCave', Number(path === 'cave' || path === 'inversion'));
  const light = [1, 0, 0, 1],
    view = [1, 1, 0, 0];
  const weather = [0, Number(world.event === 'garden' || world.event === 'shoal'), 0, 0];
  const motion = [0, 0, 0, 0],
    regions = [0, 0, 0, Number(lava)];
  // Use the same screen-space transition as the shader for moving silhouettes.
  function weight(region: number, x: number) {
    const u = Phaser.Math.Clamp((x - view[2]) / view[0], 0, 1) * 0.62;
    const a = Phaser.Math.SmoothStep(regions[0] + u, 0.28, 0.72);
    return region === regions[1] ? 1 - a : region === (regions[1] + 1) % 3 ? a : 0;
  }
  const frame = {
    hour: 0,
    sun: 0,
    shade: 1,
    breeze: 0,
    day: 0,
    dusk: 0,
    view,
    angle: 0,
    detail: false,
    time: 0,
    inside: false,
    weight,
    storm: 0,
    surge: 0,
    flash: 0,
    heat: 0,
    get paintings() {
      return sky.textures;
    },
    blend: -1,
    get reflection() {
      return sky.textures[this.blend < 0.19 ? 0 : 2];
    },
    scan(power: number) {
      sky.setUniform('uSweep', power);
    },
    coverGround(top: number) {
      sky.setUniform('uCovered', top);
    },
  };
  sky.setUniform('uCovered', 1).setUniform('uSweep', 0);
  return (
    hour: number,
    travel: number,
    zoom: number,
    time: number,
    conditions?: Conditions,
    restore = 0,
    entry = 0,
    inside = false,
    branch = 0,
    awakened = false
  ) => {
    const { width: w, height: h } = scene.scale;
    const detail = conditions?.detail ?? surfaceDetail();
    const flash = conditions?.flash ?? 0;
    const angle = ((hour - 6) * Math.PI) / 12;
    const day = Phaser.Math.Clamp(0.5 + Math.sin(angle) * 1.8, 0, 1);
    const dusk = Math.max(0, 1 - Math.abs(Math.sin(angle)) * 1.65);
    const sun = 0.5 - 0.39 * Math.cos(angle);
    const { pair, blend } = stream(travel);
    const cover = Math.max(w * 0.5, h) * zoom;
    view[0] = w / (cover * 2);
    view[1] = h / cover;
    view[2] = (1 - view[0]) * (0.5 - 0.35 * Math.cos((travel * 2 * Math.PI) / circumference));
    regions[0] = blend;
    regions[1] = pair;
    const surge = lava && time > 0 ? (0.5 - 0.5 * Math.cos(time * 0.51)) ** 8 : 0;
    regions[2] = surge;
    view[3] = (1 - view[1]) * 0.5;
    light[0] = day;
    light[1] = dusk;
    light[2] = sun;
    light[3] = w / h;
    motion[0] = time;
    motion[1] = Number(detail && time > 0);
    // Only recover contrast when the backing buffer magnifies the paintings.
    motion[2] = detail ? Phaser.Math.Clamp(scene.game.canvas.height / (887 * view[1]) - 1, 0, 0.72) : 0;
    motion[3] = conditions?.storm ?? 0;
    weather[0] = flash;
    weather[2] = restore;
    weather[3] = entry;
    trail[0] = branch;
    trail[2] = Number(awakened);
    trail[3] = travel;
    // Keep cloud shadows continuous across the wrap and across quality tiers.
    const orbit = travel / circumference;
    const wind = time * 0.24 + level;
    const coverAtRover = Math.sin(wind - orbit * Math.PI * 10);
    frame.shade = 1 - (0.19 + 0.15 * motion[3]) * Phaser.Math.SmoothStep(coverAtRover, 0.08, 1);
    frame.breeze =
      foliage && time ? (0.023 + 0.037 * motion[3]) * (Math.sin(time * 1.83) + 0.33 * Math.sin(time * 4.1)) : 0;
    sky.setUniform('uOrbit', orbit).setUniform('uShade', frame.shade);
    sky
      .setUniform('uTrail', trail)
      .setUniform('uTunnel', inside ? travel : 0)
      .setUniform('uWeather', weather)
      .setUniform('uMotion', motion)
      .setUniform('uRegion', regions)
      .setPosition(w / 2, h / 2)
      .setScale(w, h)
      .setUniform('uLight', light)
      .setUniform('uView', view);
    frame.hour = hour;
    frame.sun = sun;
    frame.day = inside ? 0.17 : day;
    frame.dusk = dusk;
    frame.angle = Math.max(0, Math.sin(angle));
    frame.detail = detail;
    frame.time = time;
    frame.inside = inside;
    frame.storm = motion[3];
    frame.surge = surge;
    frame.flash = flash;
    frame.heat = lava ? (0.34 + 0.66 * surge) * (1 - day * 0.72) : 0;
    frame.blend = blend;
    return frame;
  };
}

export type Light = ReturnType<ReturnType<typeof daylight>>;
