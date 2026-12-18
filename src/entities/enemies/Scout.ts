import { combatWidth } from '@/utils/flightFrame';
import Phaser from 'phaser';
import { EnemyBase } from './EnemyBase';
import { SCOUT_SPEED, SCOUT_HP } from '../../config/constants';

export class Scout extends EnemyBase {
  private flank = 0;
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
    // On tall screens leave the two outer files distinct instead of funnelling into one shot.
    const width = combatWidth(this.scene.cameras.main);
    const { height } = this.scene.cameras.main;
    this.flank = Math.sign(x - width / 2) * Math.min(64, Math.max(0, height - width) * 0.16);
    this.setVelocityY(this.approachSpeed);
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
    const vx = this.y > this.scene.cameras.main.height * 0.43 ? this.pursuit(85, this.flank) : 0;
    this.setVelocityX(vx);
    this.bankInto(vx / 85, delta);
    this.rotation = -vx * 0.0016;
  }
}
