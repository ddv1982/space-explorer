import { combatWidth } from '@/utils/flightFrame';
import Phaser from 'phaser';
import { wornRefits, type Branches } from '@/config/UpgradesConfig';
import type { LoadoutContext } from './contracts';
import { grantBattleShield } from './actions';
import { BULLET_SPEED } from '@/config/constants';
import { fittingFrame } from '@/config/shipSystems';
import { getBackgroundMotion } from '@/config/motionSettings';
import { createShipLabel } from '../effects/ephemeralOverlayTweens';

const MEND_MS = 760;
/** The repair green at its moment `t`, rising from black and falling back to it. */
function repairGlow(t: number) {
  const k = t > 0 && t < 1 ? Math.sin(Math.PI * t) : 0;
  return (Math.round(0x08 * k) << 16) | (Math.round(0xd8 * k) << 8) | Math.round(0x48 * k);
}
const GHOST_WING_ANGLES = [-12, 0, 12] as const;

/** Equipment rides on the visual hull. The pilot's physics body never changes. */
export function loadout(s: LoadoutContext, branches: Branches = {}) {
  const { scene, player, shipSystems, enemyPool, bulletPool } = s;
  const gear = scene.add.image(0, 0, 'fittings').setVisible(false).setDepth(5.01);
  // Same sheet, one depth: every part a specialisation bolts on costs a single draw call.
  const parts = wornRefits(branches).map((frame) => scene.add.image(0, 0, 'refits', String(frame)).setDepth(5.005));
  /** Repair light: the hull itself, washed in green from tail to nose. */
  let seam: Phaser.GameObjects.Image | undefined;
  let mending = 0;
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
    shipSystems.signature.gain(0.09);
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
  function syncParts() {
    if (!parts.length && !seam) return;
    const bank = Math.abs(Number(player.frame.name) - 4) / 4;
    const shown = player.isAlive && player.visible;
    for (const part of parts)
      part
        .setVisible(shown)
        .setPosition(player.x, player.y)
        .setRotation(player.rotation)
        .setAlpha(player.alpha)
        .setScale(1 - 0.16 * bank, 1);
    if (!seam) return;
    seam.setVisible(shown && mending > 0);
    if (!seam.visible) return;
    // Light enters at the tail and leaves at the nose. Black adds nothing.
    const t = 1 - mending / MEND_MS;
    const nose = repairGlow(t * 1.6 - 0.6),
      tail = repairGlow(t * 1.6);
    seam
      .setFrame(player.frame.name)
      .setPosition(player.x, player.y)
      .setRotation(player.rotation)
      .setTint(nose, nose, tail, tail);
  }
  function mend() {
    const hullKey = player.hull.textureKey;
    seam ??= scene.add
      .image(0, 0, hullKey)
      .setDepth(5.02)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTintMode(Phaser.TintModes.FILL);
    mending = MEND_MS;
  }
  const sync = () => {
    syncGear();
    syncParts();
  };
  scene.events.on(Phaser.Scenes.Events.PRE_RENDER, sync);
  function update(dt: number) {
    recovery = Math.max(0, recovery - dt);
    mending = Math.max(0, mending - dt);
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
    mend,
    update,
    destroy() {
      scene.events.off(Phaser.Scenes.Events.PRE_RENDER, sync);
      dismissDecoy();
    },
    clear() {
      dismissDecoy();
      gear.setVisible(false);
      for (const part of parts) part.setVisible(false);
      seam?.setVisible(false);
      // A repair cut short by a loss must not play on the ship that replaces it.
      mending = 0;
    },
  };
}
