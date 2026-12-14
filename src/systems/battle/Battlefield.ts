import { loadout } from './loadout';
import { Duel } from './duel';
import { drawMedicalBeacon, drawWingEdges } from './markers';
import { near } from './fields';
import { SECTOR_PATHS, type FlightPath } from '@/config/flightPaths';
import type { LevelConfig } from '@/config/LevelsConfig';
import type Phaser from 'phaser';
import type { Sector } from '@/scenes/gameScene/gameplaySession';
import type { Bullet } from '@/entities/Bullet';
import type { EnemyBullet } from '@/entities/EnemyBullet';
import type { Mine } from '@/entities/Mine';
import type { BomberBomb } from '@/entities/BomberBomb';
import type { Boss } from '@/entities/enemies/Boss';
import type { EnemyBase } from '@/entities/enemies/EnemyBase';
import { PilotObservation } from './observation';
import type { Lancer } from '@/entities/enemies/Lancer';
import { createSeededRandom } from '@/utils/seededRandom';
import { audioManager } from '../AudioManager';
import { GAME_SCENE_EVENTS } from '../GameSceneEvents';
import { getPlayerState } from '../PlayerState';
import { createShipLabel } from '../effects/ephemeralOverlayTweens';
import { chooseMission, escortDelay, type Mission } from './tactics';
import { damage, Terrain } from './terrain';
import { Veyra } from './Veyra';
import type { Asteroid } from '@/entities/Asteroid';
import { reinforcements } from './reinforcements';
import { Formation } from './formation';

const SIDES = [-1, 1] as const;

