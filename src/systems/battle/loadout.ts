import type Phaser from 'phaser';
import type { Sector } from '@/scenes/gameScene/gameplaySession';
import { fittingFrame } from '@/config/shipSystems';
import { getBackgroundMotion } from '@/config/motionSettings';
import { createShipLabel } from '../effects/ephemeralOverlayTweens';
import { shield } from './terrain';

/** Equipment rides on the visual hull. The pilot's physics body never changes. */
export function loadout(s: Sector) {
  const { scene, player, shipSystems, enemyPool } = s;
  const gear = scene.add.image(0, 0, 'fittings').setVisible(false).setDepth(5.01);
  let ghost: Phaser.GameObjects.Image | undefined;
  let life = 0,
    cooldown = 0;
  function dismissDecoy() {
    life = 0;
    ghost?.setVisible(false);
    enemyPool.decoy = null;
  }
  function graze() {
    const style = shipSystems.getSystems().late;
    if (style === 'overdrive') shipSystems.adjustCharge(0.035);
    if (style !== 'salvager' || cooldown > 0 || shipSystems.getGunCharge() < 0.2) return;
    shipSystems.adjustCharge(-0.1);
    life = 1900;
    cooldown = 6800;
    const side = player.x > scene.scale.width / 2 ? -1 : 1;
    ghost ??= scene.add.image(0, 0, 'player-ship').setDepth(2.78).setTint(0xb78bff);
    ghost
      .setFrame(player.frame.name)
      .setPosition(player.x + side * Math.min(140, scene.scale.width * 0.27), player.y)
      .setVisible(true);
    enemyPool.decoy = ghost;
  }
  function hit() {
    if (
      player.isAlive &&
      player.hp > 0 &&
      shipSystems.getSystems().late === 'bulwark' &&
      !player.shields &&
      shipSystems.getGunCharge() >= 0.5 &&
      shield(s)
    ) {
      shipSystems.adjustCharge(-0.5);
      createShipLabel(scene, player.x, player.y, 'RESERVE SHIELD', '#ffcf80');
    }
  }
  function update(dt: number) {
    const style = shipSystems.getSystems().late;
    gear.setVisible(!!style && player.isAlive && player.visible);
    if (gear.visible && style) {
      const bank = Number(player.frame.name);
      const frame = String(fittingFrame(style) + (bank < 3 ? -1 : bank > 5 ? 1 : 0));
      if (gear.frame.name !== frame) gear.setFrame(frame);
      gear.setPosition(player.x, player.y).setRotation(player.rotation).setAlpha(player.alpha);
    }
    cooldown = Math.max(0, cooldown - dt);
    if (!ghost || life <= 0) return;
    life -= dt;
    if (life <= 0 || !player.isAlive || style !== 'salvager') return dismissDecoy();
    if (getBackgroundMotion() === 'glide') ghost.y = Math.max(40, ghost.y - dt * 0.063);
    ghost.setAlpha(0.56 * Math.min(1, life / 450));
  }
  return {
    graze,
    hit,
    update,
    clear() {
      dismissDecoy();
      gear.setVisible(false);
    },
  };
}
