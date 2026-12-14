import Phaser from 'phaser';
import { EnemyBase, type DefeatCause } from './EnemyBase';
import { SPLITTER_HP, SPLITTER_SCORE, SPLITTER_SPEED } from '../../config/constants';

type SplitHandler = (x: number, y: number) => void;

export class Splitter extends EnemyBase {
  private splitHandler: SplitHandler | null = null;
  private startX: number = 0;
  private sineTime: number = 0;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    super(scene, x, y, 'splitter-texture');
    this.maxHp = SPLITTER_HP;
    this.hp = SPLITTER_HP;
    this.speed = SPLITTER_SPEED;
    this.scoreValue = SPLITTER_SCORE;
    this.enemyType = 'splitter';
  }

  setSplitHandler(handler: SplitHandler): void {
    this.splitHandler = handler;
  }

  spawn(x: number, y: number): void {
    super.spawn(x, y);
    this.startX = x;
    this.sineTime = 0;
    this.setVelocityY(this.speed);
  }

  override die(cause?: DefeatCause): void {
    if (this.active && this.splitHandler) {
      this.splitHandler(this.x, this.y);
    }
    super.die(cause);
  }

  override reframe(scaleX: number, scaleY: number) {
    super.reframe(scaleX, scaleY);
    this.startX += this.x * (scaleX - 1);
  }

  updateBehavior(_time: number, delta: number): void {
    this.sineTime = this.updateHorizontalSine(delta, this.startX, this.sineTime, 70, 0.003);
    if (this.order) this.startX += (this.pursuit(76) * delta) / 1000;
  }
}
