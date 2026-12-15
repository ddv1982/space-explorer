import { clampFlightX, movementFraction, movementX } from '@/utils/flightFrame';
import Phaser from 'phaser';
import { EnemyBase } from './EnemyBase';
import { LANCER_FIRE_RATE, LANCER_HP, LANCER_SCORE, LANCER_SPEED, LANCER_TELEGRAPH_MS } from '../../config/constants';
import { EnemyBullet } from '../EnemyBullet';

type LancerPhase = 'descend' | 'idle' | 'telegraph';

export class Lancer extends EnemyBase {
  private bulletGroup: Phaser.Physics.Arcade.Group | null = null;
  lock: { x: number; y: number; normX: number | null } | null = null;
  private phase: LancerPhase = 'descend';
  private holdY: number = 130;
  private cycleStart: number = 0;
  private telegraphStart: number = 0;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    super(scene, x, y, 'lancer-texture');
    this.maxHp = LANCER_HP;
    this.hp = LANCER_HP;
    this.speed = LANCER_SPEED;
    this.scoreValue = LANCER_SCORE;
    this.enemyType = 'lancer';
  }

  setEnemyBulletGroup(group: Phaser.Physics.Arcade.Group): void {
    this.bulletGroup = group;
  }

  spawn(x: number, y: number): void {
    super.spawn(x, y);
    this.phase = 'descend';
    this.holdY = Phaser.Math.Between(100, 160);
    this.cycleStart = 0;
    this.lock = null;
    this.telegraphStart = 0;
    // The telegraph blink can leave a pooled instance faded; restore full opacity.
    this.setAlpha(1);
    this.setVelocityY(this.speed);
  }

  override reframe(scaleX: number, scaleY: number) {
    super.reframe(scaleX, scaleY);
    if (this.lock) {
      // An untargeted bolt fires straight down from the enemy's combat lane.
      this.lock.x = this.lock.normX === null ? this.lock.x * scaleX : movementX(this.scene.scale, this.lock.normX);
      this.lock.y *= scaleY;
    }
  }

  updateBehavior(time: number, _delta: number): void {
    if (this.phase === 'descend') {
      if (this.y >= this.holdY) {
        this.phase = 'idle';
        this.cycleStart = time;
        this.setVelocityY(0);
      }
      return;
    }

    if (this.phase === 'idle') {
      if (time > this.cycleStart + (this.veteran ? 1650 : LANCER_FIRE_RATE)) {
        this.phase = 'telegraph';
        this.telegraphStart = time;
        const target = this.flightTarget?.();
        const view = this.scene.scale;
        const x = target && this.aimLead ? clampFlightX(view, target.x + this.aimLead) : (target?.x ?? this.x);
        this.lock = { x, normX: target ? movementFraction(view, x) : null, y: target?.y ?? this.y + 400 };
        // A hit can clear the tint, so keep a static warning when blinking is disabled.
        if (this.steady) this.pose(2);
        this.setTint(0xffd27a);
      }
      return;
    }

    if (!this.steady) {
      this.pose(time - this.telegraphStart > LANCER_TELEGRAPH_MS * 0.55 ? 2 : 1);
      this.setAlpha(time % 160 < 80 ? 0.55 : 1);
    }
    if (time > this.telegraphStart + LANCER_TELEGRAPH_MS) {
      // Ace lancers return to their gilded sheen instead of a bare clearTint.
      this.restoreBaseTint();
      this.setAlpha(1);
      this.pose(0);
      this.fireBolt();
      this.lock = null;
      this.phase = 'idle';
      this.cycleStart = time;
    }
  }

  private fireBolt(): void {
    if (!this.bulletGroup) {
      return;
    }

    const bullet =
      (this.bulletGroup.getFirstDead(false) as EnemyBullet | null) ??
      (this.bulletGroup.get(this.x, this.y + 18) as EnemyBullet | null);
    if (!bullet) {
      return;
    }

    const target = this.lock;
    if (target) bullet.fireAimed(this.x, this.y + 18, target.x, target.y);
  }
}
