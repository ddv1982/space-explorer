import Phaser from 'phaser';
import { EnemyBase } from './EnemyBase';
import { FIGHTER_HP, FIGHTER_SPEED, FIGHTER_FIRE_RATE } from '../../utils/constants';
import { EnemyBullet } from '../EnemyBullet';

export class Fighter extends EnemyBase {
  lastFireTime: number = 0;
  fireCooldown: number = FIGHTER_FIRE_RATE;
  private bulletGroup: Phaser.Physics.Arcade.Group | null = null;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    super(scene, x, y, 'fighter-texture');
    this.maxHp = FIGHTER_HP;
    this.hp = FIGHTER_HP;
    this.speed = FIGHTER_SPEED;
    this.scoreValue = 250;
    this.enemyType = 'fighter';
  }

  setEnemyBulletGroup(group: Phaser.Physics.Arcade.Group): void {
    this.bulletGroup = group;
  }

  spawn(x: number, y: number): void {
    super.spawn(x, y);
    this.setVelocityX(0);
    this.lastFireTime = 0;
    this.setVelocityY(this.speed);
  }

  updateBehavior(time: number, delta: number): void {
    // Strafe across the pilot's course, line up, then hold the heading through the volley.
    const phase = (time - this.lastFireTime) / this.fireCooldown;
    const cross = Math.sin(time * 0.0032) * 54;
    const vx = phase < 0.82 ? this.pursuit(164, cross) : 0;
    this.setVelocityX(vx);
    this.bankInto(vx / 164, delta);
    this.rotation = -vx * 0.001;

    if (this.bulletGroup && time > this.lastFireTime + this.fireCooldown) {
      this.lastFireTime = time;
      const bullet =
        (this.bulletGroup.getFirstDead(false) as EnemyBullet | null) ??
        (this.bulletGroup.get(this.x, this.y + 16) as EnemyBullet | null);
      if (bullet) {
        bullet.fire(this.x, this.y + 16);
      }
    }
  }
}
