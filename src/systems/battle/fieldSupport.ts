import { companionX } from '@/utils/flightFrame';
import type { EnemyBullet } from '@/entities/EnemyBullet';
import { near } from './fields';
import { activeKit } from '../exploration/rewards';
import type { PlayerStateData } from '../PlayerState';
import type { BattlefieldContext } from './contracts';
import { grantBattleShield } from './actions';
import { createShipLabel } from '../effects/ephemeralOverlayTweens';

export function fieldSupport(s: BattlefieldContext, state: PlayerStateData) {
  const item = activeKit(state);
  const { player, scene } = s;
  let left = 12000;
  let shields = player.shields;
  const escort =
    item === 'Escort'
      ? scene.add.image(player.x, player.y, 'helper-ship').setScale(0.7).setTint(0x9bffe8).setDepth(5)
      : undefined;
  if (!escort && item !== 'Titanium' && item !== 'Cryonite') return;
  let used = false,
    fire = 0;
  let cover = 0;
  return (dt: number, incoming: readonly EnemyBullet[]) => {
    escort?.setVisible(player.isAlive);
    if (used || !player.isAlive) return;
    if (escort) {
      const x = companionX(scene.scale, player.x, -46);
      const tuck = Math.max(0, 27 - Math.abs(x - player.x));
      escort.setPosition(x, Math.min(scene.scale.height - 14, player.y + 13 + tuck));
      if ((cover -= dt) <= 0) {
        for (const shot of incoming) {
          if (!shot.active || !near(shot, escort, 56)) continue;
          shot.kill();
          s.effectsManager.createGrazeSpark(shot.x, shot.y);
          cover = 3200;
          break;
        }
      }
      if ((fire -= dt) <= 0) {
        s.bulletPool.fire(escort.x, escort.y, 0, -670);
        fire = 890;
      }
      return;
    }
    if (item === 'Titanium' && player.hp > 0 && player.hp < player.maxHp) {
      player.hp = Math.min(player.maxHp, player.hp + 1);
      used = true;
    }
    if (item === 'Cryonite') {
      shields = Math.max(shields, player.shields);
      if (player.shields < shields && (left -= dt) <= 0) used = grantBattleShield(s);
    }
    if (used)
      createShipLabel(
        scene,
        player.x,
        player.y,
        item === 'Titanium' ? 'TITANIUM  +1 HULL' : 'CRYONITE  +1 SHIELD',
        '#99ffdc'
      );
  };
}
