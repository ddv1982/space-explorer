import { combatWidth } from '@/utils/flightFrame';
import { combatTactics } from '@/config/gameplayDifficulty';
import Phaser from 'phaser';
import { Scout } from '../entities/enemies/Scout';
import { Fighter } from '../entities/enemies/Fighter';
import { Bomber } from '../entities/enemies/Bomber';
import { Swarm } from '../entities/enemies/Swarm';
import { Gunship } from '../entities/enemies/Gunship';
import { Diver } from '../entities/enemies/Diver';
import { Dodger } from '../entities/enemies/Dodger';
import { Sower } from '../entities/enemies/Sower';
import { Lancer } from '../entities/enemies/Lancer';
import { Splitter } from '../entities/enemies/Splitter';
import { Swarmling } from '../entities/enemies/Swarmling';
import { Rival } from '../entities/enemies/Rival';
import { Courier } from '../entities/enemies/Courier';
import { Magpie, type Cargo } from '../entities/enemies/Magpie';
import { Mirror } from '../entities/enemies/Mirror';
import { Sleeper } from '../entities/enemies/Sleeper';
import { Tether, type Cable } from '../entities/enemies/Tether';
import { EnemyBase } from '../entities/enemies/EnemyBase';
import { Boss } from '../entities/enemies/Boss';
import type { BossBeamLauncher } from '../entities/enemies/boss/BossAttackRuntime';
import { EnemyBullet } from '../entities/EnemyBullet';
import { BomberBomb } from '../entities/BomberBomb';
import { Mine } from '../entities/Mine';
import type { BossConfig, EnemyType } from '../config/LevelsConfig';

type EnemyPoolGroupKey = EnemyType | 'boss';
type CollisionBucketKey = 'kamikaze' | 'impact' | 'boss';
type PoolGroupKey = EnemyPoolGroupKey | 'bomb' | 'mine' | 'enemyBullet';
type EnemyPlayerCollisionBehavior = 'kamikaze' | 'impact' | 'none';

type GroupClass = abstract new (...args: never[]) => unknown;

type GroupDescriptor = {
  maxSize: number;
  classType: GroupClass;
};
interface EnemyDescriptor extends GroupDescriptor {
  playerCollisionBehavior: EnemyPlayerCollisionBehavior;
  armed?: true;
}

const ENEMY_DESCRIPTORS = {
  scout: { maxSize: 50, classType: Scout, playerCollisionBehavior: 'kamikaze' },
  fighter: { maxSize: 30, classType: Fighter, playerCollisionBehavior: 'impact', armed: true },
  bomber: { maxSize: 20, classType: Bomber, playerCollisionBehavior: 'impact' },
  swarm: { maxSize: 40, classType: Swarm, playerCollisionBehavior: 'kamikaze' },
  gunship: { maxSize: 15, classType: Gunship, playerCollisionBehavior: 'impact', armed: true },
  diver: { maxSize: 24, classType: Diver, playerCollisionBehavior: 'kamikaze' },
  dodger: { maxSize: 16, classType: Dodger, playerCollisionBehavior: 'impact', armed: true },
  sower: { maxSize: 10, classType: Sower, playerCollisionBehavior: 'impact' },
  lancer: { maxSize: 8, classType: Lancer, playerCollisionBehavior: 'impact', armed: true },
  splitter: { maxSize: 16, classType: Splitter, playerCollisionBehavior: 'impact' },
  swarmling: { maxSize: 32, classType: Swarmling, playerCollisionBehavior: 'kamikaze' },
  rival: { maxSize: 3, classType: Rival, playerCollisionBehavior: 'impact' },
  courier: { maxSize: 6, classType: Courier, playerCollisionBehavior: 'impact' },
  magpie: { maxSize: 4, classType: Magpie, playerCollisionBehavior: 'impact' },
  tether: { maxSize: 6, classType: Tether, playerCollisionBehavior: 'impact' },
  sleeper: { maxSize: 8, classType: Sleeper, playerCollisionBehavior: 'impact', armed: true },
  mirror: { maxSize: 6, classType: Mirror, playerCollisionBehavior: 'impact', armed: true },
} satisfies Record<EnemyType, EnemyDescriptor>;
const ENEMY_TYPES = Object.keys(ENEMY_DESCRIPTORS) as EnemyType[];
const GROUP_DESCRIPTORS: Record<PoolGroupKey, GroupDescriptor> = {
  ...ENEMY_DESCRIPTORS,
  boss: { maxSize: 2, classType: Boss },
  bomb: { maxSize: 30, classType: BomberBomb },
  mine: { maxSize: 24, classType: Mine },
  // Sized for boss walls on an ultrawide screen: a wall is one shot every 44 px across the whole
  // viewport and two can be in flight at once (129 shots measured at 2560 px wide). Bullets are created
  // on demand, so a phone never builds this many.
  enemyBullet: { maxSize: 256, classType: EnemyBullet },
};