/** One director per sector. Only the gameplay clock advances orders, support and hazards. */
export class Battlefield {
  private ships: EnemyBase[] = [];
  private blasts: { x: number; y: number }[] = [];
  private terrain: Terrain;
  private formation: Formation;
  private ink: Phaser.GameObjects.Graphics;
  private inkDirty = false;
  private readonly equipment: ReturnType<typeof loadout>;
  private wing?: Veyra;
  private readonly level: number;
  private readonly config: LevelConfig;
  private readonly duel: Duel;
  private random: () => number;
  private last?: Mission;
  private next: number;
  private pass = 0;
  private alert = true;
  private relief = 0;
  private readonly observation: PilotObservation;
  private readonly path: FlightPath;
  private notes = 3;
  private duelTime = 0;
  private modules = new WeakMap<Boss, number>();
  private help?: ReturnType<typeof reinforcements>;
  private launchIn = 2800;
  private repairGlow = 0;
  constructor(
    private s: Sector,
    private getBoss: () => Boss | null
  ) {
    const { scene, enemyPool, collisionManager } = s;
    const { level, runSeed } = getPlayerState(scene.registry);
    this.level = level;
    this.next = level === 1 ? 9800 : 5100;
    this.equipment = loadout(s);
    s.shipSystems.onGraze = this.equipment.graze;
    s.shipSystems.onSurgePulse = () => {
      const { support, late } = s.shipSystems.getSystems();
      if (support === 'surgeCore' && late === 'salvager') this.equipment.deployDecoy(true);
    };
    this.random = createSeededRandom('battle-' + runSeed + '-' + level);
    this.path = SECTOR_PATHS[level - 1].paths[s.parallax.sky.pathIndex];
    this.config = s.levelManager.getLevelConfig();
    this.terrain = new Terrain(s, this.config);
    this.formation = new Formation(s);
    this.duel = new Duel(s);
    this.observation = new PilotObservation(s.player.x, this.config.terrain === 'mirror');
    this.ink = scene.add.graphics().setDepth(2.85).setVisible(false);
    // Stop both halves of a friendly pincer before either can start a duel.
    enemyPool.rivalStandsDown = () => {
      if (!s.director.allied) return false;
      if (this.notes === 3) {
        this.notes = 0;
        createShipLabel(scene, scene.scale.width / 2, 150, 'VEYRA • I OWE YOU ONE', '#8afae4');
      }
      return true;
    };
    enemyPool.onDefeat = this.defeat;
    collisionManager.onMineDestroyed = this.blast;
    if (s.campaign) collisionManager.onRockShattered = this.blast;
    scene.events.on(GAME_SCENE_EVENTS.playerHit, this.hit);
    scene.events.on(GAME_SCENE_EVENTS.playerDeath, this.playerLost);
  }
  destroy() {
    this.equipment.destroy();
    this.s.enemyPool.onDefeat = undefined;
    this.s.enemyPool.rivalStandsDown = undefined;
    this.s.collisionManager.onRockShattered = undefined;
    this.s.collisionManager.onMineDestroyed = undefined;
    this.s.shipSystems.onGraze = undefined;
    this.s.shipSystems.onSurgePulse = undefined;
    this.s.scene.events.off(GAME_SCENE_EVENTS.playerHit, this.hit);
    this.s.scene.events.off(GAME_SCENE_EVENTS.playerDeath, this.playerLost);
  }
  private playerLost = () => {
    this.hit();
    this.s.calls?.cancel('worried');
    this.clearInk();
    this.equipment.clear();
    this.wing?.standDown();
  };
  private clearInk() {
    if (!this.inkDirty) return;
    this.ink.clear().setVisible(false);
    this.inkDirty = false;
  }
  private drawInk() {
    if (!this.inkDirty) {
      this.inkDirty = true;
      this.ink.setVisible(true);
    }
    return this.ink;
  }
  private hit = () => {
    this.equipment.hit();
    const { player, calls } = this.s;
    if (this.level >= 7 && player.hp > 0 && player.hp <= player.maxHp * 0.3) calls?.post('worried', 6500, true);
    this.relief = 3800;
    this.formation.clean = false;
  };
  private blast = (x: number, y: number) => {
    if (this.blasts.length < 12) this.blasts.push({ x, y });
  };
  private defeat: NonNullable<EnemyBase['onDefeat']> = (ship, cause) => {
    const { player, scoreManager, shipSystems, effectsManager, scene } = this.s;
    if (ship.enemyType === 'rival') {
      this.s.director.defeatRival();
    }
    if (ship.order?.role === 'lead' && this.formation.mission === 'scout') {
      this.alert = false;
      createShipLabel(scene, ship.x, ship.y, 'REPORT STOPPED', '#94ffdd');
    }
    if (cause === 'contact') this.formation.clean = false;
    this.formation.defeat(ship);
    if (cause === 'contact') return;
    if (ship.enemyType === 'bomber' || ship.enemyType === 'gunship') this.blast(ship.x, ship.y);
    if (player.isAlive && near(player, ship, 105)) {
      scoreManager.addScore(75);
      shipSystems.adjustCharge(0.04);
      effectsManager.createScorePopup(player.x, player.y, 75);
    }
  };
  private detonate() {
    const { enemyPool, effectsManager } = this.s;
    // Process breadth-first, never inside another collision callback or the original death event.
    const count = Math.min(this.blasts.length, 4);
    for (let i = 0; i < count; i++) {
      const at = this.blasts.shift()!;
      effectsManager.createSparkBurst(at.x, at.y);
      const bombChildren = enemyPool.getBombGroup().getChildren() as (Mine | BomberBomb)[];
      const mineChildren = enemyPool.getMineGroup().getChildren() as (Mine | BomberBomb)[];
      for (let g = 0; g < 2; g++) {
        const list = g === 0 ? bombChildren : mineChildren;
        for (const mine of list) {
          if (!mine.active || !near(mine, at, 130)) continue;
          mine.kill();
          this.blast(mine.x, mine.y);
          effectsManager.createExplosion(mine.x, mine.y, 0.7);
        }
      }
      for (const ship of this.ships) {
        if (ship.active && ship.y > 0 && ship.enemyType !== 'rival' && near(ship, at, 106)) damage(this.s, ship, 3);
      }
    }
  }
  private crowded = () => {
    const { enemyPool, hazardBeamSystem } = this.s;
    if (
      this.relief > 0 ||
      enemyPool.getEnemyBulletGroup().countActive(true) >= 18 ||
      hazardBeamSystem.getGroup().countActive(true) > 0
    )
      return true;
    let active = 0;
    for (const ship of this.ships) if (ship.active && ++active >= 7) return true;
    return false;
  };

