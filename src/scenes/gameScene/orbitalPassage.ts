import { fleetCatalog } from '@/config/fleetCatalog';
import { createPanorama } from '../shared/panorama';
import { combatWidth, flightInset } from '@/utils/flightFrame';
import Phaser from 'phaser';
import { getLevelConfig } from '@/config/LevelsConfig';
import { SECTOR_PATHS } from '@/config/flightPaths';
import type { ParallaxBackground } from '@/systems/ParallaxBackground';
import { dimCombat } from '@/config/visualQuality';
import { getBackgroundMotion } from '@/config/motionSettings';
import { ease, planetOnLeft, projectPassage, projectedSize } from '@/systems/flight/passage';
import { PARTICLE } from '@/systems/effects/particleTextureFactory';
import { createSeededRandom } from '@/utils/seededRandom';
import { withCanvasTexture } from '@/utils/generatedTexture';
import { flightMoon } from '../planetIntermission/planetPortraits';
import { createEncounters } from './orbitalEncounters';
import { createPlanet, createSunlight, expose, glint } from '../shared/orbit';
import { mixColor } from '@/utils/colorUtils';
import { prefersReducedMotion } from '@/utils/device';

// Depth increases towards the pilot. Only the two outer strips receive near-field objects.
function createDrift(scene: Phaser.Scene, seed: string, dense: boolean, ice: boolean, light: number) {
  const random = createSeededRandom(seed);
  const rocks = Array.from({ length: dense ? 38 : 14 }, (_, i) => {
    const near = i < 3;
    const sprite = scene.add.image(0, 0, 'asteroid-texture', String(i % 4)).setDepth(near ? -13.5 : -15);
    sprite.setLighting(false);
    return { sprite, near, side: i % 2 ? 1 : -1, start: random(), lane: random(), angle: random() * Math.PI * 2 };
  });
  return (
    p: number,
    w: number,
    h: number,
    span: number,
    eclipse: number,
    origin: number,
    bearing: number,
    visibility: number
  ) => {
    for (const { sprite, near, side, start, lane, angle } of rocks) {
      // A single ribbon crossing the two outer strips. The omitted middle
      // frames the physical hull, even on a phone. Keep its axis on the
      // bearing of this pass while the near edge overtakes the far end.
      const offset = bearing ? 0.21 + start * 0.15 - side * bearing * 0.44 : start;
      const t = (offset + p * (near ? 3.8 : 1.24)) % 1;
      const z = 1 / (1 - 0.61 * t);
      const radius = Math.min(128, span * (near ? 0.075 : 0.009 + lane * 0.014) * z);
      const inset = near ? 0.026 : bearing ? 0.03 + lane * 0.08 : 0.055 + lane * 0.21;
      const x = origin + w / 2 + side * (w / 2 - span * (inset + 0.045 * (1 - t)) + radius * 0.36);
      const y = h * (t * 1.52 - 0.26);
      const visible = y + radius > 0 && y - radius < h && !(bearing && near && w < h);
      sprite.setVisible(visible);
      if (visible) {
        const nearTint = near ? 0x53617b : ice ? 0xb9ddff : 0x99949a;
        const fade = (0.28 + 0.4 * t) * (1 - 0.55 * eclipse) * ease(t * 7) * ease((1 - t) * 7);
        expose(sprite, x, y, radius * 2, radius * 2, visibility * fade)
          ?.setTint(mixColor(nearTint, light, 0.24 * t))
          .setRotation(angle + side * t * 0.32);
      }
    }
  };
}

/** A soft exposure mask keeps the flight corridor dark even during a low pass over snow or cloud. */
function flightShade(scene: Phaser.Scene) {
  const key = withCanvasTexture(scene, 'flight-shade', 512, 256, (g, w, h) => {
    const lateral = g.createLinearGradient(0, 0, w, 0);
    for (const [x, a] of [
      [0, 0.09],
      [0.16, 0.09],
      [0.31, 0.42],
      [0.43, 0.69],
      [0.57, 0.69],
      [0.69, 0.42],
      [0.84, 0.09],
      [1, 0.09],
    ])
      lateral.addColorStop(x, `rgba(1,6,20,${a})`);
    g.fillStyle = lateral;
    g.fillRect(0, 0, w, h);
    const v = g.createLinearGradient(0, 0, 0, h);
    v.addColorStop(0, '#000410b0');
    v.addColorStop(0.24, '#00041000');
    v.addColorStop(0.64, '#00041008');
    v.addColorStop(1, '#000410cb');
    g.fillStyle = v;
    g.fillRect(0, 0, w, h);
  });
  // Shade scenery, including drift and structures, but leave survey targets (-12) clear.
  return scene.add.image(0, 0, key).setDepth(-13);
}

