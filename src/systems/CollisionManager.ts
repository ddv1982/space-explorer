import Phaser from 'phaser';
import { Player } from '../entities/Player';
import { Bullet } from '../entities/Bullet';
import { EnemyBullet } from '../entities/EnemyBullet';
import { EnemyBase } from '../entities/enemies/EnemyBase';
import { Asteroid } from '../entities/Asteroid';
import { resolveCollisionTarget } from '../utils/resolveCollisionTarget';
import type { DamageSource, PlayerHitResult } from './PlayerDamage';
import { clearHazardGroup } from './collision/clearHazardGroup';
import { registerCollisionOverlaps } from './collision/registerCollisionOverlaps';
import { runBestEffort } from '../utils/runBestEffort';
import { BulletPool } from './BulletPool';
import { EnemyPool } from './EnemyPool';
import { EffectsManager } from './EffectsManager';
import { BomberBomb } from '../entities/BomberBomb';
import { Mine } from '../entities/Mine';
import { HazardBeam } from '../entities/HazardBeam';
import type { HazardBeamSystem } from './HazardBeamSystem';
import { GAME_SCENE_EVENTS } from './GameSceneEvents';
import { getGameplayDifficultyProfile } from '../config/gameplayDifficulty';

export class CollisionManager {
  private scene!: Phaser.Scene;
  private player!: Player;
  private effectsManager!: EffectsManager;
  private enemyPool!: EnemyPool;
  private asteroidGroup!: Phaser.Physics.Arcade.Group;
  private bulletDamage: number = 1;
  private hazardBeamSystem: HazardBeamSystem | null = null;
  private terminalTransitionActive: boolean = false;
  private respawnInProgress: boolean = false;
  private lastPlayerHitFeedbackTime: number = Number.NEGATIVE_INFINITY;
  private readonly playerHitFeedbackCooldownMs: number = 75;
  private getHullDamageMultiplier: () => number = () => getGameplayDifficultyProfile().hullDamageMultiplier;

  setup(
    scene: Phaser.Scene,
    player: Player,
    bulletPool: BulletPool,
    enemyPool: EnemyPool,
    asteroidGroup: Phaser.Physics.Arcade.Group,
    hazardBeamSystem?: HazardBeamSystem,
    getHullDamageMultiplier: () => number = () => getGameplayDifficultyProfile().hullDamageMultiplier
  ): void {
    this.scene = scene;
    this.player = player;
    this.enemyPool = enemyPool;
    this.asteroidGroup = asteroidGroup;
    this.terminalTransitionActive = false;
    this.respawnInProgress = false;
    this.lastPlayerHitFeedbackTime = Number.NEGATIVE_INFINITY;
    this.hazardBeamSystem = hazardBeamSystem ?? null;
    this.getHullDamageMultiplier = getHullDamageMultiplier;

    registerCollisionOverlaps({
      scene,
      player,
      bulletPool,
      enemyPool,
      asteroidGroup,
      hazardBeamSystem: this.hazardBeamSystem,
      callbacks: {
        bulletEnemy: (...values) => this.bulletVsEnemy(...values),
        bulletAsteroid: (...values) =>
          this.hitRock(
            resolveCollisionTarget(Bullet, ...values),
            resolveCollisionTarget(Asteroid, ...values),
            'player'
          ),
        enemyBulletPlayer: (...values) => this.handleEnemyBulletPlayerOverlap(...values),
        bombPlayer: (...values) => this.hitByExplosive(resolveCollisionTarget(BomberBomb, ...values), 'bomb'),
        minePlayer: (...values) => this.hitByExplosive(resolveCollisionTarget(Mine, ...values), 'mine'),
        bulletMine: (...values) => this.handleBulletMineOverlap(...values),
        beamPlayer: (...values) => this.handleHazardBeamPlayerOverlap(...values),
        beamBullet: (...values) => this.handleHazardBeamBulletClear(...values),
        enemyBulletAsteroid: (...values) =>
          this.hitRock(
            resolveCollisionTarget(EnemyBullet, ...values),
            resolveCollisionTarget(Asteroid, ...values),
            'enemy'
          ),
        bombAsteroid: (...values) =>
          this.hitRock(
            resolveCollisionTarget(BomberBomb, ...values),
            resolveCollisionTarget(Asteroid, ...values),
            'bomb'
          ),
        mineAsteroid: (...values) =>
          this.hitRock(resolveCollisionTarget(Mine, ...values), resolveCollisionTarget(Asteroid, ...values), 'enemy'),
        enemyPlayer: (behavior, ...values) => this.handleEnemyPlayerCollision(values[0], values[1], behavior),
        asteroidPlayer: (...values) => this.handleAsteroidPlayerOverlap(...values),
      },
    });
  }

