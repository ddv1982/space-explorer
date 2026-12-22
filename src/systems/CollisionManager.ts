import Phaser from 'phaser';
import { Player } from '../entities/Player';
import { Bullet } from '../entities/Bullet';
import { EnemyBullet } from '../entities/EnemyBullet';
import type { Boss } from '../entities/enemies/Boss';
import { EnemyBase } from '../entities/enemies/EnemyBase';
import { Asteroid } from '../entities/Asteroid';
import { resolveCollisionTarget } from '../utils/resolveCollisionTarget';
import type { DamageSource, PlayerHitResult } from './PlayerDamage';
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

function clearHazardGroup(group: Phaser.Physics.Arcade.Group): void {
  let children: Phaser.GameObjects.GameObject[];
  try {
    children = group.getChildren();
  } catch {
    return;
  }

  children.forEach((child) => {
    if (!(child instanceof Phaser.GameObjects.GameObject)) return;
    if ('kill' in child && typeof child.kill === 'function') {
      const sprite = child as EnemyBullet | BomberBomb | Mine;
      if (sprite.active) sprite.kill();
    } else if (child instanceof Asteroid && child.active) {
      child.clear();
    }
  });
}

export class CollisionManager {
  private scene!: Phaser.Scene;
  private player!: Player;
  private effectsManager!: EffectsManager;
  private enemyPool!: EnemyPool;
  private asteroidGroup!: Phaser.Physics.Arcade.Group;
  private firstImpact = true;
  solarShelter = false;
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
    this.solarShelter = false;
    this.asteroidGroup = asteroidGroup;
    this.terminalTransitionActive = false;
    this.respawnInProgress = false;
    this.lastPlayerHitFeedbackTime = Number.NEGATIVE_INFINITY;
    this.hazardBeamSystem = hazardBeamSystem ?? null;
    this.getHullDamageMultiplier = getHullDamageMultiplier;

    const overlap = (
      first: Phaser.Types.Physics.Arcade.ArcadeColliderType,
      second: Phaser.Types.Physics.Arcade.ArcadeColliderType,
      callback: (left: unknown, right: unknown) => void
    ): void => {
      scene.physics.add.overlap(first, second, callback);
    };
    const bullets = bulletPool.getGroup();
    const enemyBullets = enemyPool.getEnemyBulletGroup();
    const bombs = enemyPool.getBombGroup();
    const mines = enemyPool.getMineGroup();

    for (const { group, playerCollisionBehavior } of enemyPool.getEnemyGroupRegistry()) {
      overlap(bullets, group, (a, b) => this.bulletVsEnemy(a, b));
      if (playerCollisionBehavior !== 'none') {
        overlap(group, player, (a, b) => this.handleEnemyPlayerCollision(a, b, playerCollisionBehavior));
      }
    }

    overlap(bullets, asteroidGroup, (a, b) =>
      this.hitRock(resolveCollisionTarget(Bullet, a, b), resolveCollisionTarget(Asteroid, a, b), 'player')
    );
    overlap(enemyBullets, player, (a, b) => this.handleEnemyBulletPlayerOverlap(a, b));
    overlap(bombs, player, (a, b) => this.hitByExplosive(resolveCollisionTarget(BomberBomb, a, b), 'bomb'));
    overlap(mines, player, (a, b) => this.hitByExplosive(resolveCollisionTarget(Mine, a, b), 'mine'));
    overlap(bullets, mines, (a, b) => this.handleBulletMineOverlap(a, b));
    overlap(enemyBullets, asteroidGroup, (a, b) =>
      this.hitRock(resolveCollisionTarget(EnemyBullet, a, b), resolveCollisionTarget(Asteroid, a, b), 'enemy')
    );
    overlap(bombs, asteroidGroup, (a, b) =>
      this.hitRock(resolveCollisionTarget(BomberBomb, a, b), resolveCollisionTarget(Asteroid, a, b), 'bomb')
    );
    overlap(mines, asteroidGroup, (a, b) =>
      this.hitRock(resolveCollisionTarget(Mine, a, b), resolveCollisionTarget(Asteroid, a, b), 'enemy')
    );
    overlap(asteroidGroup, player, (a, b) => this.handleAsteroidPlayerOverlap(a, b));

