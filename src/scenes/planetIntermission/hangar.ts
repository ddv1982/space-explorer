import { createWeather } from '@/systems/weather/weather';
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
  createPlanet(scene, state.level, -1)?.(x, y - unit * 0.14, unit * 0.68, 0xadc7df);
  const weather = createWeather(scene, state.level, state.runSeed, -1);
  const ramp = scene.add
    .image(x, y + unit * 0.29, PARTICLE_ATLAS, PARTICLE.glow)
    .setDepth(3)
    .setTint(accent)
    .setDisplaySize(unit * 0.74, unit * 0.2)
    .setAlpha(0.46)
    .setBlendMode(Phaser.BlendModes.ADD);
  const ship = filmImage(scene, 1, 6)
    .setDisplaySize(unit * 0.68, unit * 0.68)
    .setPosition(x, y + unit * 0.115);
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
    update: (delta: number) => weather?.(x, y - unit * 0.14, unit * 0.68, delta, 0.81),
    launch() {
      for (const drone of service) drone.setVisible(false);
      hardware.setVisible(false);
      return ship;
    },
  };
}
