import { combatWidth } from '@/utils/flightFrame';
import Phaser from 'phaser';
import type { LoadoutContext } from './contracts';
import { grantBattleShield } from './actions';
import { BULLET_SPEED } from '@/config/constants';
import { fittingFrame } from '@/config/shipSystems';
import { getBackgroundMotion } from '@/config/motionSettings';
import { createShipLabel } from '../effects/ephemeralOverlayTweens';

const GHOST_WING_ANGLES = [-12, 0, 12] as const;

/** Equipment rides on the visual hull. The pilot's physics body never changes. */
export function loadout(s: LoadoutContext) {
  const { scene, player, shipSystems, enemyPool, bulletPool } = s;
  const gear = scene.add.image(0, 0, 'fittings').setVisible(false).setDepth(5.01);
  let ghost: Phaser.GameObjects.Image | undefined;
  let life = 0,
    cooldown = 0;
  function dismissDecoy() {
    life = 0;
    ghost?.setVisible(false);
    enemyPool.decoy = null;
  }
  function deployDecoy(free = false) {
    const { support, late } = shipSystems.getSystems();
    if (late !== 'salvager' || !player.isAlive) return;
    if (!free && (cooldown > 0 || shipSystems.getGunCharge() < 0.2)) return;
    if (!free) {
      shipSystems.adjustCharge(-0.1);
      cooldown = 6800;
    }
    life = 1900;
    const width = combatWidth(scene.scale);
    const side = player.x > width / 2 ? -1 : 1;
    const hullKey = player.hull.textureKey;
    ghost ??= scene.add.image(0, 0, hullKey).setDepth(2.78).setTint(0xb78bff);
    if (ghost.texture.key !== hullKey) ghost.setTexture(hullKey, player.frame.name);
    const gx = player.x + side * Math.min(140, width * 0.27);
    const gy = player.y;
    ghost.setFrame(player.frame.name).setPosition(gx, gy).setVisible(true);
    enemyPool.decoy = ghost;
    // Ghost Wing (Wingman + Spectre): deploying a decoy fires a 3-bolt flanking salvo from it.
    if (support === 'wingman') {
      const speed = Math.abs(BULLET_SPEED);
      for (const deg of GHOST_WING_ANGLES) {
        const rad = (deg * Math.PI) / 180;
        bulletPool.fire(gx, gy - 16, Math.sin(rad) * speed, -Math.cos(rad) * speed);
      }
    }
  }
  let grazes = 0;
  let streakTime = 0;
  let recovery = 0;
  function resetStreak(delay: number) {
    grazes = streakTime = 0;
    recovery = delay;
  }
  function graze() {
    const style = shipSystems.getSystems().late;
    if (style === 'overdrive') shipSystems.adjustCharge(0.035);
    if (style === 'salvager') deployDecoy(false);
    shipSystems.signature.gain(0.045 * player.hull.grazeChargeScale);
    if (recovery > 0 || player.phased) return;
    if (!grazes) streakTime = 1350;
    if (++grazes < 3) return;
    resetStreak(2400);
    shipSystems.adjustCharge(0.08);
    shipSystems.signature.gain(0.075);
    createShipLabel(scene, player.x, player.y, 'THREAD THE NEEDLE', '#91f6ff', 900);
  }
  function hit() {
    resetStreak(Math.max(800, recovery));
    if (
      player.isAlive &&
      player.hp > 0 &&
      shipSystems.getSystems().late === 'bulwark' &&
      !player.shields &&
      shipSystems.getGunCharge() >= 0.5 &&
      grantBattleShield(s)
    ) {
      shipSystems.adjustCharge(-0.5);
      createShipLabel(scene, player.x, player.y, 'RESERVE SHIELD', '#ffcf80');
    }
  }
  function syncGear() {
    const style = shipSystems.getSystems().late;
    gear.setVisible(!!style && player.isAlive && player.visible);
    if (gear.visible && style) {
      const bank = Number(player.frame.name);
      const frame = String(fittingFrame(style) + (bank < 3 ? -1 : bank > 5 ? 1 : 0));
      if (gear.frame.name !== frame) gear.setFrame(frame);
      gear.setPosition(player.x, player.y).setRotation(player.rotation).setAlpha(player.alpha);
    }
  }
  scene.events.on(Phaser.Scenes.Events.PRE_RENDER, syncGear);
  function update(dt: number) {
    recovery = Math.max(0, recovery - dt);
    if (grazes && (streakTime -= dt) <= 0) resetStreak(0);
    cooldown = Math.max(0, cooldown - dt);
    if (!ghost || life <= 0) return;
    life -= dt;
    if (life <= 0 || !player.isAlive || shipSystems.getSystems().late !== 'salvager') return dismissDecoy();
    if (getBackgroundMotion() === 'glide') ghost.y = Math.max(40, ghost.y - dt * 0.063);
    ghost.setAlpha(0.56 * Math.min(1, life / 450));
  }
  return {
    graze,
    deployDecoy,
    hit,
    update,
    destroy() {
      scene.events.off(Phaser.Scenes.Events.PRE_RENDER, syncGear);
      dismissDecoy();
    },
    clear() {
      dismissDecoy();
      gear.setVisible(false);
    },
  };
}
