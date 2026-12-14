import { getShipHull } from '@/config/shipHulls';
import { PLAYER_SPRITE, restingFrame } from '@/config/shipyardSprites';
import { fittingFrame } from '@/config/shipSystems';
import Phaser from 'phaser';
import type { PlayerStateData } from '@/systems/PlayerState';
import { getBackgroundMotion } from '@/config/motionSettings';
import { createPlanet } from '../shared/orbit';
import { filmImage } from '../passage/vista';
import { PARTICLE, PARTICLE_ATLAS, generateEffectsParticleTextures } from '@/systems/effects/particleTextureFactory';

export function createHangar(
  scene: Phaser.Scene,
  state: PlayerStateData,
  x: number,
  y: number,
  d: number,
  accent: number
) {
  const motion = getBackgroundMotion() === 'glide';
  const unit = Math.max(1, d);
  generateEffectsParticleTextures(scene);
  if (scene.textures.exists('deck'))
    scene.add
      .image(x, y, 'deck')
      .setDisplaySize((unit * 8) / 7, (unit * 8) / 7)
      .setDepth(2);
  const port = filmImage(scene, 4, 1)
    .setPosition(x, y - 0.07 * unit)
    .setDisplaySize(unit * 1.14, unit * 1.14);
  port.setTint(0x9eb0c8);
  const planet = createPlanet(scene, state.level, -1, false, undefined, state.runSeed);
  planet?.(x, y - unit * 0.14, unit * 0.68, 0xadc7df, 1, 0);
  const hull = getShipHull(state.hull);
  const alternate = hull.id !== 'vanguard' && scene.textures.exists(hull.textureKey);
  const ramp = scene.add
    .image(x, y + unit * 0.29, PARTICLE_ATLAS, PARTICLE.glow)
    .setDepth(3)
    .setTint(alternate ? hull.engineTint : accent)
    .setDisplaySize(unit * 0.74, unit * 0.2)
    .setAlpha(0.46)
    .setBlendMode(Phaser.BlendModes.ADD);
  // Foreshorten the alternate flight sprites to sit on the sloping deck beside the service drones.
  const ship = alternate
    ? scene.add
        .image(x, y, hull.textureKey, String(restingFrame(PLAYER_SPRITE)))
        .setDepth(6)
        .setDisplaySize(unit * 0.68, unit * 0.46)
    : filmImage(scene, 1, 6).setDisplaySize(unit * 0.68, unit * 0.68);
  ship.setPosition(x, y + unit * 0.115);
  const fittings = scene.add
    .image(ship.x, ship.y + (alternate ? unit * 0.05 : 0), 'fittings')
    .setDisplaySize(unit * (alternate ? 0.47 : 0.63), unit * (alternate ? 0.34 : 0.51))
    .setDepth(6.5);
  const hardware = scene.add
    .graphics()
    .setPosition(x, y)
    .setScale(unit / 400)
    .setDepth(7);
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
    const { upgrades } = state;
    const style = state.systems.late;
    fittings.setVisible(!!style);
    if (style) fittings.setFrame(String(fittingFrame(style)), false, false);
    hardware.clear();
    for (const side of [-1, 1]) {
      hardware.fillStyle(0xffb450);
      for (let i = 0; i < upgrades.hp; i++) hardware.fillRect(side * (27 + i * 5) - 2, 62, 3, 7);
      hardware.fillStyle(0x84f6ff);
      for (let i = 0; i < upgrades.damage; i++) hardware.fillRect(side * (67 + i * 5) - 2, 43, 3, 10);
      hardware.fillStyle(0xffdf9a);
      for (let i = 0; i < upgrades.turrets; i++) hardware.fillCircle(side * (91 - i * 9), 67, 3);
      if (upgrades.fireRate) hardware.fillRect(side * 22 - 6, 99, 12, 2 + upgrades.fireRate);
    }
    if (upgrades.shield) {
      hardware.lineStyle(1.5, 0x71ddff, 0.65);
      hardware.strokeEllipse(0, 51, 248 + upgrades.shield * 5, 122);
    }
    if (motion) scene.tweens.add({ targets: ramp, alpha: { from: 0.88, to: 0.46 }, duration: 600 });
  }
  install();
  return {
    install,
    update: (delta: number) => planet?.advance(delta),
    launch() {
      for (const drone of service) drone.setVisible(false);
      fittings.setVisible(false);
      hardware.setVisible(false);
      return ship;
    },
  };
}