interface EnemyGroupRegistration {
  key: CollisionBucketKey;
  group: Phaser.Physics.Arcade.Group;
  playerCollisionBehavior: EnemyPlayerCollisionBehavior;
}

export class EnemyPool {
  private scene!: Phaser.Scene;
  private groups: Partial<Record<PoolGroupKey, Phaser.Physics.Arcade.Group>> = {};
  private collisionBuckets: Partial<Record<'kamikaze' | 'impact', Phaser.Physics.Arcade.Group>> = {};
  private bucketed = new WeakSet<object>();
  rivalStandsDown?: () => boolean;
  onDefeat?: EnemyBase['onDefeat'];
  cargo?: Cargo;
  cable?: Cable;
  stirred?: Sleeper['stirred'];
  decoy: { x: number; y: number } | null = null;
  masked = false;
  seekerDecoy?: { x: number; y: number };
  private targetProvider: (() => { x: number; y: number } | null) | null = null;
  private playerDamage = 1;
  private seekGroups: Phaser.Physics.Arcade.Group[] | null = null;
  private bossBeamLauncher: BossBeamLauncher | null = null;

  private acquireFromGroup<T>(group: Phaser.Physics.Arcade.Group, x: number, y: number): T | null {
    const existing = group.getFirstDead(false) as T | null;
    if (existing) {
      return existing;
    }

    return group.get(x, y) as T | null;
  }

  private sector = 1;
  private patrolIndex = 0;

  create(scene: Phaser.Scene, sector = 1): void {
    this.sector = sector;
    this.patrolIndex = 0;
    this.seekGroups = null;
    this.scene = scene;
    this.groups = {};
    this.collisionBuckets = {};
    this.bucketed = new WeakSet<object>();
    this.initializeCoreGroups();
  }

  private initializeCoreGroups(): void {
    this.ensureGroup('scout');
    this.ensureGroup('fighter');
    this.ensureGroup('enemyBullet');
  }

  private ensureGroup(key: PoolGroupKey): Phaser.Physics.Arcade.Group {
    const existing = this.groups[key];
    if (existing) {
      return existing;
    }

    const descriptor = GROUP_DESCRIPTORS[key];
    const group = this.scene.physics.add.group({
      maxSize: descriptor.maxSize,
      classType: descriptor.classType,
      runChildUpdate: true,
    });

    this.groups[key] = group;
    return group;
  }

  private addToCollisionBucket(key: EnemyType, entity: EnemyBase): void {
    const bucket = this.collisionBuckets[ENEMY_DESCRIPTORS[key].playerCollisionBehavior];
    if (!bucket || this.bucketed.has(entity)) return;
    this.bucketed.add(entity);
    if (typeof bucket.add === 'function') bucket.add(entity);
  }

  private ensureCollisionBucket(behavior: 'kamikaze' | 'impact'): Phaser.Physics.Arcade.Group {
    const existing = this.collisionBuckets[behavior];
    if (existing) return existing;
    const bucket = this.scene.physics.add.group({ runChildUpdate: false });
    this.collisionBuckets[behavior] = bucket;
    for (const key of ENEMY_TYPES) {
      if (ENEMY_DESCRIPTORS[key].playerCollisionBehavior !== behavior) continue;
      for (const child of this.groups[key]?.children ?? []) {
        if (!this.bucketed.has(child)) {
          this.bucketed.add(child);
          if (typeof bucket.add === 'function') bucket.add(child);
        }
      }
    }
    return bucket;
  }

  private spawnFromGroup<T extends EnemyBase>(key: EnemyType, x: number, y: number): T | null {
    const entity = this.acquireFromGroup<T>(this.ensureGroup(key), x, y);
    if (entity) {
      this.addToCollisionBucket(key, entity);
      entity.flightTarget = this.targetProvider;
      entity.spawn(x, y);
      entity.onDefeat = this.onDefeat;
    }
    return entity;
  }

