import Phaser from 'phaser';
import { Bullet, type BulletBehaviour } from '../entities/Bullet';
import type { PlayerShotLook } from '../config/shipSystems';
import { BULLET_POOL_SIZE } from '../config/constants';
import { ensurePlayerBulletTexture } from '../utils/SpriteFactory';

export class BulletPool {
  private group!: Phaser.Physics.Arcade.Group;

  private acquireBullet(x: number, y: number): Bullet | null {
    const existing = this.group.getFirstDead(false) as Bullet | null;
    if (existing) {
      return existing;
    }

    return this.group.get(x, y) as Bullet | null;
  }

  create(scene: Phaser.Scene): void {
    ensurePlayerBulletTexture(scene);
    this.group = scene.physics.add.group({
      maxSize: BULLET_POOL_SIZE,
      classType: Bullet,
      runChildUpdate: true,
    });
    const firstBullet = new Bullet(scene, 0, 0);
    this.group.add(firstBullet);
    firstBullet.kill();
  }

  fire(
    x: number,
    y: number,
    velocityX: number = 0,
    velocityY?: number,
    behaviour?: BulletBehaviour,
    look?: PlayerShotLook
  ): Bullet | null {
    const bullet = this.acquireBullet(x, y);
    if (bullet) {
      bullet.fire(x, y, velocityX, velocityY, behaviour, look);
      return bullet;
    }
    return null;
  }

  getGroup(): Phaser.Physics.Arcade.Group {
    return this.group;
  }
}
