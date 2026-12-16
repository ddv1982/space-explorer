import type Phaser from 'phaser';
import type { Surface } from '@/config/surfaces';
import type { ShipHullId } from '@/config/shipHulls';
import { hullTint } from '@/config/mastery';
import { ease } from '@/systems/flight/passage';
import { generateEffectsParticleTextures, PARTICLE, PARTICLE_ATLAS } from '@/systems/effects/particleTextureFactory';
import { approachShip } from '../passage/vista';
import { dialogue, receiver } from '../cinematics/radio';
import { daylight } from './light';
import { audioManager } from '@/systems/AudioManager';

/** The fourteen beacons answer one another, then the pilot flies through the first gate. */
export function firstLamp(
  scene: Phaser.Scene,
  world: Surface,
  hull: ShipHullId,
  layer: HTMLElement,
  still: boolean,
  finish: () => void,
  home = false
) {
  generateEffectsParticleTextures(scene);
  const sky = daylight(scene, world);
  const ship = approachShip(scene, hull);
  ship.image.setTint(hullTint(hull));
  const radio = receiver();
  layer.append(radio.node);
  const fleet = home
    ? Array.from({ length: 14 }, (_, i) =>
        scene.add
          .image(0, 0, 'transit', i % 3 ? '1' : '0')
          .setDepth(-1)
          .setVisible(false)
      )
    : [];
  const voice = home ? undefined : dialogue(['origin1', 'origin2', 'origin3', 'origin4'], 25, (id) => radio.speak(id));
  const lamps = Array.from({ length: 14 }, () =>
    scene.add.image(0, 0, PARTICLE_ATLAS, PARTICLE.flare).setBlendMode(1).setTint(0xffda8b)
  );
  let elapsed = 0,
    lit = 0;
  return (dt: number, title: HTMLElement) => {
    const { width: w, height: h } = scene.scale;
    elapsed += dt;
    if (elapsed >= 2.6) voice?.update(dt);
    const t = voice?.progress ?? ease((elapsed - 2.6) / 22);
    const hidden = elapsed >= 2.6 && (!home || t >= 0.98);
    if (title.hidden !== hidden) title.hidden = hidden;
    if (home) {
      const size = Math.min(w, h);
      fleet.forEach((v, i) => {
        const gate = ease((t - i * 0.023) * 6);
        const side = i % 2 ? -1 : 1;
        const depth = still ? 0.65 : ease((t - i * 0.018) * 1.3);
        const width = size * (0.018 + depth * 0.11);
        v.setVisible(gate > 0)
          .setAlpha(gate * (1 - ease((t - 0.85) * 7)))
          .setPosition(
            w * 0.5 + side * size * (0.07 + i * 0.023) * (0.6 + depth),
            h * (0.41 + depth * 0.26) + size * 0.044 * Math.sin(i * 3.1)
          )
          .setDisplaySize(width, width * 0.8);
      });
      const message =
        t < 0.42
          ? 'Every road you charted is lit.'
          : t < 0.8
            ? 'The last survey crew has found its way home.'
            : 'No one flies alone.';
      if (elapsed >= 2.6 && t < 0.98) {
        if (title.textContent !== message) title.textContent = message;
      }
    }
    const departure = still ? 0 : ease((t - 0.69) / 0.31);
    sky(still ? 8 : 4 + 5 * t, home && !still ? 12000 * t : 0, still ? 1 : 1 + 0.16 * departure, still ? 0 : elapsed);
    const size = Math.min(w, h);
    ship.place(
      w * (0.5 - 0.16 * (1 - departure)),
      h * (0.76 - 0.3 * departure),
      size * (0.32 - 0.309 * departure),
      still ? 0 : -Math.sin(departure * Math.PI),
      0.38 + departure,
      1 - ease((t - 0.92) / 0.08)
    );
    lamps.forEach((lamp, i) => {
      const a = (i * Math.PI) / 7 - Math.PI / 2 + (home && !still ? t * 1.7 : 0);
      const intensity = ease((t - 0.16 - i * 0.04) * 16);
      if (i === lit && intensity > 0) {
        audioManager.playDiscoveryNote([0, 5, 7, 12][i % 4], 0.34);
        lit++;
      }
      lamp
        .setPosition(w * 0.5 + size * 0.28 * Math.cos(a), h * 0.46 + size * 0.28 * Math.sin(a))
        .setDisplaySize(size * 0.16, size * 0.16)
        .setAlpha(intensity);
    });
    if (t >= 1 && !audioManager.speech.speaking) finish();
  };
}