  private direct(time: number, dt: number) {
    const { player, scoreManager, scene } = this.s;
    this.next -= dt;
    if (this.next > 0 || this.formation.mission || this.relief > 0) return;
    if (this.level === 1 && this.pass === 0 && this.s.calls?.introducing) return;
    const mission = chooseMission({
      level: this.level,
      pass: this.pass,
      alert: this.alert,
      last: this.last,
      wind: this.random(),
      track: this.path.track,
      hurt: !player.shields && player.hp <= player.maxHp * 0.25,
      chain: scoreManager.getChainState(time).chain,
      crowded: this.crowded(),
    });
    if (!mission) {
      // Give existing contacts room to leave. Otherwise fresh ambient spawns can starve the whole route.
      this.relief = 1400;
      return;
    }
    const side =
      Math.abs(this.observation.drift) > 100 ? Math.sign(this.observation.drift) : this.random() < 0.5 ? 1 : -1;
    this.formation.begin(mission, side);
    if (mission === 'intercept' && this.last === 'scout')
      createShipLabel(scene, player.x, player.y, 'SCOUT REPORTED', '#ffc5a4');
    const interval = this.pass === 0 ? 9100 : this.pass === 1 && this.level >= 4 ? escortDelay(this.path.track) : 12800;
    this.next = interval + this.random() * 1700;
    this.pass++;
    this.last = mission;
  }
  private hardpoints(boss: Boss) {
    const { scene, effectsManager } = this.s;
    const k = boss.hullScale;
    const previous = this.modules.get(boss) ?? 0;
    const lost = Number(boss.driveLost) + Number(boss.batteryLost) * 2;
    if (this.level === 3 && !this.modules.has(boss)) {
      this.modules.set(boss, 0);
      createShipLabel(scene, scene.scale.width / 2, boss.y + 126, '← DRIVE     •     BATTERY →', '#fff3c6', 3200);
    }
    if (lost !== previous) {
      const text =
        lost === 3
          ? 'CORE EXPOSED'
          : lost === 1
            ? 'DRIVE DOWN • AIM FOR THE GLOW'
            : this.config.bossAddWaves || boss.hasHangar
              ? 'HANGAR DOWN'
              : 'BATTERY DOWN';
      createShipLabel(scene, boss.x, boss.y + 50 + 40 * k, text, '#ffdfa0');
      this.modules.set(boss, lost);
    }
    if (boss.venting) {
      this.drawInk()
        .lineStyle(3, 0xfff5ac, 1)
        .lineBetween(boss.x - 10 * k, boss.y + 30 * k, boss.x + 10 * k, boss.y + 30 * k);
    }
    for (const side of SIDES) {
      const health = 1 - (side < 0 ? boss.driveDamage : boss.batteryDamage);
      if ((lost ^ previous) & (side < 0 ? 1 : 2)) effectsManager.createExplosion(boss.x + side * 26 * k, boss.y, 1.05);
      if (health > 0)
        this.drawInk()
          .lineStyle(2, side < 0 ? 0x80eaff : 0xffb079, 0.9)
          .lineBetween(
            boss.x + side * 17 * k,
            boss.y + 30 * k,
            boss.x + side * (17 + 20 * health) * k,
            boss.y + 30 * k
          );
    }
  }
  private boss(boss: Boss, dt: number, incoming: EnemyBullet[]) {
    const { effectsManager } = this.s;
    this.hardpoints(boss);
    if (boss.twin?.active) this.hardpoints(boss.twin);
    if (this.config.bossAbility === 'siphon') {
      // A siphon is powered by surviving skiffs. Cut the link by taking either end out.
      let linked = false;
      for (const ship of this.ships) {
        if (
          !ship.active ||
          ship.enemyType !== 'gunship' ||
          ship.y < 0 ||
          ship.y > this.s.scene.scale.height * 0.6 ||
          boss.batteryLost
        )
          continue;
        this.drawInk()
          .lineStyle(2, 0x6fffbe, 0.8)
          .lineBetween(ship.x, ship.y, boss.x + 25 * boss.hullScale, boss.y);
        linked = true;
      }
      boss.siphoning = linked;
    }
    if (this.config.bossAbility === 'rockLaunch' && boss.vulnerable && (this.launchIn -= dt) < 600) {
      for (const side of SIDES) {
        if (side < 0 ? boss.driveLost : boss.batteryLost) continue;
        const x = boss.x + side * 30 * boss.hullScale;
        if (this.launchIn > 0) {
          this.drawInk()
            .fillStyle(0xffb03f, 0.87)
            .fillRect(x - 6, boss.y + 22 * boss.hullScale, 12 * (1 - this.launchIn / 600), 3);
          continue;
        }
        const rock = this.s.asteroidGroup.get(x, boss.y + 24 * boss.hullScale) as Asteroid | null;
        rock?.spawn(x, boss.y + 24 * boss.hullScale, 218, {
          velocityX: Math.max(-158, Math.min(158, (this.observation.x - x) * 0.43)),
          blocksEnemyProjectiles: true,
          tint: 0xffba70,
          hp: 8,
        });
        effectsManager.createSparkBurst(x, boss.y + 24 * boss.hullScale);
      }
      if (this.launchIn <= 0) this.launchIn = 3700;
    }
    const support = this.s.director.meridian ? 'meridian' : this.config.support;
    if (support) {
      this.help ??= reinforcements(this.s, support);
      this.help(boss, dt, incoming);
    }
    if (this.s.director.escortAvailable && this.s.player.isAlive) {
      this.wing ??= new Veyra(this.s);
      this.wing.update(dt, boss, this.ships, incoming);
    }
  }
  depart() {
    this.s.director.report(this.observation.pattern);
    this.clearInk();
    this.wing?.depart();
  }
  update(time: number, dt: number, duel: boolean) {
    const { enemyPool, bulletPool, levelManager } = this.s;
    this.clearInk();
    enemyPool.getAllEnemies(this.ships);
    const incoming = enemyPool.getEnemyBulletGroup().getChildren() as EnemyBullet[];
    const shots = bulletPool.getGroup().getChildren() as Bullet[];
    if (this.blasts.length) this.detonate();
    this.equipment.update(dt);
    const { player, director } = this.s;
    if (player.isAlive && player.hp < player.maxHp && director.claimRepair()) {
      player.hp = Math.min(player.maxHp, player.hp + 1);
      this.repairGlow = 1450;
      createShipLabel(this.s.scene, player.x, player.y, 'HALCYON • +1 HULL', '#a1ffc6', 1600);
    }
    if (this.repairGlow > 0) {
      this.repairGlow -= dt;
      if (player.isAlive) drawMedicalBeacon(this.drawInk(), player.x, player.y + 22);
    }
    this.observation.update(dt, this.s, this.ships, shots);
    for (const ship of this.ships) {
      if (!ship.active) continue;
      if ((ship.enemyType === 'fighter' || ship.enemyType === 'diver') && !ship.standingDown && !ship.order?.retreat)
        drawWingEdges(this.drawInk(), ship);
      if (ship.enemyType === 'lancer') {
        const lock = (ship as Lancer).lock;
        if (lock)
          this.drawInk()
            .lineStyle(1.5, 0xffbf6c, 0.72)
            .lineBetween(ship.x, ship.y + 18, lock.x, lock.y);
      }
    }
    if (!duel && this.duelTime) this.duel.reset();
    if (duel && !this.duelTime) {
      this.notes = 0;
    }
    if (this.notes < 3 && this.duelTime >= this.notes * 190)
      audioManager.playDiscoveryNote([0, 7, 3][this.notes++], 0.65);
    this.duelTime = duel || this.notes < 3 ? this.duelTime + dt : 0;
    if (duel || levelManager.hasBossSpawned()) {
      this.formation.end();
      this.terrain.clear();
      if (duel) this.duel.update(dt, this.ships, this.observation, this.drawInk());
      const boss = this.getBoss();
      if (boss?.active && !boss.entering) this.boss(boss, dt, incoming);

      return false;
    }

    this.relief -= dt;
    this.terrain.update(dt, this.ink, this.ships, shots, incoming);
    this.direct(time, dt);
    this.formation.update(dt, this.observation, this.ink, incoming, this.crowded);
    if (this.ink.commandBuffer.length > 0 && !this.inkDirty) {
      this.inkDirty = true;
      this.ink.setVisible(true);
    }
    return !!this.formation.mission || this.relief > 0;
  }
}
