import Phaser from 'phaser';
import { EnemyBase } from './EnemyBase';
import { SWARM_HP, SWARM_SCORE, SWARM_SPEED } from '../../config/constants';

export class Swarm extends EnemyBase {
  private wobbleAngle: number = 0;
  private angularSpeed: number = 0;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    super(scene, x, y, 'swarm-texture');
    this.maxHp = SWARM_HP;
    this.hp = SWARM_HP;
    this.speed = SWARM_SPEED;
    this.scoreValue = SWARM_SCORE;
    this.enemyType = 'swarm';
  }

  spawn(x: number, y: number): void {
    super.spawn(x, y);
    this.angularSpeed = Phaser.Math.FloatBetween(-3, 3);
    this.wobbleAngle = 0;
    this.setVelocityY(this.speed);
  }

  updateBehavior(_time: number, delta: number): void {
    this.wobbleAngle += (this.angularSpeed * delta) / 1000;
    this.setVelocityY(this.speed);
    // Fan out around the ship before collapsing into its wake.
    const weave = Math.sin(this.wobbleAngle);
    const vx = weave * 60 + this.pursuit(126, weave * (this.order ? 26 : 95));
    this.setVelocityX(vx);
    this.bankInto(vx / 168, delta);
    this.rotation = -Math.atan2(vx, this.speed);
  }
}
