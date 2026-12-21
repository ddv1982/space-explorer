import { Linear, SmoothStep, Wrap } from './math';
import type { Light } from './light';
import type Phaser from 'phaser';
import { type Surface } from '@/config/surfaces';
import { spectra } from '@/config/surfaceLighting';
import { PARTICLE, PARTICLE_ATLAS } from '@/systems/effects/particleTextureFactory';
import { createSeededRandom } from '@/utils/seededRandom';
import type { Weather } from './navigation';
import { getVisualQualityProfile } from '@/config/visualQuality';
import { scaleRuntimeParticleQuantity, shouldRenderRuntimeSecondaryEffects } from '@/systems/RuntimePerformanceBudget';

export function rgb(colour: number) {
  return [(colour >> 16) / 255, ((colour >> 8) & 255) / 255, (colour & 255) / 255];
}

export function surfaceDetail() {
  return getVisualQualityProfile().tier !== 'low' && shouldRenderRuntimeSecondaryEffects();
}

export function hasRain(event: Surface['event']) {
  return event === 'garden' || event === 'shoal' || event === 'migration';
}

export function climate(scene: Phaser.Scene, world: Surface, forecast: Weather) {
  const random = createSeededRandom(world.title);
  const { event, colour } = world;
  const [, rim, , front] = spectra[event];
  const rain = hasRain(event);
  const dust = event === 'beacon' || event === 'windows';
  const rising = event === 'gravity' || event === 'embers' || event === 'sails' || event === 'dawn';
  const bolt = scene.add.graphics().setDepth(-3);
  const cloud = scene.add.rectangle(0, 0, 1, 1, front).setOrigin(0).setDepth(-4);
  const charge = scene.add.image(0, 0, PARTICLE_ATLAS, PARTICLE.glow).setBlendMode(1).setTint(rim).setDepth(-3);
  const particles = Array.from({ length: 104 }, (_, i) => {
    const x = random(),
      y = random(),
      phase = random(),
      speed = 0.56 + random() * 0.72;
    const size = dust ? 260 : rain ? 5 : 7 + phase * 12;
    const sprite = scene.add
      .image(0, 0, PARTICLE_ATLAS, dust ? PARTICLE.smoke : rain ? PARTICLE.flare : PARTICLE.glow)
      .setTint(event === 'leviathan' ? 0xdff6ff : rim)
      .setDisplaySize(size, rain ? speed * 55 : size)
      .setDepth(i % 3 ? 5 : 9);
    return { x, y, phase, speed, size, sprite };
  });
  let drift = 0,
    last = 0;
  let shown = particles.length;
  let cold = true;
  let boltDrawn = false;
  function draw(light: Light, arrival: number, response: number) {
    const { width: w, height: h } = scene.scale;
    const { time, detail, storm: power, flash, cyclone, eyeX, eyeY, turn } = light;
    drift += light.wind * Math.min(0.1, time - last);
    last = time;
    const active = power > 0.001;
    cloud.setVisible(active);
    if (active) cloud.setDisplaySize(w, h).setAlpha(power * (0.12 + 0.38 * (1 - arrival)));
    const cx = w * light.strikeX;
    const cy = h * Linear(0.27, eyeY, cyclone);
    const strike = flash > 0.16;
    if (strike || boltDrawn) bolt.clear();
    // Prime the shape program during descent, even on open water without seams.
    if (cold && !strike) bolt.lineStyle(1, colour).lineBetween(-4, -4, -2, -2);
    boltDrawn = strike || cold;
    cold = false;
    if (strike) {
      let bx = cx;
      const step = h * 0.038,
        top = Linear(h * 0.076, cy, cyclone);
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
        .setDisplaySize(Math.min(w * 0.85, h * 1.1), h * 0.74)
        .setAlpha((power * 0.14 + flash * 0.5) * (1 - 0.62 * cyclone));
    const count = power <= 0.01 ? 0 : detail ? scaleRuntimeParticleQuantity(particles.length) : 36;
    for (let i = count; i < shown; i++) particles[i].sprite.setVisible(false);
    for (let i = shown; i < count; i++) particles[i].sprite.setVisible(true);
    shown = count;
    for (let i = 0; i < count; i++) {
      const { x: u, y: v, phase, speed, size, sprite } = particles[i];
      const wind = forecast.wind * speed;
      const orbit = cyclone && i % 2 === 0;
      const theta = phase * 6.28 - turn * (0.44 + speed);
      const radius = 0.07 + u * 0.36;
      const x = orbit
        ? eyeX * w + Math.cos(theta) * radius * h
        : Wrap(u * w + wind * 48 + drift * speed * (dust ? 194 : 130), -size, w + size) +
          (event === 'gravity' ? Math.sin(phase * 6 + time * 2) * 44 : 0);
      const y = orbit
        ? eyeY * h + Math.sin(theta) * radius * h * 0.5
        : Wrap(v * h + wind * (rising ? -86 : rain ? 490 : dust ? 12 : 105), -size, h + size);
      const shelter =
        event === 'migration' || event === 'leviathan' || event === 'nursery' || event === 'windows'
          ? response * (1 - SmoothStep(Math.abs(x / w - 0.46), 0.07, 0.34))
          : 0;
      sprite
        .setPosition(x, y)
        .setRotation(rain ? -0.1 - 0.26 * light.wind : wind * 0.26)
        .setAlpha(
          power *
            (1 - 0.88 * shelter) *
            (orbit ? cyclone * 0.58 : dust ? 0.28 : 0.68) *
            (0.7 + 0.3 * Math.sin(time + phase * 6))
        );
    }
  }
  return draw;
}
