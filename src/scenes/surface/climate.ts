import type { Light } from './light';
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
  lightning: number;
  fork: number;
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
  const conditions: Conditions = { detail: false, storm: 0, flash: 0, fork: 0, lightning: 0, rainbow: 0 };
  let clearing = 0,
    calm = 1;
  let lastTime = 0,
    boltDrawn = false;
  function update(x: number, time: number, restored: boolean, approaching: number) {
    const dt = time - lastTime;
    lastTime = time;
    const front = x + Math.sin(time * 0.072) * 680;
    const band = Phaser.Math.SmoothStep(front, 4200, 6200) * (1 - Phaser.Math.SmoothStep(front, 9500, 11500));
    const squall = time
      ? Phaser.Math.SmoothStep(Math.cos(time * 0.108 - (x * Math.PI) / 5120 + world.gravity), 0.53, 1)
      : 0;
    const target = restored ? 0.42 : 1;
    calm = time === dt ? target : calm + (target - calm) * (1 - Math.exp(-dt * 0.5));
    const power = Math.max(approaching * 0.92, band * forecast.activity, 0.54 * squall) * calm;
    clearing = Math.max(0, clearing - dt * 0.043, power);
    const detail = surfaceDetail();
    // A strike is weather. Only its visible flash depends on rendering quality.
    conditions.lightning =
      power * Math.max(forecast.echo * band, approaching * Math.max(0, Math.sin(time * 2.7)) ** 14 * 0.6);
    conditions.fork = forecast.fork;
    conditions.detail = detail;
    conditions.storm = power;
    conditions.flash = detail && time > 0 ? conditions.lightning : 0;
    conditions.rainbow = rain ? Math.max(0, clearing - power) : 0;
    return conditions;
  }
  function draw(light: Light, arrival: number) {
    const { width: w, height: h } = scene.scale;
    const { time, detail, storm: power, flash, cyclone, eyeX, eyeY, turn } = light;
    const active = power > 0.001;
    cloud.setVisible(active);
    if (active) cloud.setDisplaySize(w, h).setAlpha(power * (0.22 + 0.38 * (1 - arrival)));
    const cx = w * light.strikeX;
    const cy = h * Phaser.Math.Linear(0.27, eyeY, cyclone);
    const strike = flash > 0.16;
    if (strike || boltDrawn) {
      bolt.clear();
      boltDrawn = strike;
    }
    if (strike) {
      let bx = cx;
      const step = h * 0.038,
        top = Phaser.Math.Linear(h * 0.076, cy, cyclone);
      for (let i = 0; i < 8; i++) {
        const next = bx + step * Math.sin(i * 17 + forecast.fork * 72);
        bolt.lineStyle(2, 0xecfcff, Math.min(0.78, flash)).lineBetween(bx, top + i * step, next, top + (i + 1) * step);
        bx = next;
      }
    }
    charge.setVisible(active);
    if (active)
      charge
        .setPosition(cx, cy)
        .setDisplaySize(w * 0.95, h * 0.91)
        .setAlpha(power * 0.21 + flash * 0.57);
    const count = power <= 0.01 ? 0 : detail ? particles.length : 36;
    for (let i = count; i < shown; i++) particles[i].sprite.setVisible(false);
    for (let i = shown; i < count; i++) particles[i].sprite.setVisible(true);
    shown = count;
    for (let i = 0; i < count; i++) {
      const { x: u, y: v, phase, speed, sprite } = particles[i];
      const wind = forecast.wind * speed;
      const orbit = cyclone && i % 2 === 0;
      const theta = phase * 6.28 - turn * (0.44 + speed);
      const radius = 0.07 + u * 0.36;
      const size = dust ? 260 : rain ? 5 : 7 + phase * 12;
      const px = Phaser.Math.Wrap(u * w + wind * (dust ? 140 : 48), -size, w + size);
      const py = Phaser.Math.Wrap(v * h + wind * (rising ? -86 : rain ? 490 : dust ? 12 : 105), -size, h + size);
      sprite
        .setPosition(
          orbit
            ? eyeX * w + Math.cos(theta) * radius * h
            : px + (event === 'gravity' ? Math.sin(phase * 6 + time * 2) * 44 : 0),
          orbit ? eyeY * h + Math.sin(theta) * radius * h * 0.5 : py
        )
        .setRotation(rain ? -0.28 : wind * 0.26)
        .setDisplaySize(size, rain ? speed * 55 : size)
        .setAlpha(power * (orbit ? cyclone * 0.58 : dust ? 0.28 : 0.68) * (0.7 + 0.3 * Math.sin(time + phase * 6)));
    }
  }
  return { update, draw };
}
