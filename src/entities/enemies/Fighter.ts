import { combatWidth } from '@/utils/flightFrame';
import Phaser from 'phaser';
import { EnemyBase } from './EnemyBase';
import { FIGHTER_HP, FIGHTER_SPEED, FIGHTER_FIRE_RATE } from '../../config/constants';
import { EnemyBullet } from '../EnemyBullet';

export class Fighter extends EnemyBase {
  inMist = false;
  private returning = false;
  private secondRun = false;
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
    this.returning = this.secondRun = false;
    this.inMist = false;
    this.setAlpha(1);
    this.lastFireTime = 0;
    this.setVelocityY(this.approachSpeed);
  }

  updateBehavior(time: number, delta: number): void {
    const order = this.order;
    const cooldown = this.veteran ? (this.secondRun ? 1300 : 1550) : this.fireCooldown;
    // A coordinated fighter breaks off before reaching the pilot and makes one more run.
    if ((order || this.veteran) && !this.secondRun && this.y > 0) {
      if (
        !this.returning &&
        this.y >
          this.scene.cameras.main.height * (order?.rally ? 0.32 : this.veteran && this.hp < this.maxHp ? 0.4 : 0.55)
      )
        this.returning = true;
      if (this.returning && this.y > 85) {
        const width = combatWidth(this.scene.cameras.main);
        const side = order?.side ?? (this.x < width / 2 ? -1 : 1);
        const rally = this.hp < this.maxHp * 0.55 ? order?.destination : undefined;
        const vx = ((rally ?? width * (0.5 + 0.27 * side)) - this.x) * 1.5;
        this.setVelocity(vx, -210);
        this.bankInto(vx / 200, delta);
        return;
      }
      if (this.returning) {
        this.secondRun = true;
        this.lastFireTime = time;
        this.setVelocityY(this.approachSpeed);
      }
    }
    // Hide on the shoulder, then peel into the light well before firing. Wing tips remain visible.
    const phase = (time - this.lastFireTime) / cooldown;
    const hiding = this.inMist && !order && !this.veteran && !this.isAce() && phase < 0.55;
    const alpha = hiding ? 0.5 : 1;
    if (this.alpha !== alpha) this.setAlpha(alpha);
    // Strafe across the pilot's course, line up, then hold the heading through the volley.
    const cross = Math.sin(time * 0.0032) * (this.order ? 18 : 54);
    const dodge =
      this.veteran &&
      this.evadeX &&
      phase < 0.62 &&
      this.y > 0 &&
      (this.evadeX < 0 ? this.x > 40 : this.x < combatWidth(this.scene.cameras.main) - 40);
    const vx = dodge ? this.evadeX * 190 : !hiding && phase < 0.82 ? this.pursuit(164, cross + this.aimLead) : 0;
    this.setVelocityX(vx);
    this.bankInto(vx / 164, delta);
    this.rotation = -vx * 0.001;

    if (this.bulletGroup && time > this.lastFireTime + cooldown) {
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
