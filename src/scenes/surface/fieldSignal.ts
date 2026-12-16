import type Phaser from 'phaser';
import type { Rover } from '@/systems/exploration/rover';
import type { FieldTripState } from '@/systems/exploration/fieldTrip';
import { terrain } from '@/systems/exploration/terrain';
import { PARTICLE, PARTICLE_ATLAS } from '@/systems/effects/particleTextureFactory';
import { animateWing, creature } from './wildlife';
import { trails } from '@/config/trails';
import { audioManager } from '@/systems/AudioManager';

// Small sources live in the scene. The landscape shader handles the distant response.
export function fieldSignal(scene: Phaser.Scene, rover: Rover, trip: FieldTripState) {
  const { world } = rover;
  const { event, colour } = world;
  const glow = scene.add.image(0, 0, PARTICLE_ATLAS, PARTICLE.glow).setDepth(3.2).setBlendMode(1).setTint(colour);
  const shaft = scene.add.image(0, 0, PARTICLE_ATLAS, PARTICLE.flare).setDepth(3.1).setBlendMode(1);
  const living = event === 'nursery' || event === 'migration';
  const stone = event === 'gravity';
  const guest = living
    ? creature(scene, 3.3)
    : stone
      ? scene.add.image(0, 0, 'surface-relics', 4).setDepth(3.3)
      : undefined;
  const plume = event === 'embers' || event === 'garden' || event === 'beacon';
  const mist = plume
    ? Array.from({ length: 10 }, () =>
        scene.add.image(0, 0, PARTICLE_ATLAS, PARTICLE.smoke).setDepth(5).setTint(colour)
      )
    : [];
  const launch = event === 'sails' || event === 'windows' || event === 'embers';
  const transport = launch ? scene.add.image(0, 0, 'transit', event === 'sails' ? '1' : '0').setDepth(-3) : undefined;
  const rays = ['shoal', 'suns', 'choir', 'dawn', 'leviathan'].includes(event);
  const light = rays ? scene.add.graphics().setDepth(3.1) : undefined;
  const prism = [0xff875c, 0xffcf6c, 0x6afab1, 0x87dfff, 0xc0adff];
  let note = 0,
    activated = 0;
  return (left: number, base: number, z: number, time: number, detail: boolean, inside: boolean) => {
    const at = trip.x,
      dx = at - rover.x;
    const x = (at - left) * z;
    const done = trip.progress === 1;
    const show = !inside && x >= -160 * z && x <= scene.scale.width + 160 * z;

    glow.setVisible(show);
    shaft.setVisible(show);
    guest?.setVisible(show);
    for (const cloud of mist) cloud.setVisible(show && detail && !done);
    if (done && !activated) activated = time;
    light?.setVisible(show);
    transport?.setVisible(show && done);
    if (!show) return;
    const height = terrain(world, at);
    const y = base - (height + rover.spec.lift + 18) * z;
    if (done && transport) {
      const progress = time ? Math.min(1, (time - activated) / 9) : 0.62;
      transport
        .setPosition(x + (progress - 0.35) * 270 * z, y - (80 + progress * 150) * z)
        .setAngle(-12)
        .setDisplaySize(78 * z, 65 * z)
        .setAlpha(0.82 - 0.56 * progress);
    }
    if (light) {
      light.clear();
      for (let i = 0; i < 5; i++) {
        const spread = (i - 2) * z;
        const beam = event === 'shoal' || event === 'suns' ? prism[i] : colour;
        light.lineStyle(2 * z, beam, 0.32 + 0.18 * Math.sin(i + time * 2));
        if (event === 'leviathan' || event === 'shoal') {
          light.lineBetween(x - 30 * z, y + spread * 4, x + 30 * z, y + spread * 4);
        } else {
          light.lineBetween(x + spread * 6, y, x + spread * 16, y - z * (57 + 23 * Math.sin(time * 1.6 + i)));
        }
      }
    }
    const proximity = Math.max(0, 1 - Math.abs(dx) / 400);
    const shimmer = 0.8 + 0.2 * Math.sin(time * 4);
    const gain = done ? 0.28 : 0.28 + 0.52 * proximity;
    glow
      .setPosition(x, y)
      .setDisplaySize(147 * z, 56 * z)
      .setAlpha(shimmer * gain);
    shaft
      .setPosition(x, y)
      .setTint(done ? 0xaaffdc : 0xffdc9a)
      .setDisplaySize(74 * z, 13 * z)
      .setAlpha(gain);
    if (guest) {
      if (living) animateWing(guest, time * trails[event].beat);
      const u = trip.progress;
      const size = (living ? 98 : 54) * z;
      guest
        .setPosition(x + Math.sin(time) * z * 17, y - (21 + u * 52 + 8 * Math.sin(time * 2)) * z)
        .setDisplaySize(size, living ? size * 0.625 : size)
        .setRotation(stone ? time * 0.46 : 0.32 * Math.sin(time))
        .setAlpha(0.86);
    }
    if (detail && !done)
      mist.forEach((v, i) => {
        const p = (time * 0.46 + i * 0.618) % 1;
        const rise = event === 'garden' ? 1 - p : p;
        const size = z * (18 + 44 * p);
        v.setPosition(x + (Math.sin(i * 9) * 66 + p * 15) * z, y + (14 - rise * 116) * z)
          .setDisplaySize(size, size * 1.45)
          .setAlpha(Math.sin(p * Math.PI) * 0.44);
      });
    if (!done && proximity > 0 && time >= note) {
      audioManager.playDiscoveryNote(
        world.chord[Math.round(trip.progress * 3)],
        0.08 + 0.22 * proximity,
        0,
        'sine',
        dx / 400
      );
      note = time + 2.6 - proximity * 1.6;
    }
  };
}
