import Phaser from 'phaser';
import { EnemyBase } from './EnemyBase';
import { DIVER_DIVE_SPEED, DIVER_HP, DIVER_SCORE, DIVER_SPEED } from '../../config/constants';

type DiverPhase = 'enter' | 'dive';

export class Diver extends EnemyBase {
  private phase: DiverPhase = 'enter';
  private startX: number = 0;
  private sineTime: number = 0;
  private diveStart = 0;
  private diveY: number = 180;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    super(scene, x, y, 'diver-texture');
    this.maxHp = DIVER_HP;
    this.hp = DIVER_HP;
    this.speed = DIVER_SPEED;
    this.scoreValue = DIVER_SCORE;
    this.enemyType = 'diver';
  }

  spawn(x: number, y: number): void {
    super.spawn(x, y);
    this.phase = 'enter';
    this.startX = x;
    this.sineTime = 0;
    this.diveY = Phaser.Math.Between(140, 220);
    this.setVelocityY(this.approachSpeed);
    this.setVelocityX(0);
  }

  override reframe(scaleX: number, scaleY: number) {
    super.reframe(scaleX, scaleY);
    this.startX += this.x * (scaleX - 1);
  }

  updateBehavior(time: number, delta: number): void {
    if (this.phase === 'enter') {
      this.sineTime = this.updateHorizontalSine(delta, this.startX, this.sineTime, 90, 0.004);
      this.startX += (this.pursuit(85) * delta) / 1000;
      if (this.y >= this.diveY) {
        this.phase = 'dive';
        this.diveStart = time;
        // Choose one intercept heading at the dive, then leave the pilot free to dodge it.
        const lateral = this.pursuit(165);
        this.setVelocityX(lateral);
        this.rotation = -Math.atan2(lateral, DIVER_DIVE_SPEED);
        this.setVelocityY(DIVER_DIVE_SPEED);
      }
    } else if (!this.steady) this.pose(Math.min(2, Math.floor((time - this.diveStart) / 75)));
  }
}
