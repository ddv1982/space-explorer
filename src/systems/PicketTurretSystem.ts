import type { EnemyBullet } from '../entities/EnemyBullet';
import type { Branches } from '@/config/UpgradesConfig';
import { picketTarget } from './picketTarget';
import Phaser from 'phaser';
import { prefersReducedMotion } from '../utils/device';
import { PicketBolt } from '../entities/PicketBolt';
import { EnemyBase } from '../entities/enemies/EnemyBase';
import { audioManager } from './AudioManager';
import type { EffectsManager } from './EffectsManager';
import type { EnemyPool } from './EnemyPool';
import { GAME_SCENE_EVENTS } from './GameSceneEvents';
import { getCombatBounds } from '../utils/layout';
import { resolveCollisionTarget } from '../utils/resolveCollisionTarget';
import {
  getPicketTierConfig,
  normalizePicketTier,
  PICKET_BOLT_DAMAGE,
  PICKET_BOLT_POOL_SIZE,
  PICKET_BOLT_SPEED,
  PICKET_HARDPOINT_EDGE_INSET_X,
  PICKET_HARDPOINT_Y_RATIO,
  PICKET_ONLINE_ANNOUNCE_DELAY_MS,
  PICKET_TARGET_RETRY_MS,
} from './picketTurretConfig';

interface PicketTurretSystemContext {
  scene: Phaser.Scene;
  enemyPool: EnemyPool;
  effectsManager: EffectsManager;
  tier: number;
  branch?: Branches['turrets'];
}

interface PicketMount {
  sprite: Phaser.GameObjects.Sprite;
  side: -1 | 1;
  nextFireTime: number;
  tracking?: EnemyBase | null;
  lastTurn: number;
  drone?: Phaser.GameObjects.Image;
  interceptAt: number;
}

const TRACK_MS = 160;
// The baked barrel points down. Rotation zero in atan2 points right.
function bearing(sprite: Phaser.GameObjects.Sprite, target: EnemyBase) {
  return Math.atan2(target.y - sprite.y, target.x - sprite.x) - Math.PI / 2;
}

/**
 * AEGIS Picket: two fixed automatic screen-edge hardpoints with target-gated
 * fire. No placement UI, no aiming input, no persistent HUD. Mounts prefer
 * eligible non-boss targets in their own half of the screen, favoring
 * scouts/swarms/adds, and never inherit player damage.
 */
/** How often a missile in flight leaves a puff behind. */
const ROCKET_SMOKE_MS = 55;

export class PicketTurretSystem {
  private scene!: Phaser.Scene;
  private enemyPool!: EnemyPool;
  private effectsManager!: EffectsManager;

  private readonly steady = prefersReducedMotion();
  private tier = 0;
  private branch?: Branches['turrets'];
  private nextSmoke = 0;
  private fireIntervalMs = 0;
  private onlineAnnouncementPending = false;
  private onlineAnnounceAtTime = 0;
  private mounts: PicketMount[] = [];
  private boltGroup: Phaser.Physics.Arcade.Group | null = null;
  private targetGroups: Phaser.Physics.Arcade.Group[] = [];
  private overlapColliders: Phaser.Physics.Arcade.Collider[] = [];

  create(context: PicketTurretSystemContext): void {
    this.scene = context.scene;
    this.enemyPool = context.enemyPool;
    this.effectsManager = context.effectsManager;
    this.tier = normalizePicketTier(context.tier);
    this.branch = context.branch;
    this.mounts = [];
    this.targetGroups = [];
    this.boltGroup = null;
    this.onlineAnnouncementPending = false;
    this.onlineAnnounceAtTime = 0;

    const tierConfig = getPicketTierConfig(this.tier);
    if (!tierConfig) {
      return;
    }

    this.fireIntervalMs = tierConfig.fireIntervalMs;

    const groupRegistry = this.enemyPool.getEnemyGroupRegistry();
    this.targetGroups = groupRegistry
      .filter((registration) => registration.key !== 'boss')
      .map((registration) => registration.group);

    this.boltGroup = this.scene.physics.add.group({
      maxSize: PICKET_BOLT_POOL_SIZE,
      classType: PicketBolt,
      runChildUpdate: true,
    });

    // Bosses are never target candidates; the boss group is registered only so
    // an already-in-flight bolt can connect incidentally for flat damage.
    for (const { group } of groupRegistry) {
      this.registerOverlap(group);
    }

    this.createMounts();
    this.anchorMounts();
    this.playDeployment();
    this.onlineAnnouncementPending = true;
    // HUD chrome uses Phaser's loop clock. Clock.now is the frame timestamp,
    // so the banner still lands about three seconds after deploy on a slow
    // renderer. delayedCall is the wrong tool: TimerEvent elapsed uses
    // clamped delta and falls behind wall time. Fire cadence stays on the
    // gameplay `time` argument so pause cannot gift extra volleys.
    this.onlineAnnounceAtTime = this.scene.time.now + PICKET_ONLINE_ANNOUNCE_DELAY_MS;
  }

