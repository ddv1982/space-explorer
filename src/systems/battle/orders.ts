import type { PlayerStateData } from '../PlayerState';
import type { EnemyBase } from '@/entities/enemies/EnemyBase';
import type { Asteroid } from '@/entities/Asteroid';
import type Phaser from 'phaser';
import { near } from './fields';
import { lane, shelter, type Order } from './tactics';

export interface Member {
  ship: EnemyBase;
  order: Order;
}
export function deployed(m: Member) {
  return m.ship.active && m.ship.order === m.order;
}

interface Situation {
  width: number;
  x: number;
  vx: number;
  habit: number;
  age: number;
  casualties: number;
  hard: boolean;
  pattern?: PlayerStateData['pattern'];
  cover?: { x: number; y: number };
}
export function destination(
  { ship, order }: Member,
  command: EnemyBase | null,
  rocks: Phaser.Physics.Arcade.Group,
  { width, x, vx, habit, age, casualties, hard, pattern, cover }: Situation
) {
  if (command && command !== ship && ship.hp < ship.maxHp * 0.55)
    return shelter(ship.x, ship.y, command.x, width, rocks.children as Set<Asteroid>, cover);
  // Only the outside wing changes course. The pilot can bait this committed turn.
  if (order.role === 'cutoff' || order.role === 'flank' || order.korven) {
    const reach = Math.min(155, width * 0.21);
    switch (pattern) {
      case 'edge':
        return x < width / 2 ? 40 : width - 40;
      case 'weave':
        return Math.max(38, Math.min(width - 38, x - Math.sign(vx) * reach * 0.62));
      case 'range':
        return width / 2 + order.side * reach * 1.35;
      case 'seekers':
        // Split a lock-heavy pilot's targets on a committed turn. Destroying
        // the command ship breaks the pincer, even on the hardest routes.
        if (hard && command && command !== ship)
          return Math.max(38, Math.min(width - 38, command.x + order.side * reach * 1.65));
        break;
      case 'rush':
        if (command) return Math.max(34, Math.min(width - 34, command.x + order.side * reach * 0.45));
    }
  }
  // A veteran heavy covers the space the pilot just vacated. Its
  // partner commits ahead, leaving time to cut back through the gap.
  if (hard && order.role === 'heavy' && command && Math.abs(vx) > 85)
    return Math.max(42, Math.min(width - 42, x - Math.sign(vx) * Math.min(130, width * 0.21)));
  if (order.korven) return Math.max(32, Math.min(width - 32, x + habit * 100 + vx * 0.25));
  // A surviving leader redirects a guard to close the missing wing's lane.
  const regroup = command && casualties > 0 && order.role === 'guard';
  return lane(regroup ? { ...order, role: 'cutoff' } : order, width, x, vx, command?.x ?? x, age - 950, hard, habit);
}

export function protectedByLeader({ ship, order }: Member, command: EnemyBase | null) {
  return (
    !!command &&
    command !== ship &&
    (command.order?.special === 'shepherd' ||
      (command.veteran && command.enemyType === 'gunship' && order.role === 'guard')) &&
    near(ship, command, 235)
  );
}

/** A veteran may regroup for the rest of the pass. A surrender takes priority. */
export function resolveBreakaway({ ship, order }: Member, campaign: boolean, canSpare: boolean) {
  if (campaign && ship.enemyType === 'fighter' && !order.korven) {
    if (canSpare && order.role === 'guard' && ship.y > 62) return 'surrender';
    if (ship.veteran) return 'rally';
  }
  return order.role === 'guard' || order.special === 'parasite' ? 'retreat' : 'scatter';
}

export function repairAtGunship({ ship, order }: Member, command: EnemyBase | null) {
  if (
    order.repaired ||
    command?.enemyType !== 'gunship' ||
    command === ship ||
    ship.hp >= ship.maxHp * 0.55 ||
    !near(ship, command, 72)
  )
    return false;
  order.repaired = true;
  ship.hp = Math.min(ship.maxHp, ship.hp + 1);
  return true;
}
