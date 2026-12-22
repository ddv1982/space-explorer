import { refitEffects } from './refitEffects';
import type { PlayerHitResult } from '../PlayerDamage';
import { combatTactics } from '@/config/gameplayDifficulty';
import { fieldSupport } from './fieldSupport';
import { combatWidth } from '@/utils/flightFrame';
import { CommandWing, Interception } from './command';
import { Signature } from './signature';
import { loadout } from './loadout';
import { Duel } from './duel';
import { drawMedicalBeacon, drawRail, drawWingEdges } from './markers';
import { near } from './fields';
import { SECTOR_PATHS, type FlightPath } from '@/config/flightPaths';
import type { LevelConfig } from '@/config/LevelsConfig';
import type Phaser from 'phaser';
import type { BattlefieldContext } from './contracts';
import { damageEnemy } from './actions';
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
import { CLOSE_RANGE_KILL_RADIUS, isCreditedDefeat, resolveEnemyDefeatRewards } from '../combatRewards';
import { GAME_SCENE_EVENTS } from '../GameSceneEvents';
import { getPlayerState } from '../PlayerState';
import { createShipLabel } from '../effects/ephemeralOverlayTweens';
import { BossSupportController } from './bossSupport';
import { chooseMission, escortDelay, type Mission } from './tactics';
import { Terrain } from './terrain';
import { Formation } from './formation';

/** How far a secondary blast reaches another ship. */
const BLAST_RADIUS = 106;

