import { combatWidth } from '@/utils/flightFrame';
import Phaser from 'phaser';
import { EnemyBase } from './EnemyBase';
import { EnemyBullet } from '../EnemyBullet';
import {
  ENEMY_BULLET_SPEED,
  GUNSHIP_FIRE_RATE,
  GUNSHIP_HP,
  GUNSHIP_SCORE,
  GUNSHIP_SPEED,
} from '../../config/constants';

export class Gunship extends EnemyBase {
  private aim = 0;
  private readonly mount: Phaser.GameObjects.Image;
  lastFireTime: number = 0;
  fireCooldown: number = GUNSHIP_FIRE_RATE;
  private bulletGroup: Phaser.Physics.Arcade.Group | null = null;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    super(scene, x, y, 'gunship-texture');
    this.maxHp = GUNSHIP_HP;
    this.hp = GUNSHIP_HP;
    this.speed = GUNSHIP_SPEED;
    this.scoreValue = GUNSHIP_SCORE;
    this.enemyType = 'gunship';
    scene.events.on(Phaser.Scenes.Events.PRE_RENDER, this.syncMount, this);
    this.once(Phaser.GameObjects.Events.DESTROY, () =>
      scene.events.off(Phaser.Scenes.Events.PRE_RENDER, this.syncMount, this)
    );
    this.mount = scene.add.image(x, y, 'mechanisms', '0').setDepth(3.12).setScale(0.58).setVisible(false);
  }

  setEnemyBulletGroup(group: Phaser.Physics.Arcade.Group): void {
    this.bulletGroup = group;
  }

  spawn(x: number, y: number): void {
    super.spawn(x, y);
    this.setVelocityX(0);
    this.aim = 0;
    this.lastFireTime = 0;
    this.setVelocityY(this.speed);
  }

  updateBehavior(time: number, _delta: number): void {
    // Flank instead of stacking directly above the pilot. Switch shoulders after each spread.
    const cooldown = this.veteran ? 1850 : this.fireCooldown;
    const side = Math.floor(time / cooldown) % 2 === 0 ? 1 : -1;
    const offset = this.order ? 0 : Math.min(146, (combatWidth(this.scene.cameras.main) || 720) * 0.22) * side;
    const vx = this.pursuit(92, offset);
    this.setVelocityX(vx);
    this.rotation = -vx * 0.0015;

    if (time < this.lastFireTime + cooldown - 420) {
      const target = this.flightTarget?.();
      this.aim = target
        ? Phaser.Math.Clamp(Math.atan2(this.x - target.x - this.aimLead, Math.max(1, target.y - this.y)), -0.34, 0.34)
        : 0;
    }
    if (this.bulletGroup && time > this.lastFireTime + cooldown) {
      this.lastFireTime = time;
      this.fireSpread();
    }
  }

  private syncMount() {
    if (!this.active) return;

    const kick =
      this.lastFireTime > 0 && !this.steady ? Math.max(0, 1 - (this.getGameplayTime() - this.lastFireTime) / 150) : 0;
    this.mount
      .setVisible(this.visible)
      .setPosition(this.x, this.y + 3 - 3 * kick)
      .setRotation(this.aim);
  }

  override despawn() {
    this.mount.setVisible(false);
    super.despawn();
  }

  private fireSpread(): void {
    if (!this.bulletGroup) return;
    const angles = this.veteran ? [-30, -15, 0, 15, 30] : [-20, 0, 20];
    for (const angleDeg of angles) {
      const bullet =
        (this.bulletGroup.getFirstDead(false) as EnemyBullet | null) ??
        (this.bulletGroup.get(this.x, this.y + 20) as EnemyBullet | null);
      if (bullet) {
        const rad = Phaser.Math.DegToRad(angleDeg + 90) + this.aim;
        bullet.fire(
          this.x,
          this.y + 20,
          'split',
          Math.cos(rad) * ENEMY_BULLET_SPEED,
          Math.sin(rad) * ENEMY_BULLET_SPEED
        );
      }
    }
  }
}
