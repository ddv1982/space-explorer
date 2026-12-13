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
}
export function destination(
  { ship, order }: Member,
  command: EnemyBase | null,
  rocks: Phaser.Physics.Arcade.Group,
  { width, x, vx, habit, age, casualties, hard }: Situation
) {
  if (command && command !== ship && ship.hp < ship.maxHp * 0.55)
    return shelter(ship.x, ship.y, command.x, width, rocks.getChildren() as Asteroid[]);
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