  private spawnArmedEnemy<T extends EnemyBase & { setEnemyBulletGroup(group: Phaser.Physics.Arcade.Group): void }>(
    key: EnemyType,
    x: number,
    y: number
  ): T | null {
    const enemy = this.spawnFromGroup<T>(key, x, y);
    if (enemy) {
      enemy.setEnemyBulletGroup(this.ensureGroup('enemyBullet'));
      const { veteranSpacing } = combatTactics(this.sector);
      if (veteranSpacing && key !== 'dodger') {
        // More veterans deep in the campaign, with ordinary fighters between them.
        const spacing = key === 'fighter' ? veteranSpacing * 2 : veteranSpacing;
        if (this.patrolIndex++ % spacing === 0) enemy.promoteVeteran();
      }
    }
    return enemy;
  }

  private spawnBomber(x: number, y: number): Bomber | null {
    const bomber = this.spawnFromGroup<Bomber>('bomber', x, y);
    if (bomber) {
      bomber.setBombGroup(this.ensureGroup('bomb'));
    }
    return bomber;
  }

  private spawnSower(x: number, y: number): Sower | null {
    const sower = this.spawnFromGroup<Sower>('sower', x, y);
    if (sower) {
      sower.setMineGroup(this.ensureGroup('mine'));
    }
    return sower;
  }

  private spawnRival(x: number, y: number): Rival | null {
    const rivals = this.ensureGroup('rival');
    const rival = this.acquireFromGroup<Rival>(rivals, x, y);
    if (rival) {
      this.addToCollisionBucket('rival', rival);
      rival.setEnemyBulletGroup(this.ensureGroup('enemyBullet'));
      rival.flightTarget = this.targetProvider;
      rival.setPlayerDamage(this.playerDamage);
      rival.spawn(x, y);
      rival.onDefeat = this.onDefeat;
    }
    return rival;
  }

  private spawnMagpie(x: number, y: number): Magpie | null {
    const magpie = this.spawnFromGroup<Magpie>('magpie', x, y);
    if (magpie) magpie.cargo = this.cargo;
    return magpie;
  }

  private spawnSleeper(x: number, y: number): Sleeper | null {
    const sleeper = this.spawnArmedEnemy<Sleeper>('sleeper', x, y);
    if (sleeper) sleeper.stirred = this.stirred;
    return sleeper;
  }

  /** The second ship to arrive takes the other end of the cable. */
  private spawnTether(x: number, y: number): Tether | null {
    let other: Tether | undefined;
    for (const child of this.groups.tether?.children ?? []) if ((child as Tether).waiting) other = child as Tether;
    const tether = this.spawnFromGroup<Tether>('tether', x, y);
    if (!tether) return null;
    tether.cable = this.cable;
    if (other) other.join(tether);
    return tether;
  }

  /** Rivals still in the fight; a duel holds the sector while any remain. */
  getActiveRivals(): Rival[] {
    const active: Rival[] = [];
    for (const rival of this.groups.rival?.children ?? []) if (rival.active) active.push(rival as Rival);
    return active;
  }

  private spawnSplitter(x: number, y: number): Splitter | null {
    const splitter = this.spawnFromGroup<Splitter>('splitter', x, y);
    if (splitter) {
      splitter.setSplitHandler((splitX, splitY) => {
        this.spawnFromGroup<Swarmling>('swarmling', splitX - 14, splitY);
        this.spawnFromGroup<Swarmling>('swarmling', splitX + 14, splitY);
      });
    }
    return splitter;
  }

  setTargetProvider(provider: () => { x: number; y: number } | null): void {
    this.targetProvider = provider;
  }

  setPlayerDamage(damage: number): void {
    this.playerDamage = damage;
  }

  spawnEnemy(type: EnemyType, x: number, y: number): EnemyBase | null {
    switch (type) {
      case 'bomber':
        return this.spawnBomber(x, y);
      case 'sower':
        return this.spawnSower(x, y);
      case 'splitter':
        return this.spawnSplitter(x, y);
      case 'magpie':
        return this.spawnMagpie(x, y);
      case 'sleeper':
        return this.spawnSleeper(x, y);
      case 'tether':
        return this.spawnTether(x, y);
      case 'rival':
        return this.rivalStandsDown?.() ? null : this.spawnRival(x, y);
      default: {
        const descriptor = ENEMY_DESCRIPTORS[type];
        return 'armed' in descriptor
          ? this.spawnArmedEnemy<Fighter | Gunship | Dodger | Lancer | Mirror>(type, x, y)
          : this.spawnFromGroup<EnemyBase>(type, x, y);
      }
    }
  }