  setEffectsManager(effectsManager: EffectsManager): void {
    this.effectsManager = effectsManager;
  }

  setBulletDamage(damage: number): void {
    this.bulletDamage = damage;
  }

  setTerminalTransitionActive(active: boolean): void {
    this.terminalTransitionActive = active;
  }

  setRespawnInProgress(active: boolean): void {
    this.respawnInProgress = active;
  }

  clearPlayerHazards(): void {
    clearHazardGroup(this.enemyPool.getEnemyBulletGroup());
    clearHazardGroup(this.enemyPool.getBombGroup());
    clearHazardGroup(this.enemyPool.getMineGroup());
    clearHazardGroup(this.asteroidGroup);

    if (this.hazardBeamSystem) {
      clearHazardGroup(this.hazardBeamSystem.getGroup());
    }
  }

  onMineDestroyed?: (x: number, y: number) => void;

  hitByEruption() {
    if (this.canProcessPlayerCollision()) this.processAcceptedPlayerDamage({ amount: 1, source: 'eruption' });
  }

  private bulletVsEnemy(...values: unknown[]): void {
    const bullet = resolveCollisionTarget(Bullet, ...values);
    const enemy = resolveCollisionTarget(EnemyBase, ...values);

    if (bullet?.active && enemy?.active && bullet.registerHit(enemy)) {
      if (enemy.enemyType === 'boss') enemy.takeDamage(this.bulletDamage, bullet.x);
      else enemy.takeDamage(this.bulletDamage);
      this.onEnemyHit(enemy);
    }
  }

  private hitRock(
    shot: Bullet | EnemyBullet | Mine | BomberBomb | null,
    rock: Asteroid | null,
    source: 'player' | 'enemy' | 'bomb'
  ) {
    if (!shot?.active || !rock?.active || (source !== 'player' && !rock.blocksEnemyProjectiles())) return;
    const { x, y } = shot;
    shot.kill();
    rock.takeDamage(source === 'player' ? this.bulletDamage : source === 'bomb' ? 2 : 1);
    if (source === 'bomb') this.effectsManager.createExplosion(x, y, 1.15);
    else this.effectsManager.createSparkBurst(rock.x, rock.y);
    if (!rock.active) this.effectsManager.createAsteroidDebris(rock.x, rock.y);
  }

  private handleEnemyBulletPlayerOverlap(...values: unknown[]): void {
    const enemyBullet = resolveCollisionTarget(EnemyBullet, ...values);
    if (!(enemyBullet?.active && this.canProcessPlayerCollision())) {
      return;
    }

    enemyBullet.kill();
    this.processAcceptedPlayerDamage({ amount: 1, source: 'enemy-bullet' });
  }

  private hitByExplosive(projectile: BomberBomb | Mine | null, source: 'bomb' | 'mine') {
    if (!projectile?.active || !this.canProcessPlayerCollision()) return;
    const { x, y } = projectile;
    projectile.kill();
    this.processAcceptedPlayerDamage({
      amount: 2,
      source,
      afterDamage: () => this.effectsManager.createExplosion(x, y, 1.5),
    });
  }

  private handleBulletMineOverlap(...values: unknown[]): void {
    const bullet = resolveCollisionTarget(Bullet, ...values);
    const mine = resolveCollisionTarget(Mine, ...values);
    if (!(bullet?.active && mine?.active)) {
      return;
    }

    bullet.kill();
    mine.takeDamage(this.bulletDamage);
    if (!mine.active) {
      this.onMineDestroyed?.(mine.x, mine.y);
      this.effectsManager.createExplosion(mine.x, mine.y, 0.9);
    }
  }

