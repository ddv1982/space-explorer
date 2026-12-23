import type Phaser from 'phaser';
import { audioManager } from '@/systems/AudioManager';
import type { Rover } from '@/systems/exploration/rover';
import { offsetTo } from '@/systems/exploration/survey';
import { ease } from '@/systems/flight/passage';
import type { Light } from './light';
import { plantVerge } from './verge';
import { animateWing, creature } from './wildlife';

const flight = 3.4;

/** The roadside answers a passing machine: young swallows burst out of the reeds, and at night the buds ring. */
export function reeds(scene: Phaser.Scene, rover: Rover, sites: number[], quiet: () => boolean) {
  const stands = plantVerge(rover, sites);
  const birds = Array.from({ length: 7 }, (_, i) => ({
    image: creature(scene, i % 2 ? 2.4 : 5),
    // Each one has its own way out.
    pace: 0.8 + ((i * 0.618) % 1) * 0.5,
    delay: i * 0.075 + ((i * 0.37) % 1) * 0.12,
  }));
  const { chord } = rover.world;
  // Up and down the chord of this world, so the road plays a tune at the speed you drive.
  const tune = [chord[0], chord[1], chord[2], chord[0] + 12, chord[2], chord[1]];
  let from = 0,
    side = 1,
    age = flight,
    rest = 9,
    then = 0,
    before = rover.x,
    ringing = 0,
    note = 0;
  return (left: number, base: number, z: number, light: Light, open: boolean) => {
    const dt = Math.min(0.1, Math.max(0, light.time - then));
    then = light.time;
    rest -= dt;
    ringing -= dt;
    age += dt;
    const { speed, direction, x } = rover;
    const step = offsetTo(before, x);
    before = x;
    if (dt && open && Math.abs(step) < 120) {
      for (let i = 0; i < stands.length; i++) {
        const plant = stands[i];
        const ahead = offsetTo(x, plant.x) * direction;
        // Close enough to be startled, far enough to see it happen.
        if (rest <= 0 && Math.abs(speed) > 90 && ahead > 95 && ahead < 135) {
          from = plant.x;
          side = direction;
          age = 0;
          rest = 21 + (i % 5) * 4;
        }
        const crossed = step && ahead <= 0 && ahead + Math.abs(step) > 0;
        if (!crossed || ringing > 0 || light.day > 0.55 || light.storm > 0.3 || !quiet()) continue;
        ringing = 0.42;
        audioManager.playDiscoveryNote(tune[note++ % tune.length] + 12, 0.13, 0, 'sine', (i % 3) * 0.3 - 0.3);
      }
    }
    if (age < flight) light.aura.busy = true;
    for (let i = 0; i < birds.length; i++) {
      const { image, pace, delay } = birds[i];
      const t = age - delay;
      image.setVisible(t > 0 && t < flight - 0.6);
      if (!image.visible) continue;
      const out = side * (26 * i - 60 + t * (150 + 62 * i) * pace);
      // A steep burst that levels out.
      const up = 12 + 215 * pace * ease(t / 2.2) + 26 * Math.sin(t * 5 + i);
      const size = (34 + 5 * (i % 3)) * z;
      animateWing(image, t * (4.2 - 0.7 * Math.min(2, t)) + i * 0.3);
      image
        .setPosition((offsetTo(left, from) + out) * z, base - (rover.surface(from) + up) * z)
        .setDisplaySize(size, size * 0.625)
        .setFlipX(side < 0)
        .setAngle(-side * 34 * (1 - ease(t / 1.6)))
        .setTint(light.day < 0.18 ? 0x9dbcec : light.dusk > 0.5 ? 0xffd0ab : 0xffffff)
        .setAlpha(Math.min(1, t * 6, (flight - 0.6 - t) * 1.6));
    }
  };
}
