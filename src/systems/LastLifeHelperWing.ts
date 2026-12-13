import type Phaser from 'phaser';
import type { LastLifeHelperWingConfig } from '../config/LevelsConfig';
import type { Player } from '../entities/Player';
import type { BulletPool } from './BulletPool';
import type { EnemyPool } from './EnemyPool';
import type { EffectsManager } from './EffectsManager';
import { HelperShip } from '../entities/HelperShip';
import { EnemyBullet } from '../entities/EnemyBullet';
import { BomberBomb } from '../entities/BomberBomb';
import { EnemyBase } from '../entities/enemies/EnemyBase';
import { GAME_SCENE_EVENTS } from './GameSceneEvents';
import type { PersistentHelperWingSlotState, PersistentHelperWingState } from './PlayerState';
import { resolveCollisionTarget } from '../utils/resolveCollisionTarget';
import { normalizePersistedState, resolveRuntimeConfig } from './lastLifeHelperWingState';

interface LastLifeHelperWingContext {
  scene: Phaser.Scene;
  player: Pick<Player, 'x' | 'y' | 'rotation' | 'isAlive' | 'maxHp'>;
  bulletPool: Pick<BulletPool, 'fire'>;
  enemyPool: Pick<EnemyPool, 'getEnemyBulletGroup' | 'getBombGroup' | 'getEnemyGroupRegistry'>;
  effectsManager: Pick<EffectsManager, 'createExplosion' | 'createSparkBurst' | 'createMuzzleFlash'>;
  config: LastLifeHelperWingConfig | null | undefined;
  persistentState: PersistentHelperWingState | null | undefined;
}

export class LastLifeHelperWing {
  private readonly runtimeConfig: Required<LastLifeHelperWingConfig>;
  private grantedSlots: number;
  private helperGroup: Phaser.Physics.Arcade.Group | null = null;
  private readonly overlapColliders: Phaser.Physics.Arcade.Collider[] = [];
  private readonly helpers: HelperShip[] = [];
  private activated = false;
  private gameplayNow = 0;

  constructor(private readonly context: LastLifeHelperWingContext) {
    const { scene, config, persistentState } = context;
    this.runtimeConfig = resolveRuntimeConfig(config);
    const { grantedSlots, slots } = normalizePersistedState(persistentState);
    this.grantedSlots = grantedSlots;
    if (!grantedSlots && (config?.shipCount ?? 0) <= 0) return;

    const maxSize = Math.max(this.runtimeConfig.shipCount, grantedSlots);
    this.helperGroup = scene.physics.add.group({ maxSize, classType: HelperShip, runChildUpdate: false });
    // Each saved slot owns a different body. Group.get would recycle the previous disabled ship.
    for (let i = 0; i < maxSize; i++) {
      const helper = this.helperGroup.create(-200, -200) as HelperShip;
      helper.disableBody(true, true);
      this.helpers.push(helper);
    }
    this.registerOverlaps(this.helperGroup);
    this.restorePersistedWing(slots);
  }

  updateLastLifeState(remainingLives: number, now = this.gameplayNow): void {
    if (remainingLives !== 1) return;
    const helper = this.helpers[this.grantedSlots];
    if (!helper) return;
    this.configureHelperForSlot(helper, this.grantedSlots);
    helper.deployNearPlayer(this.context.player, now);
    this.grantedSlots++;
    this.activated = true;
    this.context.scene.events.emit(
      GAME_SCENE_EVENTS.helperWingActivated,
      this.helpers.filter((h) => h.hasLives).length
    );
  }

  update(time: number, delta: number): void {
    this.gameplayNow = time;
    if (!this.activated) return;
    const { scene, player, bulletPool, effectsManager } = this.context;
    if (!this.helpers.some((helper) => helper.hasLives)) {
      this.activated = false;
      scene.events.emit(GAME_SCENE_EVENTS.helperWingDepleted);
      return;
    }
    for (const helper of this.helpers) helper.updateWithPlayer(player, time, delta, bulletPool, effectsManager);
  }

  capturePersistentState(): PersistentHelperWingState {
    const slots = this.helpers
      .slice(0, this.grantedSlots)
      .map((helper) => helper.getPersistentState() ?? { remainingLives: 0, hp: 0 });
    return { slots, grantedSlots: slots.length };
  }

  destroy(): void {
    this.suspendForTransition();
    this.destroyOverlaps();
    this.destroyHelpers();
    this.clearHelperGroupSafely();
    this.helpers.length = 0;
    this.helperGroup = null;
    this.grantedSlots = 0;
  }

