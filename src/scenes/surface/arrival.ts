import { lander } from './lander';
import type Phaser from 'phaser';
import type { ShipHullId } from '@/config/shipHulls';
import { ease } from '@/systems/flight/passage';
import type { Landing } from '@/systems/exploration/landing';
import { PARTICLE_ATLAS, PARTICLE } from '@/systems/effects/particleTextureFactory';
import type { approachShip } from '../passage/vista';
import type { Light } from './light';

// One small reusable pool handles plasma, cloud wisps and the touchdown wash.
export function arrivalArt(
  scene: Phaser.Scene,
  pose: Landing,
  hull: ShipHullId,
  pilot: ReturnType<typeof approachShip>
) {
  const { rover } = pose;
  const { world } = rover;
  const dock = rover.spec.lift ? undefined : lander(scene, pose, hull, pilot.image.tintTopLeft);
  const veil = scene.add.rectangle(0, 0, 1, 1, 0x030916).setOrigin(0).setDepth(12);
  const dust = world.event === 'beacon' || world.event === 'windows';
  const heat = world.event === 'embers';
  const mist = scene.add
    .rectangle(0, 0, 1, 1, heat ? 0x9b4838 : dust ? 0xb5896d : 0x7991ac)
    .setOrigin(0)
    .setDepth(9.4);
  const plume: Phaser.GameObjects.Image[] = [];
  function fillPlume() {
    for (let i = 0; i < 26; i++)
      plume.push(
        scene.add
          .image(0, 0, PARTICLE_ATLAS, i < 10 ? PARTICLE.glow : PARTICLE.smoke)
          .setDepth(i < 10 ? 5.8 : 10)
          .setBlendMode(i < 10 ? 1 : 0)
          .setVisible(false)
      );
  }
  let resting = false;
  return (left: number, base: number, z: number, sky: Light, away: boolean) => {
    const { width: w, height: h } = scene.scale,
      span = Math.min(w, h);
    const m = pose;
    const t = m.progress;
    const pad = dock?.(left, base, z, sky, away);
    if (t === 1 && resting) return;
    resting = t === 1;
    if (resting) {
      for (const puff of plume) puff.destroy();
      plume.length = 0;
    } else if (!plume.length && (m.heat || m.cloud || m.wash)) fillPlume();
    const cx = w * (0.5 + 0.09 * Math.sin(t * 10)),
      cy = h * (0.41 + 0.38 * t);
    const size = span * (0.42 + 0.14 * Math.sin(t * 9));
    pilot.place(cx, cy, size, Math.sin(t * 15) * 0.63, 0.65 + m.heat * 0.43, !m.pickup && t <= 0.34 ? 1 : 0);
    const fade = Math.max(1 - ease(t / 0.075), m.cut ? ease((t - 0.86) / 0.13) : 0);
    veil
      .setVisible(fade > 0)
      .setDisplaySize(w, h)
      .setAlpha(fade);
    mist
      .setVisible(m.cloud > 0)
      .setDisplaySize(w, h)
      .setAlpha(Math.min(1, m.cloud * 1.14));
    const floor = base - (dock && !m.pickup ? m.pad : rover.surface(rover.x)) * z;
    const skyTint = heat ? 0xff9467 : dust ? 0xe8c496 : world.colour;
    for (let i = 0; i < plume.length; i++) {
      const actor = plume[i],
        side = i % 2 ? 1 : -1;
      const f = (sky.time * 1.18 + i * 0.618) % 1;
      const rear = i < 10;
      const strength = rear ? m.heat + m.wash : m.cloud + m.wash;
      actor.setVisible(strength > 0.001);
      if (!actor.visible) continue;
      if (m.wash > 0) {
        const x = pad ?? (rover.x - left) * z;

        const colour = heat
          ? 0xff8a36
          : dust
            ? 0xd4aa83
            : rover.spec.lift
              ? 0xb8edff
              : world.event === 'choir'
                ? 0xc5eaff
                : world.event === 'shoal'
                  ? 0xacc6a0
                  : 0x9ba39f;
        if (rear && dock && !m.pickup)
          actor
            .setPosition(x + side * 76 * z, floor - (28 + 45 * m.height) * z)
            .setDisplaySize(25 * z, (98 + 18 * f) * z)
            .setAlpha(0.18 * m.wash)
            .setTint(0x92eaff)
            .setRotation(0);
        else
          actor
            .setPosition(x + side * (52 + f * 145) * z, floor - (3 + 15 * f) * z)
            .setDisplaySize((53 + 106 * f) * z, (20 + 49 * f) * z)
            .setTint(colour)
            .setAlpha(0.51 * m.wash * Math.sin(f * Math.PI))
            .setRotation(0);
      } else if (rear) {
        actor
          .setPosition(cx + side * size * (0.15 + 0.28 * f), cy + size * (-0.17 + 0.54 * f))
          .setDisplaySize(size * 0.16, size * (0.21 + 0.42 * f))
          .setRotation(-side * 0.41)
          .setTint(i % 3 ? 0xff631e : 0xffe6a3)
          .setAlpha(0.85 * m.heat * (1 - f));
      } else {
        const k = (i * 0.382) % 1;
        actor
          .setPosition(w * (k + side * (t - 0.34) * 1.6), h * (0.5 + 0.32 * Math.sin(i * 15) + (t - 0.34) * 3))
          .setDisplaySize(w * 0.73, span * 0.92)
          .setTint(i % 2 ? 0xc0cfdd : skyTint)
          .setAlpha(m.cloud * 0.87)
          .setRotation(i);
      }
    }
  };
}
