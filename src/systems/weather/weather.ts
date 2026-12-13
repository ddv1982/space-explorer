import Phaser from 'phaser';
import { SECTOR_PATHS } from '@/config/flightPaths';
import { getBackgroundMotion } from '@/config/motionSettings';
import { getVisualQualityTier } from '@/config/visualQuality';
import { prefersReducedMotion } from '@/utils/device';
import { runtimePerformanceBudget } from '../RuntimePerformanceBudget';
import { getPlayerState } from '../PlayerState';
import { forecast } from './forecast';

const keyFor = (level: number) => 'weather-' + SECTOR_PATHS[level - 1].weather.field;

/** The crossing and refit reuse the departing world's atlas. Only the next flight evicts it. */
export function queueWeather(scene: Phaser.Scene, level: number) {
  const key = keyFor(level);
  for (const { weather } of SECTOR_PATHS) {
    const old = 'weather-' + weather.field;
    if (old !== key && scene.textures.exists(old)) scene.textures.remove(old);
  }
  if (!scene.textures.exists(key)) scene.load.image(key, `/assets/planets/${key}.webp`);
}

/** Two samples of baked cloud relief on a foreshortened disc. Phaser batches both in its
 * existing sprite shader. No render texture, scene filter, particle system or extra light. */
export function createWeather(
  scene: Phaser.Scene,
  level: number,
  seed: number,
  depth: number,
  flip = false,
  rings = false
) {
  const key = keyFor(level);
  if (!scene.textures.exists(key)) return;
  const texture = scene.textures.get(key);
  const n = texture.source[0].height;
  if (texture.source[0].width !== n * 2) return;
  if (!texture.has('front')) {
    texture.add('front', 0, 0, 0, n, n);
    texture.add('light', 0, n, 0, n, n);
  }
  const profile = SECTOR_PATHS[level - 1].weather;
  const ionized = getPlayerState(scene.registry).voyage?.mode === 'plus';
  const f = forecast(profile, seed, level, rings, ionized);
  const front = scene.add.image(0, 0, key, 'front').setTint(profile.tint);
  const light = scene.add.image(0, 0, key, 'light').setTint(ionized ? 0xaca4ff : profile.tint);
  if (f.emission) front.setBlendMode(Phaser.BlendModes.ADD);
  light.setBlendMode(Phaser.BlendModes.ADD);
  const group = scene.add.container(0, 0, [front, light]).setDepth(depth + 0.05);
  const sign = flip ? -1 : 1;
  const low = getVisualQualityTier() === 'low';
  const reduce = prefersReducedMotion();
  return (x: number, y: number, d: number, delta: number, exposure = 1) => {
    const motion = !reduce && getBackgroundMotion() === 'glide';
    f.advance(motion ? delta : 0);
    const pressure = runtimePerformanceBudget.getSnapshot().pressureLevel;
    const span = d * f.span;
    const px = x - sign * Math.cos(f.angle) * d * f.radius * 0.5;
    const py = y - Math.sin(f.angle) * d * f.radius * 0.5;
    const visible =
      exposure > 0 &&
      px + span * 0.5 > 0 &&
      px - span * 0.5 < scene.scale.width &&
      py + span * 0.5 > 0 &&
      py - span * 0.5 < scene.scale.height;
    group.setVisible(visible);
    if (!visible) return 0;
    group
      .setPosition(px, py)
      .setRotation(sign * (f.angle - Math.PI / 2))
      .setScale((sign * span) / n, (span * f.aspect) / n);
    const alpha = f.strength * exposure;
    front.setRotation(f.turn).setAlpha(alpha);
    const lit = !low && pressure < 2 && motion;
    light
      .setVisible(lit)
      .setX(f.drift * n)
      .setRotation(f.turn)
      .setAlpha(alpha * f.glow);
    return lit ? f.echo * alpha : 0;
  };
}
