import { coastline, front } from './plates';
import Phaser from 'phaser';
import { surfaces, type Surface } from '@/config/surfaces';
import { surfaceDetail, type Conditions } from './climate';

export function daylight(scene: Phaser.Scene, world: Surface) {
  const level = surfaces.indexOf(world) + 1;
  const lava = world.event === 'embers';
  const fragmentSource: string = scene.cache.text.get('landscape');
  const sky = scene.add
    .shader(
      { name: 'SurfaceDay', fragmentSource, initialUniforms: { uSky: 0, uFlow: 1, uFront: 2, uRefuge: 3, uStone: 4 } },
      0,
      0,
      1,
      1,
      [front, 'surface-flow', front, front, 'surface-basalt']
    )
    .setDepth(-5);
  const stream = coastline(scene, level, sky);
  const light = [1, 0, 0, 1],
    view = [1, 1, 0, 0];
  const weather = [0, Number(world.event === 'garden' || world.event === 'shoal'), 0, 0];
  const motion = [0, 0, 0, 0],
    regions = [0, 0, 0, Number(lava)];
  // Use the same screen-space transition as the shader for moving silhouettes.
  function weight(region: number, x: number) {
    const u = Phaser.Math.Clamp((x - view[2]) / view[0], 0, 1) * 0.62;
    const a = Phaser.Math.SmoothStep(regions[0] + u, 0.28, 0.72);
    const b = Phaser.Math.SmoothStep(regions[1] + u, 0.28, 0.72);
    return region === 0 ? 1 - a : region === 1 ? a - b : b;
  }
  return (
    hour: number,
    travel: number,
    zoom: number,
    time: number,
    conditions?: Conditions,
    restore = 0,
    entry = 0,
    inside = false
  ) => {
    const { width: w, height: h } = scene.scale;
    const detail = conditions?.detail ?? surfaceDetail();
    const flash = conditions?.flash ?? 0;
    const angle = ((hour - 6) * Math.PI) / 12;
    const day = Phaser.Math.Clamp(0.5 + Math.sin(angle) * 1.8, 0, 1);
    const dusk = Math.max(0, 1 - Math.abs(Math.sin(angle)) * 1.65);
    const sun = 0.5 - 0.39 * Math.cos(angle);
    const remote = stream(travel);
    const cover = Math.max(w * 0.5, h) * zoom;
    view[0] = w / (cover * 2);
    view[1] = h / cover;
    view[2] = (1 - view[0]) * (0.15 + 0.7 * Phaser.Math.Clamp((travel + 3000) / 19800, 0, 1));
    // If streaming is late or fails, keep the middle painting and its own maps.
    regions[0] = remote ? 1 : (travel - 4800) / 1230;
    regions[1] = remote ? (travel - 10400) / 1330 : -1;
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
    sky
      .setUniform('uTunnel', inside ? travel : 0)
      .setUniform('uWeather', weather)
      .setUniform('uMotion', motion)
      .setUniform('uRegion', regions)
      .setPosition(w / 2, h / 2)
      .setScale(w, h)
      .setUniform('uLight', light)
      .setUniform('uView', view);
    return {
      sun,
      day: inside ? 0.17 : day,
      dusk,
      view,
      angle: Math.max(0, Math.sin(angle)),
      detail,
      time,
      inside,
      weight,
      surge,
      flash,
      heat: lava ? (0.34 + 0.66 * surge) * (1 - day * 0.72) : 0,
      reflection: sky.textures[travel < 5300 ? 0 : travel < 10900 ? 2 : 3],
    };
  };
}

export type Light = ReturnType<ReturnType<typeof daylight>>;
