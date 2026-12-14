import type { EnemyBase } from '@/entities/enemies/EnemyBase';
import type { Player } from '@/entities/Player';
import type { EffectsManager } from '../EffectsManager';
import { collectShield } from '../PlayerState';

export function damageEnemy(
  ctx: { readonly effectsManager: Pick<EffectsManager, 'createEnemyExplosion'> },
  ship: EnemyBase,
  amount: number
): void {
  ship.takeDamage(amount);
  if (!ship.active) ctx.effectsManager.createEnemyExplosion(ship.x, ship.y, ship.enemyType, 1);
}

export function grantBattleShield(ctx: {
  readonly player: Pick<Player, 'shields' | 'x' | 'y'>;
  readonly effectsManager: Pick<EffectsManager, 'createShieldImpact'>;
}): boolean {
  if (!collectShield(ctx.player)) return false;
  ctx.effectsManager.createShieldImpact(ctx.player.x, ctx.player.y);
  return true;
}
