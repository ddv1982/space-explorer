import { tinted, mixColor } from '@/utils/colorUtils';
import { bankRate, coreRate, cyclones } from '@/config/cyclones';
import { canyon } from '@/systems/exploration/geography/embers';
import { Clamp, Linear, SmoothStep } from './math';
import { valleyPosition } from '@/systems/exploration/forces';
import { sights } from '@/config/sights';
import { trails } from '@/config/trails';
import { circumference, landings, offsetTo, nearestLanding } from '@/systems/exploration/survey';
import { backdrop, coastline, plates, skyWidth } from './plates';
import Phaser from 'phaser';
import { surfaces, type Surface } from '@/config/surfaces';
import { surfaceShaders } from '@/config/surfaceShaders';
import { waterMotion } from '@/config/water';
import type { WeatherFront } from '@/systems/exploration/weatherFront';
import { hasRain, rgb, surfaceDetail } from './climate';
import { air, headroom, spectra } from '@/config/surfaceLighting';

/** What moonlight leaves of a metal's own colour on this world. */
export function nightTint(event: Surface['event'], day: number) {
  return mixColor(mixColor(0xffffff, tinted(air[event][1], 150), 0.7), 0xffffff, day);
}

export interface LandscapeState {
  returning?: boolean;
  conditions?: WeatherFront;
  restore?: number;
  entry?: number;
  branch?: number;
  progress?: number;
  repaired?: boolean;
  moment?: number;
  response?: number;
  eclipse?: number;
  reply?: number;
}
const calmSky: LandscapeState = {};

export function topInset(event: Surface['event'], region: number, blend: number, height: number) {
  const centre = (1 - height) / 2;
  const limits = headroom[event];
  if (!limits) return centre;
  const t = SmoothStep(blend, -0.26, 0.64);
  return Linear(Math.min(centre, limits[region]), Math.min(centre, limits[(region + 1) % 3]), t);
}

