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
  finish: () => void
) {
  generateEffectsParticleTextures(scene);
  const sky = daylight(scene, world);
  const ship = approachShip(scene, hull);
  ship.image.setTint(hullTint(hull));
  const radio = receiver();
  layer.append(radio.node);
  const voice = dialogue(['origin1', 'origin2', 'origin3', 'origin4'], 25, (id) => radio.speak(id));
  const lamps = Array.from({ length: 14 }, () =>
    scene.add.image(0, 0, PARTICLE_ATLAS, PARTICLE.flare).setBlendMode(1).setTint(0xffda8b)
  );
  let elapsed = 0,
    lit = 0;
  return (dt: number, title: HTMLElement) => {
    const { width: w, height: h } = scene.scale;
    elapsed += dt;
    title.hidden = elapsed >= 2.6;
    if (title.hidden) voice.update(dt);
    const t = voice.progress;
    const departure = still ? 0 : ease((t - 0.69) / 0.31);
    sky(still ? 8 : 4 + 5 * t, 0, still ? 1 : 1 + 0.16 * departure, still ? 0 : elapsed);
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
      const a = (i * Math.PI) / 7 - Math.PI / 2;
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
