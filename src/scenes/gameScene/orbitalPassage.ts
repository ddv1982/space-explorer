import { createPanorama } from '../shared/panorama';
import { combatWidth, flightInset } from '@/utils/flightFrame';
import Phaser from 'phaser';
import { getLevelConfig } from '@/config/LevelsConfig';
import { SECTOR_PATHS, type FlightPath } from '@/config/flightPaths';
import type { SkyVariation } from '@/systems/runVariation';
import { flightContrast } from '@/config/visualQuality';
import { getBackgroundMotion } from '@/config/motionSettings';
import { ease, planetOnLeft, projectPassage, projectedSize } from '@/systems/flight/passage';
import { PARTICLE, PARTICLE_ATLAS } from '@/systems/effects/particleTextureFactory';
import { createSeededRandom } from '@/utils/seededRandom';
import { withCanvasTexture } from '@/utils/generatedTexture';
import { flightMoon } from '../planetIntermission/planetPortraits';
import { createEncounters } from './orbitalEncounters';
import { createPlanet, createSunlight } from '../shared/orbit';

const STRUCTURES: Partial<Record<FlightPath['landmark'], [string, string]>> = {
  yard: ['frontier', '0'],
  wreck: ['frontier', '1'],
  refinery: ['frontier', '2'],
  station: ['orbital', '0'],
  telescope: ['orbital', '2'],
};

// A small amount of local skylight reaches the shadow side of distant hulls.
export function reflect(base: number, light: number, amount: number) {
  const channel = (shift: number) =>
    Math.round(((base >> shift) & 255) * (1 - amount) + ((light >> shift) & 255) * amount);
  return (channel(16) << 16) | (channel(8) << 8) | channel(0);
}

