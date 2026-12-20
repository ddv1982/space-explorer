import { approachScale, outsideFlightArea } from '@/utils/flightFrame';
import { audioManager } from '../systems/AudioManager';
import { stereoPan } from '../utils/layout';
import Phaser from 'phaser';
import { ENEMY_BULLET_SPEED, LANCER_BOLT_SPEED } from '../config/constants';
import { despawnEntity, isArcadeSimulationPaused, spawnEntity } from '../utils/entityUtils';
import { GAME_SCENE_EVENTS } from '../systems/GameSceneEvents';
import { ensureEnemyBulletTexture, type EnemyShotLook } from '../utils/SpriteFactory';
import { getRuntimeTrailInterval } from '../systems/RuntimePerformanceBudget';
import { ENEMY_BULLET_DEPTH } from '../utils/drawOrder';

export class EnemyBullet extends Phaser.Physics.Arcade.Sprite {
  private static readonly trailIntervalMs = 150;
  private lastTrailTime = 0;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    ensureEnemyBulletTexture(scene);

    super(scene, x, y, 'enemy-bullet', 'shard');
    scene.add.existing(this);
    scene.physics.add.existing(this);

    despawnEntity(this);
    this.setDepth(ENEMY_BULLET_DEPTH);
    // The centred 8x8 body is shared by all four silhouettes.
    (this.body as Phaser.Physics.Arcade.Body | null)?.setSize(8, 8);
  }

  fire(x: number, y: number, look: EnemyShotLook = 'shard', vx = 0, vy = ENEMY_BULLET_SPEED): void {
    this.folded = false;
    this.pullMs = 0;
    this.setFrame(look);
    this.setRotation(Math.atan2(-vx, vy));
    spawnEntity(this, x, y);
    this.lastTrailTime = 0;
    audioManager.playSfx('enemyShot', stereoPan(this.scene, x));
    // Use one factor for the entire volley so fans and spirals keep their shape.
    const scale = Math.min(1, approachScale(this.scene.cameras.main.height));
    this.setVelocity(vx * scale, vy * scale);
  }

  // Omega's satellite ring bends at launch, then coasts. The lens itself still affects both sides.
  private pullMs = 0;
  private pull = 0;
  pullToward(x: number) {
    this.pullMs = 500;
    this.pull = Phaser.Math.Clamp((x - this.x) * 0.0007, -0.18, 0.18);
  }

  private folded = false;
  setFold(active: boolean) {
    if (active === this.folded) return;
    const v = this.body!.velocity;
    const factor = active ? 0.4 : 2.5;
    this.setVelocity(v.x * factor, v.y * factor);
    this.folded = active;
  }

  fireAimed(x: number, y: number, targetX: number, targetY: number, speed: number = LANCER_BOLT_SPEED): void {
    const angle = Math.atan2(targetY - y, targetX - x);
    this.fire(x, y, 'aimed', Math.cos(angle) * speed, Math.sin(angle) * speed);
  }

  kill(): void {
    despawnEntity(this);
    this.lastTrailTime = 0;
  }

  preUpdate(time: number, delta: number): void {
    super.preUpdate(time, delta);
    if (isArcadeSimulationPaused(this.scene)) {
      return;
    }

    if (this.active && this.pullMs > 0 && !this.folded) {
      const dt = Math.min(delta, this.pullMs);
      this.pullMs -= dt;
      const v = this.body!.velocity;
      this.setVelocityX(Phaser.Math.Clamp(v.x + this.pull * dt, -300, 300));
      this.setRotation(Math.atan2(-v.x, v.y));
    }

    if (this.active && time >= this.lastTrailTime + getRuntimeTrailInterval(EnemyBullet.trailIntervalMs)) {
      this.lastTrailTime = time;
      this.scene.events.emit(
        GAME_SCENE_EVENTS.enemyBulletTrail,
        this.x + Math.sin(this.rotation) * 6,
        this.y - Math.cos(this.rotation) * 6,
        this.rotation
      );
    }

    if (outsideFlightArea(this.scene.cameras.main, this.x, this.y)) {
      this.kill();
    }
  }
}