  suspendForTransition(): void {
    this.activated = false;

    for (const helper of this.helpers) {
      if (!helper.active) {
        continue;
      }

      this.suspendHelperSafely(helper);
    }
  }

  private suspendHelperSafely(helper: HelperShip): void {
    try {
      helper.disableBody(true, true);
      helper.clearTint();
    } catch (_error) {
      // Phaser may already be tearing down bodies during scene transitions.
    }
  }

  private restorePersistedWing(slots: PersistentHelperWingSlotState[]): void {
    for (const [index, slot] of slots.entries()) {
      const helper = this.helpers[index];
      this.configureHelperForSlot(helper, index);
      helper.applyPersistentState(this.context.player, this.gameplayNow, slot);
      if (helper.hasLives) this.activated = true;
    }
  }

  private configureHelperForSlot(helper: HelperShip, slotIndex: number): void {
    const helperHp = Math.max(1, Math.round(this.context.player.maxHp * this.runtimeConfig.hpScaleFromPlayer));

    helper.configure({
      maxHp: helperHp,
      lives: this.runtimeConfig.helperLives,
      fireRateMs: this.runtimeConfig.fireRateMs,
      respawnDelayMs: this.runtimeConfig.respawnDelayMs,
      followOffsetX: this.resolveFollowOffsetX(slotIndex),
      followOffsetY: this.runtimeConfig.followOffsetY,
    });
  }

  private resolveFollowOffsetX(slotIndex: number): number {
    if (this.helpers.length <= 1) {
      return 0;
    }

    const center = (this.helpers.length - 1) / 2;
    return (slotIndex - center) * this.runtimeConfig.spacing;
  }

  private registerOverlaps(helpers: Phaser.Physics.Arcade.Group): void {
    const { scene, enemyPool } = this.context;
    const register = (group: Phaser.Physics.Arcade.Group, callback: (a: unknown, b: unknown) => void) => {
      this.overlapColliders.push(scene.physics.add.overlap(group, helpers, callback));
    };
    register(enemyPool.getEnemyBulletGroup(), (a, b) => this.handleEnemyBulletOverlap(a, b));
    register(enemyPool.getBombGroup(), (a, b) => this.handleBombOverlap(a, b));
    for (const { key, group } of enemyPool.getEnemyGroupRegistry()) {
      if (key !== 'boss') register(group, (a, b) => this.handleEnemyContactOverlap(a, b));
    }
  }

  private destroyOverlaps(): void {
    if (this.overlapColliders.length === 0) {
      return;
    }

    for (const collider of this.overlapColliders) {
      this.destroyColliderSafely(collider);
    }

    this.overlapColliders.length = 0;
  }

  private destroyColliderSafely(collider: Phaser.Physics.Arcade.Collider): void {
    try {
      collider.destroy();
    } catch (_error) {
      // Collider internals can already be disposed during Phaser scene shutdown.
    }
  }

  private destroyHelpers(): void {
    for (const helper of this.helpers) {
      try {
        helper.destroy();
      } catch (_error) {
        // Helper game objects may already be destroyed by a scene transition.
      }
    }
  }

  private clearHelperGroupSafely(): void {
    if (!this.helperGroup) {
      return;
    }

    try {
      this.helperGroup.clear(false, false);
    } catch (_error) {
      // Some Phaser group internals can be undefined while a scene is ending.
    }
  }

  private handleEnemyBulletOverlap(a: unknown, b: unknown): void {
    const bullet = resolveCollisionTarget(EnemyBullet, a, b);
    const helper = resolveCollisionTarget(HelperShip, a, b);

    if (!bullet?.active || !helper) {
      return;
    }

    bullet.kill();
    helper.takeDamage(1, this.gameplayNow, this.context.effectsManager);
  }

  private handleBombOverlap(a: unknown, b: unknown): void {
    const bomb = resolveCollisionTarget(BomberBomb, a, b);
    const helper = resolveCollisionTarget(HelperShip, a, b);

    if (!bomb?.active || !helper) {
      return;
    }

    const x = bomb.x;
    const y = bomb.y;
    bomb.kill();
    this.context.effectsManager.createExplosion(x, y, 1.1);
    helper.takeDamage(2, this.gameplayNow, this.context.effectsManager);
  }

  private handleEnemyContactOverlap(a: unknown, b: unknown): void {
    const enemy = resolveCollisionTarget(EnemyBase, a, b);
    const helper = resolveCollisionTarget(HelperShip, a, b);

    if (!enemy?.active || !helper) {
      return;
    }

    helper.takeContactDamage(1, this.gameplayNow, this.context.effectsManager);
  }
}