export function createOrbitalPassage(scene: Phaser.Scene, level: number, parallax: ParallaxBackground, seed: number) {
  const { sky } = parallax;
  const { terrain } = getLevelConfig(level);
  const sector = SECTOR_PATHS[level - 1];
  const path = sector.paths[sky.pathIndex];
  const [red, green, blue] = sector.daylight;
  // Preserve hue at peak exposure. An overflowing channel wraps in Phaser's packed tint.
  const ceiling = Math.min(1.05, 255 / Math.max(red, green, blue));
  const { track, landmark, light } = path;
  const mirror = sky.mirrored;
  const left = planetOnLeft(path, mirror);
  const world = createPlanet(scene, level, -18.6, left, track, seed);
  const departure = level === 1 ? 6 : level - 1;
  const moonLevel = flightMoon(level, path);
  const previous = moonLevel === departure ? undefined : createPlanet(scene, departure, -19.45, !left);
  const quiet = terrain === 'lens' || terrain === 'shadow';
  const wreck = terrain === 'wreck';
  const traffic = quiet || wreck ? null : createPanorama(scene, level, seed, left ? 1 : -1);
  const moon = moonLevel ? createPlanet(scene, moonLevel, -17.7, !left) : undefined;
  const encounters = createEncounters(scene, path, seed, left, quiet || terrain === 'vent');
  const { signal } = sector;
  const escape = quiet ? 0.28 : [0.41, 0.7, 0.92][sky.pathIndex];
  const { sun, update: illuminate } = createSunlight(scene, light, left, escape);
  const shine = (key: string, depth: number) =>
    scene.add.image(0, 0, key).setDepth(depth).setBlendMode(Phaser.BlendModes.ADD);
  const mist = glint(scene, -21.5, light);
  const binary = terrain === 'mirror' ? glint(scene, -18.28, 0xffafd7, PARTICLE.flare) : null;
  const sunrise = glint(scene, -18.27, light);
  const corona = track === 'eclipse' ? glint(scene, -18.94, light) : null;
  // A buried arcology clears the near ring as the camera passes its edge.
  const spire =
    track === 'rings' && seed % 2 === 0
      ? scene.add.image(0, 0, 'frontier', '0').setDepth(-16.1).setTint(0x9caec9)
      : null;
  const band =
    track === 'rings' && scene.textures.exists('ice-plane') ? shine('ice-plane', -16).setFlipX(mirror) : null;
  const aurora =
    ((terrain === 'calf' && landmark === 'aurora') ||
      (terrain === 'aurora' && !scene.textures.exists('weather-curtain'))) &&
    scene.textures.exists('aurora')
      ? shine('aurora', -16).setFlipX(left)
      : null;
  const cloud =
    (landmark === 'ash' || landmark === 'dust') && scene.textures.exists('plume')
      ? shine('plume', -16).setTint(light).setFlipX(!left)
      : null;
  const singularity =
    landmark === 'lens' && scene.textures.exists('singularity')
      ? scene.add
          .image(0, 0, 'singularity')
          .setDepth(-18.05)
          .setAngle(left ? 12 : -12)
      : null;
  // Reserve the matching hulk, foundry and sail silhouettes for live cover.
  const model = quiet || (terrain === 'sail' && landmark === 'yard') ? null : fleetCatalog.orbit.structures[landmark];
  const structure = model ? scene.add.image(0, 0, ...model) : null;
  structure?.setDepth(-14).setTint(0x9caeca).setFlipX(left);
  const dense = ['ore', 'ice', 'wreck', 'ash'].includes(landmark) || terrain === 'nest';
  const drift = quiet
    ? null
    : createDrift(scene, `depth-${seed}-${level}`, dense, landmark === 'ice' || track === 'rings', light);
  const shade = flightShade(scene);
  // Freeze the current composition when switched off. Re-enabling advances from that exact pose.
  let progress = getBackgroundMotion() === 'still' ? 0.49 : 0;
  let pose: ReturnType<typeof projectPassage>;
  // The gold solar tiles already approach white. Preserve their surface detail.
  const solar = sector.weather.field === 'solar';
  let lastContrast: ReturnType<typeof dimCombat.get> | undefined;
  let lastProgress = 0,
    lastWidth = 0,
    lastHeight = 0;
  function layout(actual: number, illumination: number, bearing: number, visibility: number) {
    const glide = getBackgroundMotion() === 'glide';
    if (glide && actual > lastProgress) {
      const rate = Math.min(1, (1 - progress) / (1 - lastProgress));
      progress += rate * (actual - lastProgress);
    }
    lastProgress = actual;
    const p = progress;
    const w = Number(scene.scale.width),
      h = Number(scene.scale.height);
    const contrast = dimCombat.get();
    if (!glide && w === lastWidth && h === lastHeight && contrast === lastContrast) return;
    lastContrast = contrast;
    const dim = contrast === 'on';
    shade.setAlpha(dim || quiet || terrain === 'storm' ? 1 : 0.52);
    lastWidth = w;
    lastHeight = h;
    const origin = -flightInset(scene.scale);
    pose = projectPassage(path, p, mirror, w, h);
    pose.x += origin;
    const { x, y, diameter: d, span, side, eclipse, strength, sunX, sunY } = pose;
    const opposite = origin + (left ? w : 0);
    const transit = Math.sin(p * Math.PI) ** 2;
    const approach = ease(p);
    parallax.pan(approach);
    const gain = dim ? 0.85 : solar ? 1.05 : 1.23;
    // Measure the satellite's path in planet radii. Its shadow speeds past
    // the weather cell while the apparent sun rolls around the shoulder.
    const moonlight = world?.transit;
    if (moonlight && !quiet && !solar) {
      moonlight[0] = (p - path.closest) * (track === 'moons' ? -3.4 : 3.8);
      moonlight[1] = moon ? 0.17 : (sector.weather.moon ?? 0);
      moonlight[2] = 2 * sunX;
      moonlight[3] = 2 * sunY;
    }
    const exposure = Math.min(ceiling, (0.9 + 0.1 * transit) * illumination * gain) * (1 - 0.63 * eclipse);
    const tint = Phaser.Display.Color.GetColor(
      Math.round(red * exposure),
      Math.round(green * exposure),
      Math.round(blue * exposure)
    );
    world?.(x, y, d, tint);
    // The departure world falls away more slowly in the distance than the ships in front of it.
    const reveal = ease((w / h - 1.05) / 1.35);
    const recession = ease(p / 0.68);
    previous?.(
      opposite + side * span * (0.025 + 0.19 * reveal - 0.12 * recession),
      h * (0.85 + recession * 0.36),
      span * (0.51 - 0.21 * recession),
      0xa2b4d7,
      (moon ? 0.5 : 0.94) * (1 - recession)
    );
    const encounter = encounters(pose, p);
    traffic?.(p, 0.68 * illumination * (1 - 0.6 * encounter.wreckage) * (1 - ease((p - 0.59) / 0.34)));
    moon?.(
      opposite + side * span * 0.02,
      h * (0.53 + 0.67 * approach),
      span * projectedSize(0.5 + (level % 4) * 0.07, 0.86, approach),
      light,
      1 - ease((p - 0.63) / 0.34)
    );
    storm = terrain === 'storm' ? 0 : encounter.storm;
    const glare = illuminate(
      x,
      y,
      d,
      (track === 'rings' ? 0.49 : 0.64) * illumination * gain * encounter.transmission,
      eclipse,
      sunX,
      sunY
    );
    // Reflected light rises at periapsis, and falls back into shadow during an eclipse.
    baseStrength = (strength * (1 + 0.38 * transit) + encounter.boost) * illumination;

    sun.radius = Math.max(w, h) * 1.28;
    expose(
      binary,
      sun.x - side * 0.13 * span,
      sun.y + span * 0.07,
      span * 0.42,
      span * 0.09,
      (0.8 - 0.5 * eclipse) * glare
    );
    const flare = Math.min(d, span) * 0.28;
    expose(sunrise, sun.x, sun.y, flare, flare, (landmark === 'sun' ? 0.61 : 0.32) * (1 - eclipse) * glare);
    expose(
      mist,
      opposite + side * 0.12 * w,
      h * 0.41,
      span * 1.57,
      span * 1.43,
      (quiet ? 0.03 : 0.2 - 0.14 * encounter.wreckage) * illumination
    );
    expose(corona, x, y, d * 2.35, d * 2.35, 0.36 + 0.62 * eclipse);
    const beltWidth = Math.max(w * 1.12, h * 1.4) * (1 + 0.36 * approach);
    expose(
      band,
      origin + w * 0.5,
      h * (0.29 + 1.08 * approach),
      beltWidth,
      (beltWidth * 360) / 1536,
      (0.38 + 0.44 * transit) * (1 - ease((p - 0.68) / 0.32))
    )
      ?.setRotation(side * (0.15 - 0.21 * approach))
      .setTint(terrain === 'storm' ? 0xc0adff : terrain === 'nest' ? 0xffbe86 : 0xfff0de);
    expose(aurora, x - side * d * 0.32, y - d * 0.29, d * 0.85, d * 0.34, 0.42 + 0.32 * transit)?.setRotation(
      side * -0.54
    );
    expose(
      cloud,
      opposite + side * w * 0.11,
      h * (0.19 + 0.57 * approach),
      span * 1.91,
      span * 1.17,
      0.72 + 0.22 * transit
    );
    const lensWidth = span * (track === 'deep' ? 1.26 : 1.04) * (0.8 + 0.24 * approach);
    singularity
      ?.setPosition(combatWidth(scene.scale) * (side > 0 ? 0.21 : 0.79), h * (0.35 + 0.24 * approach))
      .setDisplaySize(lensWidth, lensWidth * 0.6)
      .setTint(mixColor(0xacc5ff, 0xffe6c6, encounter['tidal-star']));
    if (structure) {
      const depth = projectedSize(0.19, 0.62, approach) * sky.landmarkScale;
      const width = Math.min(span * depth, structure.frame.cutWidth);
      expose(
        structure,
        opposite + side * span * (0.18 - 0.14 * approach),
        h * (0.28 + 0.92 * approach),
        width,
        (width * structure.height) / structure.width,
        (0.43 + 0.4 * transit) * illumination * (1 - 0.42 * eclipse)
      )
        ?.setRotation(sky.landmarkRotation + side * (approach - 0.5) * 0.24)
        .setTint(mixColor(0xb9c9de, light, 0.38 - 0.24 * approach));
    }
    if (spire) {
      const rise = ease((p - 0.19) / 0.42);
      const size = Math.min(368, span * (0.25 + rise * 0.28));
      expose(
        spire,
        origin + w * 0.5 - side * w * (0.26 - 0.1 * rise),
        h * (0.69 - 0.45 * rise),
        size,
        size * 0.81,
        0.79 * rise * ease((0.88 - p) / 0.28) * illumination
      )?.setRotation(side * 0.18);
    }
    drift?.(p, w, h, span, eclipse, origin, wreck ? bearing * (mirror ? -1 : 1) : 0, wreck && glide ? visibility : 1);
    shade.setPosition(origin + w * 0.5, h * 0.5).setDisplaySize(w, h);
  }
  let baseStrength = 1,
    storm = 0;
  // Anchor the reflection to the triggering contact in world space.
  // Keep the two lobes in the existing additive batch below the flight shade.
  const gleams = signal
    ? [-1, 1].map(() => glint(scene, -16, signal.hue, wreck ? PARTICLE.smoke : PARTICLE.glow).setAlpha(0))
    : [];
  const reduce = prefersReducedMotion();
  let atX = 0,
    atY = 0,
    slope = 0,
    energy = 0,
    wake = 0;
  function reflectSite(x: number, y: number, angle: number, push = 0) {
    atX = x;
    atY = y;
    slope = angle;
    wake = Math.min(110, push);
    energy = push ? Math.max(energy, 0.45) : 1;
  }
  // Other worlds use the existing weather cell. Active sites own its
  // response until clear, independent of previews and the travel clock.
  function siteLight(amount: number, phase?: number) {
    const cue = world?.cue;
    if (!cue || signal) return;
    cue[3] = amount;
    if (phase !== undefined) cue[1] = terrain === 'calf' ? (2 * (phase - pose.y)) / pose.diameter : phase;
  }
  function updateWeather(delta: number, swell: number) {
    if (energy) {
      energy = Math.max(0, energy - delta / 1300);
      const moving = !reduce && getBackgroundMotion() === 'glide';
      const open = moving ? 1 - energy : 0.4;
      const distance = wreck ? 38 + wake * 0.5 : 12 + open * (level === 1 ? 230 : 84);
      for (let i = 0; i < gleams.length; i++) {
        const offset = (i ? 1 : -1) * distance;
        expose(
          gleams[i],
          atX + offset * Math.cos(slope),
          atY + offset * Math.sin(slope) + wake * 0.5,
          wreck ? 130 : 180,
          wreck ? 104 + wake : 32,
          energy * 0.78
        )?.setRotation(slope);
      }
      if (!wreck && world?.cue) world.cue[3] = moving ? energy : energy ? 0.68 : 0;
    }
    previous?.advance(delta);
    moon?.advance(delta);
    const pulse = world?.advance(delta, 0.88 - 0.64 * pose.eclipse, storm, swell) ?? 0;
    sun.strength = baseStrength + pulse * 0.17;
    return pulse;
  }
  return {
    layout,
    reflectSite,
    siteLight,
    sun,
    singularity,
    pose: () => pose,
    forecast: world?.forecast,
    cue: world?.cue,
    updateWeather,
    weatherTint: sector.weather.tint,
  };
}