  update(time: number): void {
    if (this.onlineAnnouncementPending && this.scene.time.now >= this.onlineAnnounceAtTime) {
      this.onlineAnnouncementPending = false;
      this.scene.events.emit(GAME_SCENE_EVENTS.picketOnline);
    }

    if (this.mounts.length === 0) {
      return;
    }

    if (this.branch === 'missiles' && time >= this.nextSmoke) {
      this.nextSmoke = time + ROCKET_SMOKE_MS;
      for (const child of this.getBoltChildrenSafely()) {
        const rocket = child as PicketBolt;
        if (rocket.active) this.effectsManager.trailDamagedHull(rocket.x, rocket.y);
      }
    }
    for (const mount of this.mounts) {
      if (mount.drone && time >= mount.interceptAt) {
        mount.interceptAt = time + 100;
        for (const member of this.enemyPool.getEnemyBulletGroup().children) {
          const shot = member as EnemyBullet;
          if (!shot.active || Math.hypot(shot.x - mount.drone.x, shot.y - mount.drone.y) > 125) continue;
          shot.kill();
          this.effectsManager.createIntercept(mount.drone, shot);
          mount.interceptAt = time + 3000;
          break;
        }
      }
      const remaining = mount.nextFireTime - time;
      if (remaining > 0) {
        if (!this.steady && remaining <= TRACK_MS) {
          if (mount.tracking === undefined)
            mount.tracking = picketTarget(this.targetGroups, getCombatBounds(this.scene), mount, time);
          if (mount.tracking?.active) {
            const angle = bearing(mount.sprite, mount.tracking) - mount.sprite.rotation;
            const elapsed = Math.min(TRACK_MS - remaining, time - mount.lastTurn);
            const turn = Math.atan2(Math.sin(angle), Math.cos(angle));
            mount.sprite.rotation += (turn * elapsed) / (remaining + elapsed);
          }
          mount.lastTurn = time;
        }
        continue;
      }
      mount.tracking = undefined;

      // Rescan every volley so target preferences apply to each shot.
      const target = picketTarget(this.targetGroups, getCombatBounds(this.scene), mount, time);
      if (!target) {
        // Target-gated: hold fire and retry on a bounded cadence.
        mount.nextFireTime = time + PICKET_TARGET_RETRY_MS;
        continue;
      }

      this.fireAt(mount, target);
      mount.nextFireTime = time + this.fireIntervalMs;
    }
  }

  relayout(): void {
    if (this.mounts.length === 0) {
      return;
    }

    this.anchorMounts();
  }

  suspendForTransition(): void {
    this.killActiveBolts();
  }

  destroy(): void {
    this.destroyOverlaps();
    this.destroyMounts();
    this.destroyBoltGroupSafely();
    this.mounts = [];
    this.targetGroups = [];
    this.boltGroup = null;
    this.tier = 0;
    this.nextSmoke = 0;
    this.fireIntervalMs = 0;
    this.onlineAnnouncementPending = false;
    this.onlineAnnounceAtTime = 0;
  }

  private createMounts(): void {
    const now = 0;
    const sides: (-1 | 1)[] = [-1, 1];
    for (const [index, side] of sides.entries()) {
      const sprite = this.scene.add.sprite(0, 0, 'picket-turret');
      // Sit with the lit combat atlas instead of interleaving additive bullets at depth 4.
      sprite.setDepth(3.05);
      sprite.rotation = (side * Math.PI) / 2;
      this.mounts.push({
        sprite,
        side,
        lastTurn: now,
        interceptAt: 0,
        drone:
          this.branch === 'drones' ? this.scene.add.image(0, 0, 'helper-ship').setScale(0.6).setDepth(3.05) : undefined,
        // Stagger the mounts so the pair never volleys on the same frame.
        nextFireTime: now + Math.floor(this.fireIntervalMs * (0.5 + index * 0.5)),
      });
    }
  }

  private anchorMounts(): void {
    const viewport = getCombatBounds(this.scene);
    const anchorY = viewport.top + viewport.height * PICKET_HARDPOINT_Y_RATIO;

    for (const mount of this.mounts) {
      const anchorX =
        mount.side < 0 ? viewport.left + PICKET_HARDPOINT_EDGE_INSET_X : viewport.right - PICKET_HARDPOINT_EDGE_INSET_X;
      mount.sprite.setPosition(anchorX, anchorY);
      mount.drone?.setPosition(
        anchorX - mount.side * Math.min(viewport.width * 0.2, 240),
        anchorY + viewport.height * 0.2
      );
    }
  }

