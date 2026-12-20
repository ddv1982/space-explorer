import type Phaser from 'phaser';
import { SECTOR_PATHS } from '@/config/flightPaths';
import { fleetCatalog } from '@/config/fleetCatalog';
import { getBackgroundMotion } from '@/config/motionSettings';
import { getVisualQualityProfile } from '@/config/visualQuality';
import { prefersReducedMotion } from '@/utils/device';
import { getPlanetIntermissionProfile, RING } from '@/config/planetSelectors';
import { runtimePerformanceBudget } from '../RuntimePerformanceBudget';
import { getPlayerState } from '../PlayerState';
import { signalLight } from '../flight/signal';
import { orbitPalette } from '../flight/orbitPalette';
import { forecast } from './forecast';
import { atmosphere } from './atmosphere';

const keyFor = (level: number) => 'weather-' + SECTOR_PATHS[level - 1].weather.field;

export function queueWeather(scene: Phaser.Scene, level: number) {
  const key = keyFor(level);
  for (const { weather } of SECTOR_PATHS) {
    const old = 'weather-' + weather.field;
    if (old !== key && scene.textures.exists(old)) scene.textures.remove(old);
  }
  if (!scene.textures.exists(key)) scene.load.image(key, `/assets/planets/${key}.webp`);
}

const rgb = (colour: number) => [(colour >> 16) / 255, ((colour >> 8) & 255) / 255, (colour & 255) / 255];

export function createWeather(
  scene: Phaser.Scene,
  level: number,
  seed: number,
  depth: number,
  flip = false,
  rings = false,
  regional = true,
  shared?: ReturnType<typeof forecast>
) {
  if (!scene.textures.exists('atmosphere')) return;
  const [surface, , high, phase] = fleetCatalog.worlds[level - 1];
  const gas = surface === 'gas';
  const ocean = surface === 'ocean';
  const clouds = gas ? 0.61 : ocean ? 0.82 : surface === 'volcanic' ? 0.29 : surface === 'city' ? 0.38 : 0;
  const key = keyFor(level);
  const detail = regional && scene.textures.exists(key);
  if (!detail && !clouds) return;
  const { weather: profile, signal: pattern } = SECTOR_PATHS[level - 1];
  const ionized = detail && getPlayerState(scene.registry).voyage?.mode === 'plus';
  const f = shared ?? forecast(profile, seed, level, rings, ionized);
  const layer = atmosphere(scene, detail ? key : 'atmosphere')
    .setDepth(depth + 0.05)
    .setVisible(false);
  const sun = Math.sqrt(1 - phase * phase),
    sx = -Math.cos(0.62) * sun,
    sy = -Math.sin(0.62) * sun;
  const orbit = getPlanetIntermissionProfile(level);
  const tilt = (orbit.orbitTilt * RING.tiltScale * Math.PI) / 180;
  const slope = RING.aspect / Math.sqrt(1 - RING.aspect ** 2);
  const incidence = sy * Math.cos(tilt) - sx * Math.sin(tilt) - slope * phase;
  layer.setUniform('uSignature', profile.signature ?? [0, 0, 0]);
  layer.setUniform('uSun', [sx, sy, phase, clouds]);
  layer.setUniform('uRing', [-Math.sin(tilt), Math.cos(tilt), -slope, orbit.rings ? incidence : 0]);
  layer.setUniform('uTint', [...rgb(profile.tint), Number(detail)]);
  layer.setUniform('uNight', rgb(orbitPalette[level - 1][0]));
  layer.setUniform('uAir', [...rgb(gas ? high : surface === 'volcanic' ? 0xce9179 : 0xe9f7ff), gas ? 3.7 : 1.04]);
  const speedTier = getVisualQualityProfile().tier === 'low';
  const reduce = prefersReducedMotion();
  const latTilt = (((level - 1) % 3) - 1) * 0.26 + 0.09;
  const world = [flip ? -1 : 1, 0, f.kind, 0];
  const rot = [Math.cos(latTilt), Math.sin(latTilt), 1, 0];
  const time = [0, 0, 0, 0],
    cell = [0, f.radius, f.span, f.aspect],
    strike = [0, 0, 0, 0];
  const cue = [level, 0, 0, 0];
  // Only an active approach supplies a grazing light and an occulting moon.
  // Reset the shared shader's uniform for every other sphere in the frame.
  const transit = [0, 0, 0, 0];
  const draw = (x: number, y: number, d: number, delta: number, exposure = 1, storm = 0, signal = 0) => {
    const motion = !reduce && getBackgroundMotion() === 'glide';
    if (motion || time[2] === 0) f.advance(motion ? delta : 0, storm);
    const reach = d * (f.kind === 4 ? 0.58 : 0.505);
    const visible =
      d > 0 &&
      exposure > 0 &&
      x + reach > scene.cameras.main.scrollX &&
      x - reach < scene.cameras.main.scrollX + scene.scale.width &&
      y + reach > 0 &&
      y - reach < scene.scale.height;
    if (layer.visible !== visible) layer.setVisible(visible);
    if (!visible) return 0;
    if (layer.x !== x || layer.y !== y) layer.setPosition(x, y);
    if (layer.scaleX !== 2 * reach) layer.setScale(2 * reach);
    const lit = motion && detail && !speedTier && runtimePerformanceBudget.pressure < 2;
    world[1] = exposure;
    if (pattern && detail && profile.field === 'dust') world[3] = signalLight(pattern, motion ? f.elapsed : 0);
    cell[0] = motion ? signal : 0;
    // In Still the real rotor still turns, but the cloud opening holds.
    if (!motion && (profile.field === 'bands' || profile.field === 'current'))
      cue[1] = profile.field === 'bands' ? 0.6 : -0.2;
    rot[2] = Math.cos(-f.angle);
    rot[3] = Math.sin(-f.angle);
    time[0] = f.wind;
    time[1] = f.turn;
    time[2] = f.activity;
    time[3] = lit ? f.glow : 0.08;
    strike[0] = f.cellX;
    strike[1] = f.cellY;
    strike[2] = lit ? f.echo : 0;
    strike[3] = f.fork;
    layer
      .setUniform('uWorld', world)
      .setUniform('uRot', rot)
      .setUniform('uTime', time)
      .setUniform('uCell', cell)
      .setUniform('uTransit', transit)
      .setUniform('uCue', cue)
      .setUniform('uStrike', strike);
    return strike[2] * exposure;
  };
  return Object.assign(draw, { forecast: f, cue, transit });
}
