import Phaser from 'phaser';
import { despawnEntity, isArcadeSimulationPaused, spawnEntity } from '../utils/entityUtils';
import { ensureBomberBombTexture } from '../utils/SpriteFactory';
import { BOMB_DEPTH } from '../utils/drawOrder';

const BOMBER_BOMB_SPEED = 200;

export class BomberBomb extends Phaser.Physics.Arcade.Sprite {
  constructor(scene: Phaser.Scene, x: number, y: number) {
    ensureBomberBombTexture(scene);

    super(scene, x, y, 'bomber-bomb');
    scene.add.existing(this);
    scene.physics.add.existing(this);

    despawnEntity(this);
    this.setDepth(BOMB_DEPTH);
    // Keep the original casing hitbox inside the wider amber glow.
    (this.body as Phaser.Physics.Arcade.Body).setSize(14, 18);
  }

  drop(x: number, y: number): void {
    spawnEntity(this, x, y);
    this.setVelocityY(BOMBER_BOMB_SPEED);
  }

  kill(): void {
    despawnEntity(this);
  }

  preUpdate(time: number, delta: number): void {
    super.preUpdate(time, delta);
    if (isArcadeSimulationPaused(this.scene)) {
      return;
    }

    if (this.y > this.scene.cameras.main.height + 20) {
      this.kill();
    }
  }
}