  /** Boss beams are hazard beams, owned by the scene's `HazardBeamSystem`. */
  setBossBeamLauncher(launcher: BossBeamLauncher): void {
    this.bossBeamLauncher = launcher;
  }

  spawnBoss(x: number, y: number, config: BossConfig): Boss | null {
    const bossGroup = this.ensureGroup('boss');
    for (const boss of bossGroup.children) if (boss.active) return null;

    const boss = this.acquireFromGroup<Boss>(bossGroup, x, y);
    if (boss) {
      const tactics = combatTactics(this.sector);
      const offset = config.twin ? combatWidth(this.scene.scale) * 0.21 : 0;
      boss.spawn(x - offset, y, config, tactics);
      this.configureBoss(boss);
      if (config.twin) {
        const twin = this.acquireFromGroup<Boss>(bossGroup, x + offset, y);
        if (twin) {
          twin.spawn(x + offset, y, config.twin, tactics);
          this.configureBoss(twin);
          twin.twin = boss;
          boss.twin = twin;
        }
      }
    }
    return boss;
  }

  private configureBoss(boss: Boss): void {
    boss.setEnemyBulletGroup(this.ensureGroup('enemyBullet'));
    boss.setSummonHandler((type, spawnX, spawnY) => {
      this.spawnEnemy(type, spawnX, spawnY);
    });
    if (this.bossBeamLauncher) boss.setBeamLauncher(this.bossBeamLauncher);
  }

  getBomberGroup(): Phaser.Physics.Arcade.Group {
    const bombers = this.ensureGroup('bomber');
    this.ensureGroup('bomb');
    return bombers;
  }

  getBombGroup(): Phaser.Physics.Arcade.Group {
    return this.ensureGroup('bomb');
  }

  getMineGroup(): Phaser.Physics.Arcade.Group {
    return this.ensureGroup('mine');
  }

  getEnemyBulletGroup(): Phaser.Physics.Arcade.Group {
    return this.ensureGroup('enemyBullet');
  }

  /**
   * The nearest live enemy ahead of (above) a point, for seeking shots. Shots do not turn back for
   * ships they have already passed.
   */
  findNearestEnemyAhead(x: number, y: number): EnemyBase | null {
    this.seekGroups ??= this.getEnemyGroupRegistry().map((registration) => registration.group);
    let nearest: EnemyBase | null = null;
    let nearestDistance = Number.POSITIVE_INFINITY;
    for (const group of this.seekGroups) {
      for (const child of group.children) {
        const enemy = child as EnemyBase;
        if (!enemy.active || enemy.standingDown || enemy.y > y || enemy.y < 0) continue;
        const distance = (enemy.x - x) ** 2 + (enemy.y - y) ** 2;
        if (distance < nearestDistance) {
          nearestDistance = distance;
          nearest = enemy;
        }
      }
    }
    return nearest;
  }

  getEnemyGroupRegistry(): EnemyGroupRegistration[] {
    return [
      { key: 'kamikaze', group: this.ensureCollisionBucket('kamikaze'), playerCollisionBehavior: 'kamikaze' },
      { key: 'impact', group: this.ensureCollisionBucket('impact'), playerCollisionBehavior: 'impact' },
      { key: 'boss', group: this.ensureGroup('boss'), playerCollisionBehavior: 'none' },
    ];
  }

  getAllEnemies(enemies: EnemyBase[] = []): EnemyBase[] {
    enemies.length = 0;

    for (const key of ENEMY_TYPES) {
      // Phaser clears the Set on group destruction during scene transitions.
      const children = this.groups[key]?.children;
      if (!children) continue;
      for (const child of children) if (child.active) enemies.push(child as EnemyBase);
    }

    return enemies;
  }

  /** Everything hostile that can cast a shadow, bosses included. */
  getHulls(hulls: EnemyBase[] = []): EnemyBase[] {
    this.getAllEnemies(hulls);
    for (const boss of this.groups.boss?.children ?? []) if (boss.active) hulls.push(boss as Boss);
    return hulls;
  }
}
