import type { Branches } from '@/config/UpgradesConfig';
import { collectShield } from '../PlayerState';
import type { PlayerHitResult } from '../PlayerDamage';
import { createShipLabel } from '../effects/ephemeralOverlayTweens';
import type { BattlefieldContext } from './contracts';

// One timer per fitted part. Only the live sector clock advances these.
export function refitEffects(
  { scene, player, bulletPool, effectsManager }: BattlefieldContext,
  parts: Branches,
  mend: () => void
) {
  let repair = 15000,
    shield = 18000;
  return {
    hit(result?: PlayerHitResult) {
      repair = 15000;
      if (!result) {
        shield = 18000;
        return;
      }
      if (parts.hp === 'armor' && result.outcome !== 'absorbed') effectsManager.createArmourChip(player.x, player.y);
      if (parts.shield !== 'reflect' || result.outcome !== 'absorbed') return;
      effectsManager.createReflection(player.x, player.y);
      for (const dx of [-130, 0, 130]) bulletPool.fire(player.x, player.y - 18, dx, -690, { pierce: true }, 'lance');
    },
    update(dt: number) {
      if (!player.isAlive) return;
      if (parts.hp === 'regen' && player.hp < player.maxHp && (repair -= dt) <= 0) {
        repair = 15000;
        player.hp = Math.min(player.hp + 1, player.maxHp);
        createShipLabel(scene, player.x, player.y, 'PLATING +1', '#92ffdd');
        mend();
      }
      if (parts.shield === 'recharge' && (shield -= dt) <= 0) {
        shield = 18000;
        if (collectShield(player)) effectsManager.createShieldReturn(player.x, player.y);
      }
    },
  };
}
