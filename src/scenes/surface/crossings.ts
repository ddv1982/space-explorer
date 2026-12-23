import { nightTint } from './light';
import { signalLight } from '@/systems/flight/signal';
import { ease } from '@/systems/flight/passage';
import { groundedArt } from './landmarks';
import { terrain } from '@/systems/exploration/terrain';
import type Phaser from 'phaser';
import type { Journey } from '@/systems/exploration/journey';
import type { Light } from './light';
import { PARTICLE, PARTICLE_ATLAS } from '@/systems/effects/particleTextureFactory';

export function crossings(scene: Phaser.Scene, journey: Journey, returning: boolean) {
  const {
    rover,
    heart,
    ferry,
    cycleMs: cycle,
    plan: { signal },
  } = journey;
  const { event } = rover.world;
  const clock = event === 'clock';
  const station = event === 'beacon';
  const crystal = event === 'shoal';
  const dome = event === 'suns';
  const train = clock || station;
  if (!train && !dome && !crystal) return;
  const cars = train
    ? scene.add
        .image(0, 0, 'surface-coaches', Number(clock && returning))
        .setDepth(-0.5)
        .setOrigin(1, 1)
    : undefined;
  const rail = train ? scene.add.tileSprite(0, 0, 1, 1, 'surface-rail').setOrigin(0.5, 0).setDepth(-0.6) : undefined;
  const amber = crystal ? groundedArt(scene, rover.world, 'crystal', 112, [1.9, 1.32, 0.52]) : undefined;
  const dark = { x: 0, y: 0, direction: 1, power: 0 };
  const building = () =>
    scene.add
      .image(0, 0, dome ? 'surface-monuments' : 'surface-relics', dome ? 4 : 1)
      .setDepth(-1)
      .setTint(dome ? 0xaaa1dd : 0xdfb394)
      .setOrigin(0.5, 0.88);
  function lamp() {
    const glow = scene.add
      .image(0, 0, PARTICLE_ATLAS, PARTICLE.glow)
      .setDepth(crystal ? 2.2 : -0.4)
      .setTint(station ? signal!.hue : 0xffbf65)
      .setBlendMode(1);
    return (x: number, y: number, width: number, height: number, alpha: number) =>
      glow.setPosition(x, y).setDisplaySize(width, height).setAlpha(alpha);
  }
  const house = clock || crystal ? undefined : building();
  const far = station && ferry === 'safe' && building();
  const glow = lamp(),
    door = station && lamp(),
    answer = far && lamp();
  // Keep the far track above the moving deck or the highest dune.
  const railY = clock ? rover.surface(heart) + 109 : terrain(rover.world, heart) + 158;
  // The driver stops beside the crystal. Leave room for the roof at the cue.
  const pier = dome ? heart + 430 : crystal ? heart - 108 : heart;
  const sill = terrain(rover.world, pier);
  return (left: number, base: number, z: number, sky: Light, power: number, awake: boolean) => {
    const { width: w } = scene.scale;
    const { response } = rover.wonder;
    const t = sky.time;
    const { atLamp, lampMs } = journey;
    const opening = crystal ? 1 - response * 0.28 : response;
    const strength = power * Math.max(awake ? 0.68 : 0, 0.16 + 0.84 * opening);
    const y = base - (railY + (clock ? 55 * opening : 0)) * z;
    if (!clock) {
      const px = (pier - left) * z;
      const foot = train ? y + 14 * z : base - (sill - (dome ? 30 : crystal ? 6 : 12)) * z;
      const size = (dome ? 180 : train ? 146 : 102) * z;
      const age = t ? lampMs : 0;
      const held = station && ferry === 'missing' && atLamp ? (t ? ease((age - cycle * 0.5) / 650) : 1) : 0;
      const pulse = signal && atLamp && (!crystal || age < cycle) ? signalLight(signal, age) : 0;
      const lit = strength * (dome ? 0.86 : 0.18 + 0.82 * Math.max(pulse, held));
      amber?.(px, foot, z, sky, dark, 0, power);
      house
        ?.setPosition(px, foot)
        .setDisplaySize(size, size)
        .setAlpha(strength * 0.87);
      // Keep the glint inside the quartz tip, above a parked Nomad.
      glow(
        px - (train ? 42 * z : 0),
        foot - size * (crystal ? 0.58 : dome ? 0.29 : 0.23),
        size * (train ? 0.47 : crystal ? 0.53 : 0.74),
        size * (crystal ? 0.6 : 0.35),
        lit
      );
      if (door) door(px + 21 * z, foot - 42 * z, 36 * z, 22 * z, lit * (1 - held));
      if (far && answer) {
        far
          .setPosition(px + 143 * z, y + 9 * z)
          .setScale(z * 0.27)
          .setAlpha(strength * 0.67);
        answer(
          px + 118 * z,
          y - 11 * z,
          45 * z,
          32 * z,
          atLamp ? strength * signalLight(signal!, age ? age + cycle * 0.5 : 0) : 0
        );
      }
    }
    if (rail && cars) {
      const hue = nightTint(rover.world.event, sky.day);
      const head = t ? ((t * 0.075) % 1) * (w + 380 * z) - 30 * z : w * 0.7;
      cars
        .setPosition(head, y + 6 * z)
        .setScale(z * 0.185)
        .setTint(hue)
        .setAlpha(clock ? power * 0.77 : strength * 0.69);
      rail
        .setPosition(w * 0.5, y + 6 * z)
        .setSize(w / z + 1, 256)
        .setScale(z)
        .setTint(hue)
        .setAlpha(clock ? power * 0.46 : strength * 0.62);
      rail.tilePositionX = left;
      if (clock) glow(head - 4 * z, y - z, 78 * z, 20 * z, strength);
    }
  };
}