    if (this.hazardBeamSystem) {
      const beams = this.hazardBeamSystem.getGroup();
      overlap(beams, player, (a, b) => this.handleHazardBeamPlayerOverlap(a, b));
      overlap(beams, enemyBullets, (a, b) => this.handleHazardBeamBulletClear(a, b));
    }
  }

  setEffectsManager(effectsManager: EffectsManager): void {
    this.effectsManager = effectsManager;
  }

  private criticalEvery = 0;
  private strikes = 0;
  setBulletDamage(damage: number, assault = false): void {
    this.criticalEvery = assault ? 6 : 0;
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

  onRockShattered?: (x: number, y: number) => void;
  onMineDestroyed?: (x: number, y: number) => void;

  hitByEruption() {
    if (this.canProcessPlayerCollision()) this.processAcceptedPlayerDamage({ amount: 1, source: 'eruption' });
  }

  /** A cable strung between two ships cuts whatever its bright core touches. */
  cutByCable(from: { x: number; y: number }, to: { x: number; y: number }) {
    if (!this.canProcessPlayerCollision()) return;
    const { x, y } = this.player;
    const dx = to.x - from.x,
      dy = to.y - from.y;
    const along = Math.max(0, Math.min(1, ((x - from.x) * dx + (y - from.y) * dy) / Math.max(1, dx * dx + dy * dy)));
    if (Math.hypot(from.x + dx * along - x, from.y + dy * along - y) > 14) return;
    this.processAcceptedPlayerDamage({ amount: 1, source: 'beam' });
  }

  private bulletVsEnemy(a: unknown, b: unknown): void {
    const bullet = resolveCollisionTarget(Bullet, a, b);
    const enemy = resolveCollisionTarget(EnemyBase, a, b);

    if (bullet?.active && enemy?.active && enemy.solidAt(bullet.x, bullet.y) && bullet.registerHit(enemy)) {
      const shielded =
        enemy.enemyType === 'boss'
          ? !(enemy as Boss).vulnerable
          : !!enemy.order?.protected || (!bullet.signature && enemy.guards(bullet.y));
      const critical =
        this.criticalEvery && !shielded && !enemy.standingDown && ++this.strikes % this.criticalEvery === 0;
      const scale = enemy.enemyType === 'boss' ? bullet.bossScale : 1;
      enemy.takeDamage(
        this.bulletDamage * scale * (critical ? 2 : 1) * (bullet.charged ? 2 : 1),
        bullet.x,
        'combat',
        // Without a height, a plate cannot answer.
        enemy.enemyType !== 'boss' && bullet.signature ? undefined : bullet.y
      );
      if (!shielded && !enemy.standingDown && (critical || this.firstImpact)) {
        this.firstImpact = false;
        this.effectsManager.createSparkBurst(bullet.x, bullet.y);
      }
      if (!enemy.active) {
        this.effectsManager.createEnemyExplosion(enemy.x, enemy.y, enemy.enemyType, 1);
      } else if (!enemy.standingDown) {
        this.scene.events.emit(GAME_SCENE_EVENTS.enemyStrike, enemy.x, shielded);
        if (shielded) this.effectsManager.createShieldImpact(bullet.x, bullet.y);
        else this.effectsManager.createHitSplash(bullet.x, bullet.y);
      }
      if (!shielded && !enemy.standingDown && bullet.charged)
        this.effectsManager.createChargedImpact(bullet.x, bullet.y);
      // Still flying after the hit, so it went straight through. A boss swallows it.
      if (!shielded && !enemy.standingDown && bullet.active && enemy.enemyType !== 'boss')
        this.effectsManager.createExitFlash(enemy.x, enemy.y, bullet.rotation);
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
    const shatter = source === 'player' && (rock.blocksEnemyProjectiles() || rock.scaleX >= 1.2);
    rock.takeDamage(source === 'player' ? this.bulletDamage : source === 'bomb' ? 2 : 1);
    if (source === 'bomb') this.effectsManager.createExplosion(x, y, 1.15);
    else this.effectsManager.createSparkBurst(rock.x, rock.y);
    if (!rock.active) {
      this.effectsManager.createAsteroidDebris(rock.x, rock.y);
      if (shatter) this.onRockShattered?.(rock.x, rock.y);
    }
  }

  private handleEnemyBulletPlayerOverlap(a: unknown, b: unknown): void {
    const enemyBullet = resolveCollisionTarget(EnemyBullet, a, b);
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

  private handleBulletMineOverlap(a: unknown, b: unknown): void {
    const bullet = resolveCollisionTarget(Bullet, a, b);
    const mine = resolveCollisionTarget(Mine, a, b);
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

  private handleHazardBeamPlayerOverlap(a: unknown, b: unknown): void {
    const beam = resolveCollisionTarget(HazardBeam, a, b);
    if (!(beam?.active && beam.isDamageActive() && this.canProcessPlayerCollision())) {
      return;
    }

    // Only the sweeping solar wall clears bullets. Lattices and boss beams still penetrate a sail.
    if (this.solarShelter && beam.getClearsBullets()) return;
    this.processAcceptedPlayerDamage({
      amount: beam.getDamage(),
      source: 'beam',
      afterDamage: () => this.effectsManager.createSparkBurst(this.player.x, this.player.y),
    });
  }

  private handleHazardBeamBulletClear(a: unknown, b: unknown): void {
    const beam = resolveCollisionTarget(HazardBeam, a, b);
    const enemyBullet = resolveCollisionTarget(EnemyBullet, a, b);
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
    if (!(enemy?.active && this.canProcessPlayerCollision()) || !enemy.solidAt(this.player.x, this.player.y)) {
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
      enemy.die('contact');
    } else {
      enemy.takeDamage(1, undefined, 'contact');
    }
    if (!enemy.active) this.effectsManager.createEnemyExplosion(enemy.x, enemy.y, enemy.enemyType, 1);
  }

  private handleAsteroidPlayerOverlap(a: unknown, b: unknown): void {
    const asteroid = resolveCollisionTarget(Asteroid, a, b);
    if (!(asteroid?.active && this.canProcessPlayerCollision())) {
      return;
    }

    this.processAcceptedPlayerDamage({
      amount: asteroid.getCollisionDamage(),
      source: 'asteroid',
      afterDamage: () => asteroid.onPlayerCollision(),
    });
  }

  private canProcessPlayerCollision(): boolean {
    const body = this.player.body as Phaser.Physics.Arcade.Body | null;
    return (
      !this.terminalTransitionActive &&
      !this.respawnInProgress &&
      !this.player.phased &&
      this.player.isAlive &&
      !!body &&
      body.enable
    );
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