// Depth increases towards the pilot. Only the two outer strips receive near-field objects.
function createDrift(scene: Phaser.Scene, seed: string, dense: boolean, ice: boolean, light: number) {
  const random = createSeededRandom(seed);
  const rocks = Array.from({ length: dense ? 38 : 14 }, (_, i) => {
    const near = i < 3;
    const sprite = scene.add.image(0, 0, 'asteroid-texture', String(i % 4)).setDepth(near ? -13.5 : -15);
    sprite.setLighting(false);
    return { sprite, near, side: i % 2 ? 1 : -1, start: random(), lane: random(), angle: random() * Math.PI * 2 };
  });
  return (p: number, w: number, h: number, span: number, eclipse: number, origin: number) => {
    for (const { sprite, near, side, start, lane, angle } of rocks) {
      const t = (start + p * (near ? 1.38 : 0.85)) % 1;
      const z = 1 / (1 - 0.61 * t);
      const radius = Math.min(128, span * (near ? 0.075 : 0.009 + lane * 0.014) * z);
      const inset = near ? 0.026 : 0.055 + lane * 0.21;
      const x = origin + w / 2 + side * (w / 2 - span * (inset + 0.045 * (1 - t)) + radius * 0.36);
      const y = h * (t * 1.52 - 0.26);
      const visible = y + radius > 0 && y - radius < h;
      sprite.setVisible(visible);
      if (visible) {
        const nearTint = near ? 0x53617b : ice ? 0xb9ddff : 0x99949a;
        sprite
          .setTint(reflect(nearTint, light, 0.24 * t))
          .setAlpha((0.28 + 0.4 * t) * (1 - 0.55 * eclipse) * ease(t * 7) * ease((1 - t) * 7))
          .setPosition(x, y)
          .setDisplaySize(radius * 2, radius * 2)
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

export function createOrbitalPassage(scene: Phaser.Scene, level: number, sky: SkyVariation, seed: number) {
  const { terrain } = getLevelConfig(level);
  const path = SECTOR_PATHS[level - 1].paths[sky.pathIndex];
  const { track, landmark, light } = path;
  const mirror = sky.mirrored;
  const left = planetOnLeft(path, mirror);
  const world = createPlanet(scene, level, -18.6, left, track, seed);
  const departure = level === 1 ? 6 : level - 1;
  const moonLevel = flightMoon(level, path);
  const previous = moonLevel === departure ? undefined : createPlanet(scene, departure, -19.45, !left);
  const traffic = createPanorama(scene, level, seed, left ? 1 : -1);
  const moon = moonLevel ? createPlanet(scene, moonLevel, -17.7, !left) : undefined;
  const encounters = createEncounters(scene, path, seed, left);
  const { sun, update: illuminate } = createSunlight(scene, light, left, true);
  const shine = (key: string, depth: number, frame?: string) =>
    scene.add.image(0, 0, key, frame).setDepth(depth).setBlendMode(Phaser.BlendModes.ADD);
  const mist = shine(PARTICLE_ATLAS, -21.5, PARTICLE.glow).setTint(light);
  const binary = terrain === 'mirror' ? shine(PARTICLE_ATLAS, -18.28, PARTICLE.flare).setTint(0xffafd7) : null;
  const migration =
    terrain === 'calf' && scene.textures.exists('passage')
      ? Array.from({ length: 7 }, (_, i) =>
          scene.add
            .image(0, 0, 'passage', '3')
            .setTint(i % 2 ? 0x8fffee : 0xb8a5ff)
            .setDepth(-17.1)
            .setFlipX(left)
        )
      : [];
  const sunrise = shine(PARTICLE_ATLAS, -18.27, PARTICLE.glow).setTint(light);
  const corona = track === 'eclipse' ? shine(PARTICLE_ATLAS, -18.94, PARTICLE.glow).setTint(light) : null;
  // A buried arcology clears the near ring as the camera passes its edge.
  const spire =
    track === 'rings' && seed % 2 === 0
      ? scene.add.image(0, 0, 'frontier', '0').setDepth(-16.1).setTint(0x9caec9)
      : null;
  const band =
    track === 'rings' && scene.textures.exists('ice-plane') ? shine('ice-plane', -16).setFlipX(mirror) : null;
  const aurora = landmark === 'aurora' && scene.textures.exists('aurora') ? shine('aurora', -16).setFlipX(left) : null;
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
  const model = STRUCTURES[landmark];
  const structure = model ? scene.add.image(0, 0, ...model) : null;
  structure?.setDepth(-14).setTint(0x9caeca).setFlipX(left);
  const dense = ['ore', 'ice', 'wreck', 'ash'].includes(landmark) || terrain === 'nest';
  const drift = createDrift(scene, `depth-${seed}-${level}`, dense, landmark === 'ice' || track === 'rings', light);
  const shade = flightShade(scene);
  // Freeze the current composition when switched off. Re-enabling advances from that exact pose.
  let progress = getBackgroundMotion() === 'still' ? 0.49 : 0;
  let pose: ReturnType<typeof projectPassage>;
  // The gold solar tiles already approach white. Preserve their surface detail.
  const solar = SECTOR_PATHS[level - 1].weather.field === 'solar';
  let lastContrast: ReturnType<typeof flightContrast.get> | undefined;
  let lastProgress = 0,
    lastWidth = 0,
    lastHeight = 0;
  function layout(actual: number, illumination: number) {
    const glide = getBackgroundMotion() === 'glide';
    if (glide && actual > lastProgress) {
      const rate = Math.min(1, (1 - progress) / (1 - lastProgress));
      progress += rate * (actual - lastProgress);
    }
    lastProgress = actual;
    const p = progress;
    const w = Number(scene.scale.width),
      h = Number(scene.scale.height);
    const contrast = flightContrast.get();
    if (!glide && w === lastWidth && h === lastHeight && contrast === lastContrast) return;
    lastContrast = contrast;
    const high = contrast === 'high';
    const vivid = contrast === 'cinematic';
    shade.setAlpha(high ? 1 : vivid ? 0.52 : 0.7);
    lastWidth = w;
    lastHeight = h;
    const origin = -flightInset(scene.scale);
    pose = projectPassage(path, p, mirror, w, h);
    pose.x += origin;
    const { x, y, diameter: d, span, side, eclipse, strength } = pose;
    const opposite = origin + (left ? w : 0);
    const transit = Math.sin(p * Math.PI) ** 2;
    const approach = ease(p);
    const gain = high ? 0.85 : solar ? (vivid ? 1.05 : 0.98) : vivid ? 1.23 : 1.14;
    const exposure = Math.min(1.05, (0.9 + 0.1 * transit) * illumination * gain);
    const tint = Phaser.Display.Color.GetColor(
      Math.round((216 - 139 * eclipse) * exposure),
      Math.round((224 - 159 * eclipse) * exposure),
      Math.round((242 - 162 * eclipse) * exposure)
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
    traffic(p, illumination);
    moon?.(
      opposite + side * span * 0.02,
      h * (0.53 + 0.34 * approach),
      span * projectedSize(0.5 + (level % 4) * 0.07, 1.27, approach),
      light
    );
    const encounter = encounters(pose, p);
    storm = encounter.storm;
    const glare = illuminate(x, y, d, (track === 'rings' ? 0.54 : 0.79) * illumination * gain, eclipse);
    // Reflected light rises at periapsis, and falls back into shadow during an eclipse.
    baseStrength = (strength * (1 + 0.38 * transit) + encounter.boost) * illumination;

    sun.radius = Math.max(w, h) * 1.28;
    binary
      ?.setPosition(sun.x - side * 0.13 * span, sun.y + span * 0.07)
      .setDisplaySize(span * 0.42, span * 0.09)
      .setAlpha((0.8 - 0.5 * eclipse) * glare);
    for (const [i, ray] of migration.entries()) {
      const t = (p * 0.85 + i * 0.147) % 1;
      const size = span * (i === 0 ? 0.85 : 0.22 + i * 0.035);
      ray
        .setPosition(
          origin + w * (0.5 + side * (t * 1.6 - 0.8)),
          h * (0.12 + i * 0.11 + 0.11 * Math.sin(6 * t + i * 3.1))
        )
        .setAngle(side * (19 + 8 * Math.sin(8 * t)))
        .setDisplaySize(size, size)
        .setAlpha(ease(t * 6) * ease((1 - t) * 6) * (i === 0 ? 0.36 : 0.6));
    }
    sunrise
      .setPosition(sun.x, sun.y)
      .setDisplaySize(span * 0.29, span * 0.29)
      .setAlpha((landmark === 'sun' ? 0.78 : 0.41) * (1 - eclipse) * glare);
    mist
      .setPosition(opposite + side * 0.12 * w, h * 0.41)
      .setDisplaySize(span * 1.57, span * 1.43)
      .setAlpha(0.2 * illumination);
    corona
      ?.setPosition(x, y)
      .setDisplaySize(d * 2.35, d * 2.35)
      .setAlpha(0.36 + 0.62 * eclipse);
    const beltWidth = Math.max(w * 1.12, h * 1.4);
    band
      ?.setPosition(origin + w * 0.5, h * (0.38 + 0.48 * approach))
      .setDisplaySize(beltWidth, (beltWidth * 360) / 1536)
      .setTint(terrain === 'storm' ? 0xc0adff : terrain === 'nest' ? 0xffbe86 : 0xfff0de)
      .setAlpha(0.68 + 0.28 * transit);
    aurora
      ?.setPosition(x - side * d * 0.32, y - d * 0.29)
      .setDisplaySize(d * 0.85, d * 0.34)
      .setRotation(side * -0.54)
      .setAlpha(0.46 + 0.39 * transit);
    cloud
      ?.setPosition(opposite + side * w * 0.11, h * (0.19 + 0.57 * approach))
      .setDisplaySize(span * 1.91, span * 1.17)
      .setAlpha(0.72 + 0.22 * transit);
    const lensWidth = span * (track === 'deep' ? 1.26 : 1.04) * (0.8 + 0.24 * approach);
    singularity
      ?.setPosition(combatWidth(scene.scale) * (side > 0 ? 0.21 : 0.79), h * (0.35 + 0.24 * approach))
      .setDisplaySize(lensWidth, lensWidth * 0.6);
    if (structure) {
      const depth = projectedSize(0.19, 0.62, approach) * sky.landmarkScale;
      const width = Math.min(span * depth, structure.frame.cutWidth);
      structure
        .setPosition(opposite + side * span * (0.18 - 0.14 * approach), h * (0.28 + 0.65 * approach))
        .setDisplaySize(width, (width * structure.height) / structure.width)
        .setRotation(sky.landmarkRotation + side * (approach - 0.5) * 0.24)
        .setTint(reflect(0xb9c9de, light, 0.38 - 0.24 * approach))
        .setAlpha((0.43 + 0.4 * approach) * illumination * (1 - 0.42 * eclipse));
    }
    if (spire) {
      const rise = ease((p - 0.19) / 0.42);
      const size = Math.min(368, span * (0.25 + rise * 0.28));
      spire
        .setPosition(origin + w * 0.5 - side * w * (0.26 - 0.1 * rise), h * (0.69 - 0.45 * rise))
        .setDisplaySize(size, size * 0.81)
        .setRotation(side * 0.18)
        .setAlpha(0.79 * rise * ease((0.88 - p) / 0.28) * illumination);
    }
    drift(p, w, h, span, eclipse, origin);
    shade.setPosition(origin + w * 0.5, h * 0.5).setDisplaySize(w, h);
  }
  let baseStrength = 1,
    storm = 0;
  function updateWeather(delta: number) {
    previous?.advance(delta);
    moon?.advance(delta);
    const pulse = world?.advance(delta, 0.88 - 0.64 * pose.eclipse, storm) ?? 0;
    sun.strength = baseStrength + pulse * 0.17;
    return pulse;
  }
  return {
    layout,
    sun,
    singularity,
    pose: () => pose,
    updateWeather,
    weatherTint: SECTOR_PATHS[level - 1].weather.tint,
  };
}
