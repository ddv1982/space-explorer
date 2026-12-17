import Phaser from 'phaser';
import { type Surface } from '@/config/surfaces';
import { PARTICLE, PARTICLE_ATLAS } from '@/systems/effects/particleTextureFactory';
import { createSeededRandom } from '@/utils/seededRandom';
import type { Weather } from './navigation';
import { getVisualQualityProfile } from '@/config/visualQuality';
import { shouldRenderRuntimeSecondaryEffects } from '@/systems/RuntimePerformanceBudget';

export function surfaceDetail() {
  return getVisualQualityProfile().tier !== 'low' && shouldRenderRuntimeSecondaryEffects();
}

export function hasRain(event: Surface['event']) {
  return event === 'garden' || event === 'shoal' || event === 'migration';
}

export interface Conditions {
  detail: boolean;
  storm: number;
  flash: number;
  rainbow: number;
}

// The selected front occupies the middle corridor. Lighter squalls
// travel around the circuit. Activity follows the orbital weather clock.
export function climate(scene: Phaser.Scene, world: Surface, forecast: Weather) {
  const random = createSeededRandom(world.title);
  const { event, colour } = world;
  const rain = hasRain(event);
  const dust = event === 'beacon' || event === 'windows';
  const rising = event === 'gravity' || event === 'embers' || event === 'sails' || event === 'dawn';
  const bolt = scene.add.graphics().setDepth(-3);
  const cloud = scene.add.rectangle(0, 0, 1, 1, 0x10213e).setOrigin(0).setDepth(-4);
  const charge = scene.add.image(0, 0, PARTICLE_ATLAS, PARTICLE.glow).setBlendMode(1).setTint(colour).setDepth(-3);
  const particles = Array.from({ length: 104 }, (_, i) => ({
    x: random(),
    y: random(),
    phase: random(),
    speed: 0.56 + random() * 0.72,
    sprite: scene.add
      .image(0, 0, PARTICLE_ATLAS, dust ? PARTICLE.smoke : rain ? PARTICLE.flare : PARTICLE.glow)
      .setTint(event === 'leviathan' ? 0xdff6ff : colour)
      .setDepth(i % 3 ? 5 : 9),
  }));
  let shown = particles.length;
  const conditions: Conditions = { detail: false, storm: 0, flash: 0, rainbow: 0 };
  let clearing = 0;
  let lastTime = 0,
    boltDrawn = false;
  return (x: number, time: number, restored: boolean, arrival: number, approaching: number) => {
    const { width: w, height: h } = scene.scale;
    const dt = time - lastTime;
    forecast.advance(dt * 1000);
    lastTime = time;
    const front = x + Math.sin(time * 0.072) * 680;
    const band = Phaser.Math.SmoothStep(front, 4200, 6200) * (1 - Phaser.Math.SmoothStep(front, 9500, 11500));
    const squall = time
      ? Phaser.Math.SmoothStep(Math.cos(time * 0.108 - (x * Math.PI) / 5120 + world.gravity), 0.53, 1)
      : 0;
    const power = Math.max(approaching * 0.92, band * forecast.activity, 0.54 * squall) * (restored ? 0.42 : 1);
    clearing = Math.max(0, clearing - dt * 0.043, power);
    const active = power > 0.001;
    cloud.setVisible(active);
    if (active) cloud.setDisplaySize(w, h).setAlpha(power * (0.4 + 0.3 * (1 - arrival)));
    const detail = surfaceDetail();
    const flash =
      detail && time > 0
        ? Math.max(forecast.echo * band, approaching * Math.max(0, Math.sin(time * 2.7)) ** 14 * 0.6)
        : 0;
    const strike = power * flash > 0.16;
    if (strike || boltDrawn) {
      bolt.clear();
      boltDrawn = strike;
    }
    if (strike) {
      let bx = w * (0.26 + forecast.fork * 0.52);
      const step = h * 0.038;
      for (let i = 0; i < 8; i++) {
        const next = bx + step * Math.sin(i * 17 + forecast.fork * 72);
        bolt
          .lineStyle(2, 0xecfcff, Math.min(0.78, flash * power))
          .lineBetween(bx, (i + 2) * step, next, (i + 3) * step);
        bx = next;
      }
    }
    charge.setVisible(active);
    if (active)
      charge
        .setPosition(w * (0.26 + forecast.fork * 0.52), h * 0.27)
        .setDisplaySize(w * 0.95, h * 0.91)
        .setAlpha(power * (0.21 + flash * 0.57));
    const count = power <= 0.01 ? 0 : detail ? particles.length : 36;
    for (let i = count; i < shown; i++) particles[i].sprite.setVisible(false);
    for (let i = shown; i < count; i++) particles[i].sprite.setVisible(true);
    shown = count;
    for (let i = 0; i < count; i++) {
      const { x: u, y: v, phase, speed, sprite } = particles[i];
      const wind = forecast.wind * speed;
      const swirl = event === 'leviathan' || event === 'gravity';
      const size = dust ? 260 : rain ? 5 : 7 + phase * 12;
      const px = Phaser.Math.Wrap(u * w + wind * (dust ? 140 : 48), -size, w + size);
      const py = Phaser.Math.Wrap(v * h + wind * (rising ? -86 : rain ? 490 : dust ? 12 : 105), -size, h + size);
      sprite
        .setPosition(px + (swirl ? Math.sin(phase * 6 + time * 2) * 44 : 0), py)
        .setRotation(rain ? -0.28 : wind * 0.26)
        .setDisplaySize(size, rain ? speed * 55 : size)
        .setAlpha(power * (dust ? 0.28 : 0.68) * (0.7 + 0.3 * Math.sin(time + phase * 6)));
    }
    conditions.detail = detail;
    conditions.storm = power;
    conditions.flash = power * flash;
    conditions.rainbow = rain ? Math.max(0, clearing - power) : 0;
    return conditions;
  };
}
