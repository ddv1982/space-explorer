import Phaser from 'phaser';
import { POWER_UP_TINTS } from '../utils/spriteFactory/powerUpTextures';
import { collectShield } from './PlayerState';
import { colorToHexString } from '../utils/colorUtils';
import type { Player } from '../entities/Player';
import type { PowerUp, PowerUpType } from '../entities/PowerUp';
import type { EffectsManager } from './EffectsManager';
import { audioManager } from './AudioManager';
import { createShipLabel } from './effects/ephemeralOverlayTweens';

const POWER_UP_DROP_CHANCE = 0.12;
const POWER_UP_TYPES: PowerUpType[] = ['health', 'shield', 'rapidfire'];

const POWER_UP_LABELS: Record<PowerUpType, string> = {
  health: 'HULL REPAIRED',
  shield: '+1 SHIELD',
  rapidfire: 'RAPID FIRE · 8s',
};

export function trySpawnRandomPowerUp(group: Phaser.Physics.Arcade.Group, x: number, y: number): void {
  if (Math.random() > POWER_UP_DROP_CHANCE) {
    return;
  }

  spawnGuaranteedPowerUp(group, x, y);
}

/**
 * Marked Ace reward: always spawns a power-up. Callers must branch on the ace
 * flag instead of also rolling trySpawnRandomPowerUp, so the guaranteed drop
 * is never duplicated by the normal drop roll.
 */
export function spawnGuaranteedPowerUp(group: Phaser.Physics.Arcade.Group, x: number, y: number): void {
  const type = Phaser.Utils.Array.GetRandom(POWER_UP_TYPES);
  spawnPowerUp(group, x, y, type);
}

export function spawnPowerUp(group: Phaser.Physics.Arcade.Group, x: number, y: number, type: PowerUpType): void {
  const powerUp = (group.getFirstDead(false) as PowerUp | null) ?? (group.get(x, y) as PowerUp | null);

  powerUp?.spawn(x, y, type);
}

export function applyPowerUpPickup(
  scene: Phaser.Scene,
  player: Player,
  effectsManager: EffectsManager,
  type: PowerUpType
): void {
  audioManager.playSfx('powerUpPickup');

  let label = POWER_UP_LABELS[type];
  switch (type) {
    case 'health':
      if (player.hp === player.maxHp) label = 'HULL FULL';
      player.hp = Math.min(player.hp + 2, player.maxHp);
      break;
    case 'shield':
      if (!collectShield(player)) label = 'SHIELD FULL';
      break;
    case 'rapidfire':
      player.boostFireRate();
      break;
  }

  effectsManager.createSparkBurst(player.x, player.y);
  effectsManager.createPowerUpBurst(player.x, player.y, POWER_UP_TINTS[type]);

  createShipLabel(scene, player.x, player.y, label, colorToHexString(POWER_UP_TINTS[type]));
}
