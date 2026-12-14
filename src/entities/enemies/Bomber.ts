import { combatWidth } from '@/utils/flightFrame';
import Phaser from 'phaser';
import { EnemyBase } from './EnemyBase';
import { BomberBomb } from '../BomberBomb';
import { BOMBER_BOMB_COOLDOWN, BOMBER_HP, BOMBER_SCORE, BOMBER_SPEED } from '../../config/constants';

export class Bomber extends EnemyBase {
  private lastBombTime: number = 0;
  private bombCooldown: number = BOMBER_BOMB_COOLDOWN;
  private bombGroup: Phaser.Physics.Arcade.Group | null = null;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    super(scene, x, y, 'bomber-texture');
    this.maxHp = BOMBER_HP;
    this.hp = BOMBER_HP;
    this.speed = BOMBER_SPEED;
    this.scoreValue = BOMBER_SCORE;
    this.enemyType = 'bomber';
  }

  setBombGroup(group: Phaser.Physics.Arcade.Group): void {
    this.bombGroup = group;
  }

  spawn(x: number, y: number): void {
    super.spawn(x, y);
    this.lastBombTime = 0;
    this.setVelocityY(this.speed);
  }

  updateBehavior(time: number, _delta: number): void {
    // Slow turn toward the pilot, then a straight bombing run for the final second.
    const remaining = this.bombCooldown - (time - this.lastBombTime);
    const vx = remaining > 1000 ? this.pursuit(78) : 0;
    this.setVelocityX(vx);
    if (!this.steady) {
      this.rotation = -vx * 0.0013;
      this.pose(remaining < 160 ? 2 : remaining < 360 ? 1 : 0);
    }
    if (this.bombGroup && time > this.lastBombTime + this.bombCooldown) {
      this.lastBombTime = time;
      this.dropBomb();
    }
  }

  private dropBomb(): void {
    if (!this.bombGroup) return;
    const bomb =
      (this.bombGroup.getFirstDead(false) as BomberBomb | null) ??
      (this.bombGroup.get(this.x, this.y + 20) as BomberBomb | null);
    if (bomb) {
      bomb.drop(this.x, this.y + 20);
      if (this.order?.role === 'heavy') {
        for (const offset of [-56, 56]) {
          const x = this.x + offset;
          if (x < 16 || x > combatWidth(this.scene.cameras.main) - 16) continue;
          const extra = this.bombGroup.getFirstDead(false) ?? this.bombGroup.get(x, this.y);
          extra?.drop(x, this.y + 14);
        }
      }
    }
  }
}