  private playDeployment(): void {
    if (this.steady) {
      return;
    }

    for (const [index, mount] of this.mounts.entries()) {
      mount.sprite.setAlpha(0);
      mount.sprite.setScale(0.6);
      this.scene.tweens.add({
        targets: mount.sprite,
        alpha: 1,
        scaleX: 1,
        scaleY: 1,
        duration: 260,
        delay: index * 110,
        ease: 'Quad.easeOut',
      });
    }
  }

  private fireAt(mount: PicketMount, target: EnemyBase): void {
    if (!this.boltGroup) {
      return;
    }

    const bolt = (this.boltGroup.getFirstDead(false) ??
      this.boltGroup.get(mount.sprite.x, mount.sprite.y)) as PicketBolt | null;
    if (!bolt) {
      return;
    }

    const missile = this.branch === 'missiles';
    const lead =
      missile && target.body
        ? Math.min(
            0.6,
            Phaser.Math.Distance.Between(mount.sprite.x, mount.sprite.y, target.x, target.y) / PICKET_BOLT_SPEED
          )
        : 0;
    const heading = lead
      ? Math.atan2(
          target.y + target.body!.velocity.y * lead - mount.sprite.y,
          target.x + target.body!.velocity.x * lead - mount.sprite.x
        ) -
        Math.PI / 2
      : bearing(mount.sprite, target);
    mount.sprite.rotation = heading;
    const angle = heading + Math.PI / 2;
    const muzzleX = mount.sprite.x + Math.cos(angle) * 10;
    const muzzleY = mount.sprite.y + Math.sin(angle) * 10;

    bolt.fire(muzzleX, muzzleY, Math.cos(angle) * PICKET_BOLT_SPEED, Math.sin(angle) * PICKET_BOLT_SPEED);
    if (missile) bolt.setTint(0xffc767).setScale(1.35);
    this.effectsManager.createMuzzleFlash(muzzleX, muzzleY);
    audioManager.playSfx('picketShot');
  }

  private registerOverlap(group: Phaser.Physics.Arcade.Group): void {
    if (!this.boltGroup) {
      return;
    }

    const collider = this.scene.physics.add.overlap(this.boltGroup, group, (a, b) => this.handleBoltEnemyOverlap(a, b));
    this.overlapColliders.push(collider);
  }

  private handleBoltEnemyOverlap(a: unknown, b: unknown): void {
    const bolt = resolveCollisionTarget(PicketBolt, a, b);
    const enemy = resolveCollisionTarget(EnemyBase, a, b);

    if (!bolt?.active || !enemy?.active || !enemy.solidAt(bolt.x, bolt.y)) {
      return;
    }

    const { x, y } = bolt;
    bolt.kill();
    if (this.branch === 'missiles') this.effectsManager.createRocketImpact(x, y);
    enemy.takeDamage(this.branch === 'missiles' ? 2 * PICKET_BOLT_DAMAGE : PICKET_BOLT_DAMAGE);

    if (!enemy.active) {
      this.effectsManager.createEnemyExplosion(enemy.x, enemy.y, enemy.enemyType, 0.9);
    } else {
      this.effectsManager.createSparkBurst(enemy.x, enemy.y);
    }
  }

  private killActiveBolts(): void {
    if (!this.boltGroup) {
      return;
    }

    for (const child of this.getBoltChildrenSafely()) {
      const bolt = child as PicketBolt;
      if (bolt.active) {
        bolt.kill();
      }
    }
  }

  private getBoltChildrenSafely(): Phaser.GameObjects.GameObject[] {
    if (!this.boltGroup) {
      return [];
    }

    try {
      return this.boltGroup.getChildren();
    } catch (_error) {
      // Phaser group internals can already be disposed during scene transitions.
      return [];
    }
  }

  private destroyOverlaps(): void {
    for (const collider of this.overlapColliders) {
      try {
        collider.destroy();
      } catch (_error) {
        // Collider internals can already be disposed during Phaser scene shutdown.
      }
    }

    this.overlapColliders = [];
  }

  private destroyMounts(): void {
    for (const mount of this.mounts) {
      try {
        mount.drone?.destroy();
        mount.sprite.destroy();
      } catch (_error) {
        // Mount sprites may already be destroyed by a scene transition.
      }
    }
  }

  private destroyBoltGroupSafely(): void {
    if (!this.boltGroup) {
      return;
    }

    for (const child of this.getBoltChildrenSafely()) {
      try {
        child.destroy();
      } catch (_error) {
        // Bolt game objects may already be destroyed by a scene transition.
      }
    }

    try {
      this.boltGroup.clear(false, false);
    } catch (_error) {
      // Some Phaser group internals can be undefined while a scene is ending.
    }
  }
}