  private handleHazardBeamPlayerOverlap(...values: unknown[]): void {
    const beam = resolveCollisionTarget(HazardBeam, ...values);
    if (!(beam?.active && beam.isDamageActive() && this.canProcessPlayerCollision())) {
      return;
    }

    this.processAcceptedPlayerDamage({
      amount: beam.getDamage(),
      source: 'beam',
      afterDamage: () => this.effectsManager.createSparkBurst(this.player.x, this.player.y),
    });
  }

  private handleHazardBeamBulletClear(...values: unknown[]): void {
    const beam = resolveCollisionTarget(HazardBeam, ...values);
    const enemyBullet = resolveCollisionTarget(EnemyBullet, ...values);
    if (!(beam?.active && beam.isDamageActive() && beam.getClearsBullets() && enemyBullet?.active)) {
      return;
    }

    enemyBullet.kill();
    this.effectsManager.createSparkBurst(enemyBullet.x, enemyBullet.y);
  }

  private handleEnemyPlayerCollision(
    obj1: unknown,
    obj2: unknown,
    playerCollisionBehavior: 'kamikaze' | 'impact'
  ): void {
    const enemy = resolveCollisionTarget(EnemyBase, obj1, obj2);
    if (!(enemy?.active && this.canProcessPlayerCollision())) {
      return;
    }

    this.processAcceptedPlayerDamage({
      amount: 1,
      source: 'enemy-contact',
      afterDamage: () => this.applyEnemyContactOutcome(enemy, playerCollisionBehavior),
    });
  }

  private applyEnemyContactOutcome(enemy: EnemyBase, playerCollisionBehavior: 'kamikaze' | 'impact'): void {
    if (playerCollisionBehavior === 'kamikaze') {
      enemy.die();
      return;
    }

    enemy.takeDamage(1);
  }

  private handleAsteroidPlayerOverlap(...values: unknown[]): void {
    const asteroid = resolveCollisionTarget(Asteroid, ...values);
    if (!(asteroid?.active && this.canProcessPlayerCollision())) {
      return;
    }

    this.processAcceptedPlayerDamage({
      amount: asteroid.getCollisionDamage(),
      source: 'asteroid',
      afterDamage: () => asteroid.onPlayerCollision(),
    });
  }

  private onEnemyHit(enemy: EnemyBase): void {
    if (!enemy.active) {
      this.effectsManager.createEnemyExplosion(enemy.x, enemy.y, enemy.enemyType, 1.0);
    } else {
      this.effectsManager.createSparkBurst(enemy.x, enemy.y);
      this.effectsManager.createHitSplash(enemy.x, enemy.y);
    }
  }

  private canProcessPlayerCollision(): boolean {
    const body = this.player.body as Phaser.Physics.Arcade.Body | null;
    return !this.terminalTransitionActive && !this.respawnInProgress && this.player.isAlive && !!body && body.enable;
  }

  private processAcceptedPlayerDamage(options: {
    amount: number;
    source: DamageSource;
    afterDamage?: () => void;
  }): void {
    const damageOutcome = this.player.takeDamage({
      amount: options.amount * this.getHullDamageMultiplier(),
      source: options.source,
    });

    options.afterDamage?.();

    if (damageOutcome.outcome === 'fatal') {
      this.onPlayerFatalHit();
      return;
    }

    if (damageOutcome.outcome === 'absorbed' || damageOutcome.outcome === 'damaged') {
      this.onPlayerHit(damageOutcome);
    }
  }

  private onPlayerHit(result: PlayerHitResult): void {
    if (this.terminalTransitionActive || this.respawnInProgress) {
      return;
    }

    const now = this.scene.time.now;
    if (now - this.lastPlayerHitFeedbackTime < this.playerHitFeedbackCooldownMs) {
      return;
    }

    this.lastPlayerHitFeedbackTime = now;

    runBestEffort(() => {
      if (result.outcome === 'absorbed') this.effectsManager.createShieldImpact(this.player.x, this.player.y);
      else this.effectsManager.createSparkBurst(this.player.x, this.player.y);
    });
    runBestEffort(() => this.scene.events.emit(GAME_SCENE_EVENTS.playerHit, result));
  }

  private onPlayerFatalHit(): void {
    if (this.respawnInProgress) {
      return;
    }

    runBestEffort(() => this.scene.events.emit(GAME_SCENE_EVENTS.playerFatalHit));
  }
}
