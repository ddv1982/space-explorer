import Phaser from 'phaser';
import { EnemyBase } from './EnemyBase';
import { SCOUT_SPEED, SCOUT_HP } from '../../config/constants';

export class Scout extends EnemyBase {
  constructor(scene: Phaser.Scene, x: number, y: number) {
    super(scene, x, y, 'scout-texture');
    this.maxHp = SCOUT_HP;
    this.hp = SCOUT_HP;
    this.speed = SCOUT_SPEED;
    this.scoreValue = 100;
    this.enemyType = 'scout';
  }

  spawn(x: number, y: number): void {
    super.spawn(x, y);
    this.setVelocityY(this.speed);
  }

  updateBehavior(_time: number, delta: number): void {
    if (this.order?.role === 'lead') {
      // Recon craft make a single sweep and carry their report back out the top.
      const escaping = _time > 3000;
      this.setVelocity(this.pursuit(130), escaping ? -180 : 88);
      if (escaping && this.y < -32) this.despawn();
      return;
    }
    // Hold the opening formation, then peel toward the ship after passing midfield.
    const vx = this.y > this.scene.cameras.main.height * 0.43 ? this.pursuit(85) : 0;
    this.setVelocityX(vx);
    this.bankInto(vx / 85, delta);
    this.rotation = -vx * 0.0016;
  }
}
