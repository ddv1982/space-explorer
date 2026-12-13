import { withCanvasTexture } from '@/utils/generatedTexture';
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
  scene.add
    .image(x, y, landingDeck(scene))
    .setDisplaySize((unit * 8) / 7, (unit * 8) / 7)
    .setDepth(2);
  const port = filmImage(scene, 4, 1)
    .setPosition(x, y - 0.07 * unit)
    .setDisplaySize(unit * 1.14, unit * 1.14);
  port.setTint(0x9eb0c8);
  createPlanet(scene, state.level, -1)?.(x, y - unit * 0.14, unit * 0.68, 0xadc7df);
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
    launch() {
      for (const drone of service) drone.setVisible(false);
      hardware.setVisible(false);
      return ship;
    },
  };
}
// Bake the converging seams once so they stay smooth at phone sizes. The texture and
// its mip levels are shared across bays, including restarts after rotation.
function landingDeck(scene: Phaser.Scene) {
  return withCanvasTexture(scene, 'landing-deck', 1024, 1024, (ctx) => {
    ctx.translate(512, 512);
    ctx.scale(2.24, 2.24);
    const line = (x: number, y: number, u: number, v: number, colour: string, width: number) => {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(u, v);
      ctx.strokeStyle = colour;
      ctx.lineWidth = width;
      ctx.stroke();
    };
    const floor = ctx.createLinearGradient(0, 46, 0, 192);
    floor.addColorStop(0, '#2d4d70');
    floor.addColorStop(0.24, '#0e233a');
    floor.addColorStop(1, '#040d1c');
    ctx.fillStyle = floor;
    ctx.beginPath();
    ctx.moveTo(-155, 46);
    ctx.lineTo(155, 46);
    ctx.lineTo(222, 192);
    ctx.lineTo(-222, 192);
    ctx.closePath();
    ctx.fill();
    for (let i = 0; i < 9; i++) {
      const depth = (i / 8) ** 2,
        edge = 155 + depth * 66,
        y = 46 + 146 * depth;
      line(-edge, y, edge, y, '#b1daff55', 1.2);
    }
    for (const side of [-1, 1]) {
      for (let i = 1; i <= 5; i++) line(side * i * 28, 46, side * i * 44, 192, '#b8daff44', 1.6);
      ctx.fillStyle = '#192e46';
      ctx.fillRect(side * 153 - 9, -98, 18, 151);
      ctx.fillStyle = '#668ca6';
      ctx.fillRect(side * 153 - 8, -98, 5, 148);
      ctx.fillStyle = '#96faff';
      for (let j = 0; j < 5; j++) ctx.fillRect(side * 153 - 2, -84 + j * 26, 4, 16);
      line(side * 95, 49, side * 152, 190, '#9bffff', 3);
      line(side * 106, 49, side * 170, 190, '#ffb55d', 2);
    }
    ctx.beginPath();
    ctx.ellipse(0, 125, 120, 37, 0, 0, 2 * Math.PI);
    ctx.fillStyle = '#19364f';
    ctx.fill();
    ctx.strokeStyle = '#7ed6ff';
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(0, 118, 97, 20, 0, 0, 2 * Math.PI);
    ctx.fillStyle = '#010512';
    ctx.fill();
  });
}