/** One director per sector. Only the gameplay clock advances orders, support and hazards. */
export class Battlefield {
  private ships: EnemyBase[] = [];
  private readonly incoming: EnemyBullet[] = [];
  private readonly shots: Bullet[] = [];
  private blasts: { x: number; y: number }[] = [];
  private terrain: Terrain;
  private formation: Formation;
  private readonly bossSupport: BossSupportController;
  private ink: Phaser.GameObjects.Graphics;
  private inkDirty = false;
  private readonly command: CommandWing;
  private readonly intercept: Interception;
  private readonly signature: Signature;
  private readonly equipment: ReturnType<typeof loadout>;
  private readonly level: number;
  private readonly config: LevelConfig;
  private readonly duel: Duel;
  private random: () => number;
  private last?: Mission;
  private next: number;
  private pass = 0;
  private forecastSide = 0;
  private alert = true;
  private relief = 0;
  private nextBlastNote = 0;
  private readonly observation: PilotObservation;
  private readonly path: FlightPath;
  private notes = 3;
  private duelTime = 0;
  private phase = 1;
  private readonly support: ReturnType<typeof fieldSupport>;
  private readonly refits?: ReturnType<typeof refitEffects>;
  private readonly explosive: boolean;
  private repairGlow = 0;
  constructor(
    private s: BattlefieldContext,
    private getBoss: () => Boss | null
  ) {
    const { scene, enemyPool, collisionManager } = s;
    const state = getPlayerState(scene.registry);
    const { level, runSeed } = state;
    this.support = fieldSupport(s, state);
    this.explosive = state.branches?.damage === 'blast';
    this.level = level;
    this.next = level === 1 ? 9800 : 5100;
    this.equipment = loadout(s, state.branches);
    if (state.branches) this.refits = refitEffects(s, state.branches, this.equipment.mend);
    this.command = new CommandWing(s, (x, y) => {
      if (!s.campaign) return;
      s.director.mark('flagships');

      this.blast(x - 55, y);
      this.blast(x + 55, y);
      s.effectsManager.pulseLight(x, y, 0xffba70, 320, 1.3, 600);
    });
    this.intercept = new Interception(s);
    this.signature = new Signature(s);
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
    this.bossSupport = new BossSupportController(s, this.level, this.config);
    this.duel = new Duel(s);
    this.observation = new PilotObservation(s.player.x, this.config.terrain === 'mirror');
    this.ink = scene.add.graphics().setDepth(2.85).setVisible(false);
    // Stop both halves of a friendly pincer before either can start a duel.
    enemyPool.rivalStandsDown = () => {
      if (!s.director.allied) return false;
      if (this.notes === 3) {
        this.notes = 0;
        createShipLabel(scene, combatWidth(scene.scale) / 2, 150, 'VEYRA • I OWE YOU ONE', '#8afae4');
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
    this.command.clear();
    this.intercept.cancel();
    this.signature.stop();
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
    this.command.clear();
    this.intercept.cancel();
    this.signature.stop();
    this.equipment.clear();
    this.bossSupport.standDown();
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
  private hit = (result?: PlayerHitResult) => {
    this.refits?.hit(result);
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
    if (!isCreditedDefeat(cause)) this.formation.clean = false;
    this.formation.defeat(ship);
    const rewards = resolveEnemyDefeatRewards({
      baseScore: ship.scoreValue,
      cause,
      enemyType: ship.enemyType,
      closeRangeKill: player.isAlive && near(player, ship, CLOSE_RANGE_KILL_RADIUS),
    });
    if (rewards.triggersSecondaryBlast || (this.explosive && rewards.credited)) this.blast(ship.x, ship.y);
    if (rewards.closeRangeBonus > 0) {
      scoreManager.addScore(rewards.closeRangeBonus);
      shipSystems.adjustCharge(rewards.closeRangeCharge);
      // Keep the stationary bonus clear of the hull and the pickup label above it.
      const offset = player.x < combatWidth(scene.scale) / 2 ? 48 : -48;
      effectsManager.createScorePopup(player.x + offset, player.y, rewards.closeRangeBonus);
    }
  };
  private detonate(time: number) {
    const { enemyPool, effectsManager } = this.s;
    // Process breadth-first, never inside another collision callback or the original death event.
    const count = Math.min(this.blasts.length, 4);
    for (let i = 0; i < count; i++) {
      const at = this.blasts.shift()!;
      if (this.explosive) effectsManager.createChainBlast(at.x, at.y, BLAST_RADIUS);
      else effectsManager.createSparkBurst(at.x, at.y);
      if (this.s.campaign) {
        for (const b of this.incoming) if (b.active && near(b, at, 74)) b.kill();
        if (time >= this.nextBlastNote) {
          this.nextBlastNote = time + 120;
          audioManager.playDiscoveryNote(
            -17,
            0.32,
            0,
            'triangle',
            Math.max(-1, Math.min(1, (2 * at.x) / combatWidth(this.s.scene.scale) - 1))
          );
        }
      }
      // Despawning a pooled hazard leaves group membership unchanged.
      for (let g = 0; g < 2; g++) {
        const group = g === 0 ? enemyPool.getBombGroup() : enemyPool.getMineGroup();
        for (const mine of group.children as Set<Mine | BomberBomb>) {
          if (!mine.active || !near(mine, at, 130)) continue;
          mine.kill();
          this.blast(mine.x, mine.y);
          effectsManager.createExplosion(mine.x, mine.y, 0.7);
        }
      }
      for (const ship of this.ships) {
        if (ship.active && ship.y > 0 && ship.enemyType !== 'rival' && near(ship, at, BLAST_RADIUS))
          damageEnemy(this.s, ship, 3);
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
    // Reserve a bearing for the scheduled escort. Congestion may delay it, never add a wave.
    const { director, campaign, calls } = this.s;
    if (
      campaign &&
      this.pass === 2 &&
      this.formation.mission !== 'escort' &&
      this.next <= 6000 &&
      (this.level === 1 || director.splitConvoy || director.namedCrew === 'orison')
    ) {
      if (!this.forecastSide) {
        this.forecastSide = player.x < combatWidth(scene.scale) / 2 ? 1 : -1;
        const early = this.level === 1;
        const memory = this.s.voyage?.memory;
        calls?.post(early ? (memory ? 'againLight' : 'ahead') : 'forecast', 6000, true);
        createShipLabel(
          scene,
          combatWidth(scene.scale) / 2,
          scene.scale.height * 0.49,
          early
            ? 'FOLLOW THE FORKED TRAIL'
            : director.splitConvoy
              ? 'FORECAST • COVER LARK'
              : 'FORECAST • COVER ORISON',
          '#ffdf9a',
          2500
        );
      }
      this.formation.drawForecast(this.ink, this.forecastSide);
    }
    if (this.next > 0 || this.formation.mission || this.relief > 0) return;
    if (this.level === 1 && this.pass === 0 && this.s.calls?.introducing) return;
    const tactics = combatTactics(this.level);
    const mission = chooseMission({
      level: this.level,
      pass: this.pass,
      alert: this.alert,
      last: this.last,
      wind: this.random(),
      track: this.path.track,
      hurt: !this.forecastSide && !player.shields && player.hp <= player.maxHp * 0.25,
      chain: scoreManager.getChainState(time).chain,
      crowded: this.crowded(),
      crossing: tactics.flank,
    });
    if (!mission) {
      // Give existing contacts room to leave. Otherwise fresh ambient spawns can starve the whole route.
      this.relief = 1400;
      return;
    }
    const side =
      Math.abs(this.observation.drift) > 100 ? Math.sign(this.observation.drift) : this.random() < 0.5 ? 1 : -1;
    this.formation.begin(mission, this.forecastSide || side, tactics);
    this.forecastSide = 0;
    if (mission === 'intercept' && this.last === 'scout')
      createShipLabel(scene, player.x, player.y, 'SCOUT REPORTED', '#ffc5a4');
    const interval = this.pass === 0 ? 9100 : this.pass === 1 && this.level >= 4 ? escortDelay(this.path.track) : 12800;
    this.next = interval + this.random() * 1700;
    this.pass++;
    this.last = mission;
  }
  get hasContacts() {
    return this.ships.length > 0;
  }
  get incomingCount() {
    return this.incoming.length;
  }
  depart() {
    this.command.clear();
    this.s.director.report(this.observation.pattern);
    this.clearInk();
    this.bossSupport.depart();
  }
  update(time: number, dt: number, duel: boolean, activate: boolean) {
    const { enemyPool, bulletPool, levelManager } = this.s;
    this.clearInk();
    enemyPool.getAllEnemies(this.ships);
    // Snapshot membership before support and defeat callbacks can spawn more shots.
    const { incoming, shots } = this;
    incoming.length = shots.length = 0;
    for (const child of enemyPool.getEnemyBulletGroup().children) if (child.active) incoming.push(child as EnemyBullet);
    for (const child of bulletPool.getGroup().children) if (child.active) shots.push(child as Bullet);
    this.signature.update(dt, activate, this.ships, incoming, this.getBoss(), () => this.drawInk());
    if (this.blasts.length) this.detonate(time);
    this.refits?.update(dt);
    this.equipment.update(dt);
    this.support?.(dt, incoming);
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
    const arena = duel || levelManager.hasBossSpawned();
    if (!arena) this.terrain.update(dt, this.ink, this.ships, shots, incoming);
    this.observation.update(dt, this.s, this.ships, shots);
    for (const ship of this.ships) {
      if (!ship.active) continue;
      if (
        (ship.enemyType === 'scout' || ship.enemyType === 'fighter' || ship.enemyType === 'diver') &&
        !ship.standingDown &&
        !ship.order?.retreat
      )
        drawWingEdges(this.drawInk(), ship);
      if (ship.enemyType === 'lancer') {
        const lock = (ship as Lancer).lock;
        if (lock) drawRail(this.drawInk(), ship.x, ship.y + 18, lock.x, lock.y, 0xffbf6c);
      }
    }
    if (!duel && this.duelTime) this.duel.reset();
    if (duel && !this.duelTime) {
      this.notes = 0;
    }
    if (this.notes < 3 && this.duelTime >= this.notes * 190)
      audioManager.playDiscoveryNote([0, 7, 3][this.notes++], 0.65);
    this.duelTime = duel || this.notes < 3 ? this.duelTime + dt : 0;
    if (arena) {
      this.command.clear();
      this.intercept.cancel();
      this.formation.end();
      if (duel) this.duel.update(dt, this.ships, this.observation, this.drawInk());
      const boss = this.getBoss();
      if (boss?.active && !boss.entering) {
        if (this.s.campaign && boss.phase > this.phase) {
          this.phase = boss.phase;
          this.s.effectsManager.pulseLight(boss.x, boss.y, 0xff9868, 270, 1.25, 490);
          audioManager.playDiscoveryNote(-12 + this.phase, 0.6, 0, 'triangle');
          for (const b of incoming) if (b.active && near(b, boss, 135)) b.kill();
        }
        const ink = this.drawInk();
        this.terrain.update(dt, ink, this.ships, shots, incoming, boss.phase);
        this.bossSupport.update(boss, dt, this.ships, incoming, this.observation.x, ink, this.terrain, shots);
      } else this.terrain.clear();

      return false;
    }

    this.relief -= dt;
    const held = this.crowded();
    const command = this.command.update(dt, this.ink, shots, incoming, !!this.formation.mission, held);
    if (command) this.intercept.cancel();
    else {
      this.intercept.update(dt, this.ink, held || levelManager.progress > 0.8);
      this.direct(time, dt);
    }
    this.formation.update(dt, this.observation, this.ink, incoming, this.crowded, this.terrain.cover);
    if (this.ink.commandBuffer.length > 0 && !this.inkDirty) {
      this.inkDirty = true;
      this.ink.setVisible(true);
    }
    return command || !!this.formation.mission || this.relief > 0;
  }
}
