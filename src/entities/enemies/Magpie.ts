import { combatWidth } from '@/utils/flightFrame';
import { PICKUP_DEPTH } from '@/utils/drawOrder';
import Phaser from 'phaser';
import type { PowerUp, PowerUpType } from '../PowerUp';
import { EnemyBase, type DefeatCause } from './EnemyBase';
import { MAGPIE_HP, MAGPIE_SCORE, MAGPIE_SPEED } from '../../config/constants';

/** What the thief can see, and where its loot lands when it is caught. */
export interface Cargo {
  loose(): Iterable<PowerUp>;
  drop(x: number, y: number, type: PowerUpType): void;
  stolen(x: number, y: number): void;
}

const REACH = 26;
/** It pauses to close its claws, which is the pilot's cue. */
const GRAB_MS = 450;
/** With nothing to steal, it runs with something it already had. */
const PROWL_MS = 1100;
const SPARE: readonly PowerUpType[] = ['shield', 'rapidfire', 'health'];

/**
 * A thief. It takes one loose pickup, then runs for the nearest side of the sky. It never fires.
 * Shoot it before it leaves and the same pickup drops. Scripted relief is never taken.
 */
export class Magpie extends EnemyBase {
  cargo?: Cargo;
  private carried: PowerUpType | null = null;
  private phase: 'hunt' | 'grab' | 'run' = 'hunt';
  private since = 0;
  private side = 1;
  private visits = 0;
  private loot?: Phaser.GameObjects.Image;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    super(scene, x, y, 'magpie-texture');
    this.maxHp = MAGPIE_HP;
    this.hp = MAGPIE_HP;
    this.speed = MAGPIE_SPEED;
    this.scoreValue = MAGPIE_SCORE;
    this.enemyType = 'magpie';
  }

  spawn(x: number, y: number): void {
    super.spawn(x, y);
    this.carried = null;
    this.phase = 'hunt';
    this.since = 0;
    this.setVelocity(0, this.approachSpeed);
  }

  private nearest(): PowerUp | null {
    const height = this.scene.cameras.main.height;
    let best: PowerUp | null = null;
    let near = Infinity;
    for (const pickup of this.cargo?.loose() ?? []) {
      // Leave what the pilot is about to collect, and anything the sector promised them.
      if (!pickup.active || pickup.scripted || pickup.y < 0 || pickup.y > height * 0.7) continue;
      const distance = Math.hypot(pickup.x - this.x, pickup.y - this.y);
      if (distance < near) {
        near = distance;
        best = pickup;
      }
    }
    return best;
  }

  private take(type: PowerUpType, time: number) {
    this.carried = type;
    this.phase = 'grab';
    this.since = time;
    this.side = this.x < combatWidth(this.scene.cameras.main) / 2 ? -1 : 1;
    this.setVelocity(0, 0);
    this.loot ??= this.scene.add.image(0, 0, `powerup-${type}`).setDepth(PICKUP_DEPTH);
    this.loot.setTexture(`powerup-${type}`).setVisible(true);
    this.cargo?.stolen(this.x, this.y);
  }

  updateBehavior(time: number, delta: number): void {
    const width = combatWidth(this.scene.cameras.main);
    if (this.phase === 'hunt') {
      const prize = this.y > 0 ? this.nearest() : null;
      if (prize) {
        const dx = prize.x - this.x,
          dy = prize.y - this.y,
          distance = Math.hypot(dx, dy);
        if (distance < REACH) {
          const type = prize.powerUpType;
          prize.kill();
          this.take(type, time);
        } else {
          this.setVelocity((dx / distance) * this.speed * 2.2, (dy / distance) * this.speed * 2.2);
          this.bankInto(dx / distance, delta);
        }
      } else if (this.y > 70) {
        this.setVelocity(0, this.speed * 0.25);
        if (!this.since) this.since = time;
        if (time - this.since > PROWL_MS) this.take(SPARE[this.visits++ % SPARE.length], time);
      }
    } else if (this.phase === 'grab') {
      if (time - this.since > GRAB_MS) {
        this.phase = 'run';
        this.since = time;
      }
    } else {
      // Slow enough to chase at first. The run takes about as long on a phone as on a wide screen.
      const pace = Math.max(100, width * 0.19) * Math.min(1, 0.4 + (time - this.since) / 2200);
      this.setVelocity(this.side * pace, -26 + 40 * Math.sin((time - this.since) / 260));
      this.bankInto(this.side, delta);
      if (this.x < -40 || this.x > width + 40) return this.despawn();
    }
    this.loot?.setPosition(this.x, this.y + 17);
  }

  die(cause: DefeatCause = 'combat'): void {
    const { carried, x, y } = this;
    super.die(cause);
    if (carried) this.cargo?.drop(x, y, carried);
  }

  despawn(): void {
    this.carried = null;
    this.loot?.setVisible(false);
    super.despawn();
  }

  destroy(fromScene?: boolean): void {
    this.loot?.destroy();
    super.destroy(fromScene);
  }
}