export function daylight(scene: Phaser.Scene, world: Surface, ports = 0) {
  const { event } = world;
  const level = surfaces.indexOf(world) + 1;
  const viewpoint = sights[event][0][0];
  const subject = event === 'shoal' ? 0.21 : event === 'suns' ? 0.527 : 0.5;
  const lava = event === 'embers';

  // One bounded sky pass feeds the view and all water. Phaser owns the
  // render texture and destroys it with its shader on scene shutdown.
  // The target survives the entire visit. Transient load only changes the
  // weather detail, so a busy arrival cannot leave a permanently soft sky.
  const width = skyWidth(scene);
  const landing = plates.findIndex((key) => scene.textures.exists(key));
  const initial = plates[landing];
  // Phaser caches programs by source. Specialize the two expensive polar skies,
  // but share one program across the rest of the atlas and never switch at a seam.
  const planet = event === 'shoal' || event === 'leviathan' ? `${level}.0` : 'uWorld.x';
  const dayPlanet = event === 'shoal' || event === 'leviathan' ? `${level}.0` : 'uTrail.y';
  const fullDome = world.strata.wet || event === 'migration' || event === 'suns';
  const skimmerBand = event === 'leviathan' || event === 'nursery';
  const band = [0, 1];
  const dome = scene.add
    .shader(
      {
        name: 'SurfaceFirmament',
        fragmentSource: surfaceShaders.worldIds + `#define PLANET ${planet}\n` + surfaceShaders.firmament,
        initialUniforms: { uSky: 0, uFlow: 1, uNext: 2, uAir: 3, uCyclone: 4 },
      },
      0,
      0,
      width,
      width / 2,
      backdrop(scene, initial, initial)
    )
    .setDepth(-6)
    .setRenderToTexture('surface-sky-light');
  const [fill, rim, sunset] = spectra[event];
  dome
    .setUniform('uFill', rgb(fill))
    .setUniform('uRim', rgb(rim))
    .setUniform('uSunset', rgb(sunset))
    .setUniform('uBand', band);
  const stream = coastline(scene, level, dome, landing);
  window.addEventListener('online', stream.reconnect);
  dome.once(Phaser.GameObjects.Events.DESTROY, () => {
    window.removeEventListener('online', stream.reconnect);
    stream.destroy();
  });
  const turn = [0, 0],
    eye = [0, 0];
  const stormArt = event === 'leviathan' && scene.textures.exists('surface-cyclones');
  // Outside the cloud discs both sky and reflection use the original painting.
  if (!stormArt) dome.setUniform('uEye', [-2, -2]);
  let circulation = 0;
  let previous = 0;
  const motion = waterMotion[event];
  const water = [0, 0, motion[3], Number(hasRain(event))];
  const effects = [0, 0, 0, 0];
  const air = [0, 0, 0, 0];
  const solar = [0, 0, 0, 0],
    climate = [0, 0, 0, 0],
    place = [level, 0, 0, 0];
  const valley = event === 'shoal' && scene.textures.exists('surface-grotto');
  const interior = valley
    ? 'surface-grotto'
    : lava && scene.textures.exists('surface-basalt')
      ? 'surface-basalt'
      : null;
  const sky = scene.add
    .shader(
      {
        name: 'SurfaceDay',
        fragmentSource: surfaceShaders.worldIds + `#define PLANET ${dayPlanet}\n` + surfaceShaders.landscape,
        initialUniforms: { uAir: 0, uDome: 1, uInterior: interior ? 2 : 1 },
      },
      0,
      0,
      1,
      1,
      interior ? ['surface-air', 'surface-sky-light', interior] : ['surface-air', 'surface-sky-light']
    )
    .setDepth(-5)
    .setUniform('uRim', rgb(rim))
    .setUniform('uSunset', rgb(sunset));

  const trail = [0, level, 0, 0];
  const { path } = trails[event];
  sky.setUniform('uCave', Number(path === 'cave' || path === 'inversion'));
  const light = [1, 0, 0, 1],
    view = [1, 1, 0, 0];
  const weather = [0, 0, 0];
  // Use the same screen-space transition as the shader for moving silhouettes.
  function weight(region: number, x: number) {
    const u = Clamp((x - view[2]) / view[0], 0, 1) * 0.62;
    const a = SmoothStep(place[2] + u, 0.36, 0.64);
    return region === place[1] ? 1 - a : region === (place[1] + 1) % 3 ? a : 0;
  }
  const frame = {
    returning: false,
    wind: 0,
    wetness: 0,
    shelter: 0,
    resonance: 0,
    hour: 0,
    sun: 0,
    shade: 1,
    day: 0,
    dusk: 0,
    view,
    angle: 0,
    detail: false,
    time: 0,
    weight,
    storm: 0,
    eyeX: 0,
    eyeY: 0,
    cyclone: 0,
    turn: 0,
    swell: 0,
    // Logical pixels at the young animal and the intensity of its wake.
    school: [0, 0, 0],
    // Survey radiance (RGB) and distance from the left edge in road units.
    sites: [
      [0, 0, 0, -256],
      [0, 0, 0, -256],
    ],
    ice: [0, 0, 0, 0],
    rig: [0, 0, 0, 0],
    breach: 0,
    surge: 0,
    lightning: 0,
    strikeX: 0.5,
    flash: 0,
    heat: 0,
    restored: 0,
    reflection: scene.textures.get('surface-sky-light'),
    // The living aurora: where it is in the frame, how much light it casts and how quiet it makes the world.
    aura: { x: 0.5, power: 0, hush: 0, gaze: false, busy: false },
    awaken(alive: number[]) {
      dome.setUniform('uAlive', alive);
    },
    scan(power: number) {
      sky.setUniform('uSweep', power).setUniform('uRig', frame.rig);
    },
    coverGround(top: number) {
      sky.setUniform('uCovered', top);
      syncBand(top);
    },
  };
  function syncBand(covered: number) {
    if (fullDome) {
      band[0] = 0;
      band[1] = 1;
    } else if (skimmerBand) {
      // Allow .011 of vertical displacement times 1.7 swell, plus linear filtering.
      band[0] = view[3] - 0.025;
      band[1] = view[3] + view[1] + 0.025;
    } else if (lava) {
      // Cinderreach's glass overlay reads uDome from y = 0.43 upward.
      band[0] = Math.min(0.42, view[3] + (1 - covered) * view[1]) - 0.025;
      band[1] = 1;
    } else {
      // Dry worlds read uDome only through SurfaceDay above the opaque ground.
      band[0] = view[3] + (1 - covered) * view[1] - 0.015;
      band[1] = view[3] + view[1] + 0.015;
    }
    dome.setUniform('uBand', band);
  }
  sky.setUniform('uCovered', 1).setUniform('uSweep', 0);
  return (
    hour: number,
    travel: number,
    zoom: number,
    time: number,
    {
      conditions,
      returning = false,
      restore = 0,
      entry = 0,
      branch = 0,
      progress = 0,
      repaired = false,
      moment = 1,
      response = 0,
      eclipse = 0,
      reply = 0,
    }: LandscapeState = calmSky
  ) => {
    const { width: w, height: h } = scene.scale;
    const detail = surfaceDetail();
    const shelter = branch ? (conditions?.shelter ?? 0) : 0;
    frame.returning = returning;
    frame.wind = time ? (conditions?.wind ?? 0) : 0;
    frame.wetness = water[3] ? (conditions?.wetness ?? 0) : 0;
    frame.shelter = shelter;
    frame.resonance = response * branch;
    const flash = detail && time ? (conditions?.lightning ?? 0) : 0;
    const angle = ((hour - 6) * Math.PI) / 12;
    const gorge = lava && conditions && interior ? canyon(travel) : 0;
    const day = SmoothStep(Math.sin(angle), -0.34, 0.34) * (1 - 0.9 * eclipse);
    const dusk = Math.max(0, 1 - Math.abs(Math.sin(angle)) * 1.65);
    const sun = 0.5 - 0.39 * Math.cos(angle);
    const { pair, blend } = stream(travel);
    const cover = Math.max(w * 0.5, h) * zoom * 1.12;
    view[0] = w / (cover * 2);
    view[1] = h / cover;
    const orbit = travel / circumference;
    // On a portrait screen the natural travelling crop can miss the
    // subject entirely. Ease onto it before the Frame action is available.
    const region = nearestLanding(travel);
    const arrival = region === 1 && event === 'shoal' ? 0.73 : 0.5;
    const centre = Clamp(arrival - view[0] * 0.5, 0, 1 - view[0]);
    const drift = (1 - view[0]) * (0.5 - 0.36 * Math.sin(orbit * Math.PI * 6));
    const away = SmoothStep(Math.abs(offsetTo(landings[region], travel)), 90, 1550);
    const pan = centre + (drift - centre) * away;
    const focus = Clamp(subject - view[0] * 0.5, 0, 1 - view[0]);
    const approach = SmoothStep(Math.abs(travel - viewpoint), 155, 1250);
    view[2] = focus + (pan - focus) * approach;
    // Hold the landmark in the portrait crop throughout the playable span.
    const focal = trails[event].focus;
    if (focal) view[2] += branch * (Clamp(focal - view[0] * 0.5, 0, 1 - view[0]) - view[2]);
    const peak = moment < 1 ? Math.sin(moment * Math.PI) ** 2 : 0;
    const surge =
      lava && time > 0
        ? Math.max(peak, (0.5 - 0.5 * Math.cos(time * 0.51)) ** 8, branch * 4 * progress * (1 - progress))
        : 0;
    const top = topInset(event, pair, blend, view[1]);
    // The shader samples upwards from the bottom. Wildlife uses screen Y.
    view[3] = 1 - view[1] - top;
    light[0] = day;
    light[1] = dusk;
    light[2] = sun;
    light[3] = w / h;
    weather[0] = entry;
    weather[1] = water[3] && time ? (conditions?.rainbow ?? 0) : 0;
    weather[2] = surge;
    trail[0] = valley ? shelter : branch;
    trail[2] = progress;
    trail[3] = valley ? valleyPosition(travel) : travel;
    solar[0] = day;
    solar[1] = dusk;
    solar[2] = sun;
    climate[0] = time;
    climate[1] = orbit;
    climate[2] = conditions?.storm ?? 0;
    climate[3] = event === 'dawn' ? ports / surfaces.length : restore;
    place[1] = pair;
    place[2] = blend;
    place[3] = Number(detail && time > 0);
    // Keep cloud shadows continuous across the wrap and across quality tiers.
    const wind = time * 0.24 + level;
    const coverAtRover = Math.sin(wind - orbit * Math.PI * 10);
    frame.shade = 1 - 0.34 * eclipse - (0.14 + 0.13 * climate[2]) * SmoothStep(coverAtRover, 0.08, 1);
    effects[0] = frame.shade;
    const lamp = (0.568 - view[2]) / view[0];
    effects[1] =
      event === 'shoal' && lamp > 0 && lamp < 1 && (lamp - 0.46) * reply > 0 ? Math.abs(reply) * (1 - day) : surge;
    effects[2] = Number(repaired);
    effects[3] = flash;
    // Modulate amplitude, never elapsed time. Changing weather or crossing
    // a boundary must not jump the phase of a wave already in motion.
    const calm = 0.84 + 0.16 * Math.sin(time * 0.32 + level);
    const strength = calm + climate[2] * (1.7 - calm);
    water[0] = motion[pair] * strength;
    water[1] = motion[(pair + 1) % 3] * strength;
    frame.swell = Linear(water[1], water[0], weight(pair, view[2] + view[0] * 0.5));
    if (stormArt) {
      // Rewind to a reproducible sky for Still and replay. Subtracting
      // elapsed time at today's wind speed cannot undo a changing wind.
      if (time < previous) previous = circulation = turn[1] = 0;
      const dt = time - previous;
      previous = time;
      circulation += dt * coreRate(climate[2]);
      turn[0] = circulation % (2 * Math.PI);
      turn[1] = (turn[1] + dt * bankRate(climate[2])) % (2 * Math.PI);
      // Move the eye across the whole front, not the narrow band of
      // pixels at the camera centre. Reversing must retrace the same path.
      const [west, east] = cyclones;
      const mix = pair === 0 ? SmoothStep(blend, -0.26, 0.64) : Number(pair === 1);
      eye[0] = Linear(west.x, east.x, mix);
      eye[1] = Linear(west.y, east.y, mix);
      frame.cyclone = 1 - weight(2, eye[0]);
      frame.eyeX = (eye[0] - view[2]) / view[0];
      frame.eyeY = (eye[1] - top) / view[1];
      frame.turn = circulation;
      dome.setUniform('uEye', eye).setUniform('uTurn', turn);
    }
    // The visual blue hour starts well before direct sunlight. The journal
    // clock, solar elevation and triggers still use the original day curve.
    if (event === 'shoal') dome.setUniform('uTwilight', SmoothStep(1 - Math.abs(Math.sin(angle)), 0, 0.7));
    const fork = conditions?.model.fork ?? 0.5;
    frame.strikeX = Linear(0.26 + fork * 0.52, frame.eyeX + 0.21 * (fork - 0.5), frame.cyclone);
    solar[3] = view[2] + frame.strikeX * view[0];
    air[0] = frame.wind;
    air[1] = frame.wetness;
    air[2] = Number(returning);
    air[3] = branch;
    dome
      .setUniform('uLife', air)
      .setUniform('uWater', water)
      .setUniform('uMoment', moment)
      .setUniform('uEclipse', eclipse)
      .setUniform('uEffects', effects)
      .setUniform('uSun', solar)
      .setUniform('uClimate', climate)
      .setUniform('uWorld', place)
      .setUniform('uView', view);
    syncBand(1);
    sky
      .setUniform('uCanyon', gorge)
      .setUniform('uTrail', trail)
      .setUniform('uResponse', response)
      .setUniform('uWeather', weather)
      .setUniform('uClimate', climate)
      .setPosition(w / 2, h / 2)
      .setScale(w, h)
      .setUniform('uLight', light)
      .setUniform('uView', view);
    frame.restored = repaired || restore === 1 ? 1 : 0.35 * restore;
    frame.hour = hour;
    frame.sun = sun;
    frame.day = day * (1 - 0.76 * shelter - 0.66 * gorge);
    frame.shade *= 1 - 0.25 * shelter - 0.54 * gorge;
    frame.dusk = dusk;
    frame.angle = Math.max(0, Math.sin(angle));
    frame.detail = detail;
    frame.time = time;
    frame.storm = climate[2];
    frame.surge = surge;
    frame.lightning = conditions?.lightning ?? 0;
    frame.flash = flash;
    frame.heat = lava ? (0.34 + 0.66 * surge) * (1 - day * 0.72) : 0;

    return frame;
  };
}

export type Light = ReturnType<ReturnType<typeof daylight>>;
