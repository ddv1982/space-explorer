import { ambientTraffic } from '../shared/panorama';
import { measureInGame } from '@/ui/dom';
import { getShipHull } from '@/config/shipHulls';
import { fittingFrame } from '@/config/shipSystems';
import Phaser from 'phaser';
import type { PlayerStateData } from '@/systems/PlayerState';
import { getBackgroundMotion } from '@/config/motionSettings';
import { createPlanet } from '../shared/orbit';
import { filmImage } from '@/systems/flight/filmSprites';
import { approachShip } from '../passage/vista';
import { PARTICLE, PARTICLE_ATLAS, generateEffectsParticleTextures } from '@/systems/effects/particleTextureFactory';
import { audioManager } from '@/systems/AudioManager';
import { landscapeLoop } from '@/systems/audio/landscape';
import { undock } from './undock';

export function createHangar(
  scene: Phaser.Scene,
  state: PlayerStateData,
  planetSlot: HTMLElement,
  accent: number,
  grid: Phaser.GameObjects.Graphics
) {
  const bus = audioManager.ambience()?.environment;
  const room = bus && landscapeLoop(bus, 'hangar', 0.095);
  const traffic = ambientTraffic(scene, state.level, 1);
  const backdrop = scene.add.layer(scene.children.list.filter((item) => item !== grid)).setDepth(-9);
  const motion = getBackgroundMotion() === 'glide';
  const slot = measureInGame(scene, planetSlot);
  const x = slot.left + slot.width / 2;
  const y = slot.top + slot.height / 2;
  const unit = Math.max(1, Math.min(slot.width, slot.height));
  generateEffectsParticleTextures(scene);
  const deck = scene.textures.exists('deck')
    ? scene.add
        .image(x, y, 'deck')
        .setDisplaySize((unit * 8) / 7, (unit * 8) / 7)
        .setDepth(2)
    : null;
  const port = filmImage(scene, 4, 1)
    .setPosition(x, y - 0.07 * unit)
    .setDisplaySize(unit * 1.14, unit * 1.14);
  port.setTint(0x9eb0c8);
  const planet = createPlanet(scene, state.level, -1, false, undefined, state.runSeed);
  planet?.(x, y - unit * 0.14, unit * 0.68, 0xadc7df, 1, 0);
  const hull = getShipHull(state.hull);
  const alternate = hull.id !== 'vanguard';
  const pilot = approachShip(scene, hull.id);
  const ship = pilot.image;
  const ramp = scene.add
    .image(x, y + unit * 0.29, PARTICLE_ATLAS, PARTICLE.glow)
    .setDepth(3)
    .setTint(alternate ? hull.engineTint : accent)
    .setDisplaySize(unit * 0.74, unit * 0.2)
    .setAlpha(0.46)
    .setBlendMode(Phaser.BlendModes.ADD);
  pilot.place(x, y + unit * 0.115, unit * 0.68, 0, 0);
  const fittings = scene.add
    .image(ship.x, ship.y, 'fittings')
    .setDisplaySize(unit * (alternate ? 0.47 : 0.63), unit * (alternate ? 0.28 : 0.51))
    .setDepth(6.5);
  const service = [-1, 1].map((side) => {
    const drone = scene.add
      .image(x + side * unit * 0.34, y + unit * 0.14, 'helper-ship')
      .setDepth(8)
      .setDisplaySize(0.072 * unit, 0.09 * unit)
      .setAngle(side * 74);
    if (motion)
      scene.tweens.add({
        targets: drone,
        y: drone.y - side * unit * 0.12,
        duration: 2800 + side * 340,
        ease: 'Sine.InOut',
        yoyo: true,
        repeat: -1,
      });
    return drone;
  });
  function install() {
    const style = state.systems.late;
    fittings.setVisible(!!style);
    if (style) fittings.setFrame(String(fittingFrame(style)), false, false);
    if (motion) scene.tweens.add({ targets: ramp, alpha: { from: 0.88, to: 0.46 }, duration: 600 });
  }
  install();
  const bay = {
    x,
    y,
    unit,
    accent,
    grid,
    backdrop,
    deck,
    port,
    planet,
    pilot,
    ramp,
    service,
    hull,
    fittings,
    level: state.level,
    seed: state.runSeed,
  };
  let departure: ReturnType<typeof undock> | undefined;
  return {
    install,
    update(delta: number) {
      if (departure) departure.update(delta);
      else {
        planet?.advance(delta);
        traffic(delta);
      }
    },
    launch(onComplete: () => void) {
      scene.tweens.killTweensOf([...service, ramp]);
      room?.stop();
      departure = undock(scene, bay, onComplete);
    },
    destroy() {
      room?.stop();
      departure?.destroy();
    },
  };
}
