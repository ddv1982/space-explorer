import { loadoutPressure } from '@/config/pressure';
import { activeKit } from '../exploration/rewards';
import { getPlayerState } from '../PlayerState';
import { combatWidth, encounterWidth } from '@/utils/flightFrame';
import { electrical } from '../weather/forecast';
import { SECTOR_PATHS } from '@/config/flightPaths';
import { near } from './fields';
import { getActiveSection } from '@/config/LevelsConfig';
import type { combatTactics } from '@/config/gameplayDifficulty';
import type Phaser from 'phaser';
import type { PilotObservation } from './observation';
import type { FormationContext } from './contracts';
import type { EnemyBase } from '@/entities/enemies/EnemyBase';
import type { EnemyBullet } from '@/entities/EnemyBullet';
import type { Mine } from '@/entities/Mine';
import { Convoy } from './convoy';
import { createShipLabel } from '../effects/ephemeralOverlayTweens';
import { rosterFor, type Mission, type Order } from './tactics';
import { resolveBreakaway, destination, protectedByLeader, deployed, repairAtGunship, type Member } from './orders';

const calls: Record<Mission, string> = {
  scissors: 'CROSSING WING • BREAK THE LEAD',
  scout: 'STOP THE SCOUT',
  courier: 'SUPPLY COURIER',
  intercept: 'PATROL INBOUND',
  escort: 'FLY BESIDE THE TRANSPORT',
  fleet: 'FLEET • ESCORT THE TRANSPORT',
  hive: 'SHEPHERD • BREAK THE LINK',
  flock: 'PARASITE • REVERSE TO SHAKE',
  siege: 'MINE WALL',
  ambush: 'PHANTOM WING',
};

export class Formation {
  private readonly convoy: Convoy;
  private interference?: 'flare' | 'ion';
  private readonly carrier: Phaser.GameObjects.Image;
  private readonly orders: Member[] = [];
  private age = 0;
  private center = 0;
  private sign = 1;
  private casualties = 0;
  private minesAt = 0;
  private tether = 0;
  private attachedAt = 0;
  private launched = false;
  private commitAt = 0;
  private reserves = false;
  private flareSide = 1;
  private flare?: Phaser.GameObjects.Image;
  private scarred = false;
  private hard = false;
  private readonly pressure: number;
  private clearedAt = 0;
  private broken = false;
  clean = true;
  mission?: Mission;
  constructor(private s: FormationContext) {
    const { scene } = s;
    const state = getPlayerState(scene.registry);
    this.pressure = s.campaign ? loadoutPressure(state.level, state.upgrades, !!activeKit(state)) : 0;
    this.convoy = new Convoy(s);
    this.carrier = scene.add.image(0, 0, 'transit', '1').setVisible(false).setDepth(0.8).setAlpha(0.68);
  }
  drawForecast(ink: Phaser.GameObjects.Graphics, side: number) {
    this.convoy.drawForecast(ink, side);
  }
  begin(mission: Mission, side: number, tactics: ReturnType<typeof combatTactics>) {
    this.mission = mission;
    const event =
      mission === 'escort' || mission === 'fleet' ? this.convoy.begin(mission === 'fleet', side) : undefined;
    this.sign = side;
    const mode = this.s.voyage;
    const ionFront =
      this.s.campaign &&
      electrical(SECTOR_PATHS[this.s.levelManager.currentLevel - 1].weather.field) &&
      (mission === 'hive' || mission === 'intercept' || mission === 'fleet');
    this.interference = event === 'flare' ? 'flare' : ionFront ? 'ion' : undefined;
    const elite = mode?.mode === 'plus' || (mode?.mode === 'frontier' && mode.leg >= 4);
    this.hard = tactics.flank || elite;
    this.reserves = tactics.reserves || elite;
    this.commitAt = 0;
    this.age = this.casualties = this.tether = 0;
    this.minesAt = 2100;
    this.clearedAt = 0;
    this.launched = this.broken = false;
    this.clean = true;
    const width = combatWidth(this.s.scene.scale);
    const { height } = this.s.scene.scale;
    // Keep the announced bearing through resizes between the warning and launch.
    this.center = 0.5 + (side * 0.21 * encounterWidth(this.s.scene.scale)) / width;
    let label = calls[mission];
    if (this.s.campaign && (mission === 'intercept' || mission === 'siege')) {
      const level = this.s.levelManager.currentLevel;
      const faction = level === 13 ? 'HARVESTERS' : level >= 8 ? 'WARDENS' : 'FRONTIER';
      label = faction + ' • ' + label;
    }
    if (event === 'ferry') label = this.s.director.namedCrew ? 'TWO SHIPS • SCREEN BOTH' : 'SCREEN LARK';
    if (event === 'landing') label = 'DESCENT • FLY ALONGSIDE';
    createShipLabel(this.s.scene, width / 2, Math.max(130, height * 0.32), label, '#ffe5ae', event ? 2100 : 1100);
    this.s.effectsManager.createSpawnWarning(width * this.center);
  }
  private launch() {
    const { enemyPool, scene } = this.s;
    const width = combatWidth(scene.scale);
    this.launched = true;
    const roster = rosterFor(this.mission!, this.s.levelManager.currentLevel);
    for (let i = 0; i < roster.length; i++) {
      const { type, role, special } = roster[i];
      const side = this.sign * (i % 2 ? -1 : 1);
      const x = width * this.center + side * Math.ceil(i / 2) * Math.min(83, width * 0.113);
      const ship = enemyPool.spawnEnemy(type, x, -25 - i * 24);
      if (!ship) {
        if (i === 0) break;
        continue;
      }
      if (this.hard && roster.length >= 3 && i === 0 && type !== 'splitter') ship.promoteVeteran();
      const order: Order = { role, side, special, rally: this.s.director.pattern === 'rush' };
      ship.order = order;
      const ace = type === 'fighter' ? this.s.director.launchAce() : undefined;
      if (ace) {
        order.korven = true;
        ship.promoteVeteran();
        ship.markAsAce();
        this.scarred = ace === 'repaired';
        if (this.scarred) ship.hp = Math.ceil(ship.maxHp * 0.8);
        createShipLabel(scene, x, 92, 'KORVEN', '#ffbc82');
      }
      this.orders.push({ ship, order });
    }
  }
  defeat(ship: EnemyBase) {
    if (ship.order?.korven) this.s.director.aceOutcome('defeated');
    if (!this.mission || !ship.order || !this.orders.some((m) => m.order === ship.order)) return;
    if (ship.order.yielding) this.s.calls?.cancel('standDown');
    this.casualties++;
    if (ship.order.role !== 'lead') return;
    this.broken = true;
    const { director, campaign, scene, levelManager } = this.s;
    for (const member of this.orders) {
      if (!deployed(member) || member.ship === ship) continue;
      const { order } = member;
      order.protected = false;
      if (order.yielding) continue;
      const response = resolveBreakaway(
        member,
        campaign,
        !director.defector && levelManager.currentLevel >= 3 && this.age < 7900
      );
      if (response === 'surrender') this.offer(member);
      else if (response === 'rally') {
        order.rally = true;
        order.destination = combatWidth(scene.scale) * (0.5 + order.side * 0.23);
      } else {
        order.retreat = response === 'retreat';
        order.destination = order.side > 0 ? combatWidth(scene.scale) : 0;
      }
    }
    if (this.mission !== 'scout' && this.mission !== 'courier')
      createShipLabel(scene, ship.x, ship.y, 'FORMATION BROKEN', '#ffe5ae');
  }
  private offer({ ship, order }: Member) {
    order.protected = false;
    order.yielding = 1900;
    this.s.calls?.post('standDown', 3400, true);
    createShipLabel(this.s.scene, ship.x, ship.y, 'FLY WIDE TO SPARE', '#95ffdd');
  }

  private countermeasures(command: EnemyBase | null, disrupted: boolean) {
    const { director, scene, enemyPool } = this.s;
    if (
      !command ||
      command.y < 0 ||
      disrupted ||
      director.pattern !== 'seekers' ||
      this.age < 2600 ||
      this.age >= 4100
    ) {
      this.flare?.setVisible(false);
      enemyPool.seekerDecoy = undefined;
      return;
    }
    const t = (this.age - 2600) / 1500;
    const width = combatWidth(scene.scale);
    const reach = 28 + Math.min(135, width * 0.31) * t;
    const x = command.x;
    if (!enemyPool.seekerDecoy) this.flareSide = command.x < width / 2 ? 1 : -1;
    this.flare ??= scene.add.image(0, 0, 'fighter-texture', '1').setDepth(2.42).setTint(0xdf86ff);
    enemyPool.seekerDecoy = this.flare
      .setVisible(true)
      .setAlpha(Math.min(0.58, 4 * t, 4 * (1 - t)))
      .setPosition(Math.max(20, Math.min(width - 20, x + this.flareSide * reach)), command.y + 25);
  }

  /** A surviving commander can call one flanker. A quick kill cancels the call. */
  private reinforce(command: EnemyBase, width: number) {
    this.reserves = false;
    const { scene, enemyPool, levelManager } = this.s;
    if (getActiveSection(levelManager.getLevelConfig(), levelManager.progress)?.phase === 'boss-approach') return;
    const side = -this.sign;
    const x = width * (0.5 + side * 0.32);
    this.s.effectsManager.createSpawnWarning(x);
    const ship = enemyPool.spawnEnemy('fighter', x, -75);
    if (!ship) return;
    createShipLabel(scene, command.x, command.y, 'REINFORCEMENT', '#ffbc87');
    const order: Order = { role: 'cutoff', side };
    ship.order = order;
    this.orders.push({ ship, order });
  }

  private parasite(m: Member, dt: number, ink: Phaser.GameObjects.Graphics) {
    const { player, shipSystems, scene } = this.s;
    const { ship, order } = m;
    const vx = player.body!.velocity.x;
    if (!player.phased && !this.tether && player.y > 105 && ship.y > 0 && near(ship, player, 110)) {
      this.tether = Math.abs(vx) > 35 ? Math.sign(vx) : ship.x > player.x ? 1 : -1;
      this.attachedAt = this.age;
      createShipLabel(scene, player.x, player.y, this.tether > 0 ? 'BREAK LEFT' : 'BREAK RIGHT', '#ffd091');
    }
    if (!this.tether) return;
    if (
      vx * this.tether < -70 ||
      this.age - this.attachedAt > 1650 ||
      player.phased ||
      player.y < 95 ||
      !player.isAlive ||
      this.broken
    ) {
      order.retreat = true;
      this.tether = 0;
      return;
    }
    // Hold off the wing. The parasite remains shootable and outside the collision body.
    ship.body!.reset(player.x, player.y - 76);
    shipSystems.adjustCharge(-dt * 0.00021);
    ink.lineStyle(2, 0xf997ff, 0.85).lineBetween(ship.x, ship.y, player.x, player.y);
  }
  private drawCarrier(width: number) {
    if (this.convoy.skirmish && this.s.campaign) {
      // The tender starts in the distant battle and stays behind the rescue.
      const t = this.age / 10500;
      const span = Math.min(width * 0.38, 310);
      this.carrier
        .setVisible(true)
        .setAngle(this.sign * 24)
        .setPosition(width * (0.5 - this.sign * 0.24), this.s.scene.scale.height * 0.19)
        .setDisplaySize(span, span * 0.83)
        .setAlpha(0.65 * Math.max(0, Math.min(1, 8 * t, 5 * (1 - t))));
    } else if (this.age < 2000) {
      this.carrier
        .setVisible(true)
        .setAngle(0)
        .setPosition(
          this.center * width + this.sign * (this.age - 950) * 0.11,
          -38 + 78 * Math.sin((this.age * Math.PI) / 2000)
        )
        .setScale(0.72 + this.age * 0.00023)
        .setAlpha(0.62 * Math.sin((this.age * Math.PI) / 2000));
    } else this.carrier.setVisible(false);
  }

  private breakingOff(member: Member, dt: number, ink: Phaser.GameObjects.Graphics) {
    const { ship, order } = member;
    const { scene } = this.s;
    if (order.yielding) {
      order.yielding -= dt;
      ink
        .lineStyle(2, 0x88ffe0, 1)
        .lineBetween(ship.x - 12, ship.y + 20, ship.x - 12 + (24 * order.yielding) / 1900, ship.y + 20);
      if (order.yielding <= 0) {
        this.s.calls?.cancel('standDown');
        this.s.director.sparePilot(!!order.korven);
        this.s.effectsManager.createSparkBurst(ship.x, ship.y);
        createShipLabel(scene, ship.x, ship.y, 'JUMP CLEAR', '#95ffdd');
        ship.despawn();
      }
      return true;
    }
    if (order.korven) {
      if (ship.hp <= ship.maxHp * 0.4) {
        if (this.s.levelManager.currentLevel >= 9 && this.age < 7900 && ship.y > 62) this.offer(member);
        else {
          order.retreat = true;
          order.protected = false;
          this.s.director.aceOutcome('wounded');
          createShipLabel(scene, ship.x, ship.y, 'KORVEN • BREAKING OFF', '#ffbc82');
        }
        return true;
      }
      ink.lineStyle(2, 0xff963a, 1).lineBetween(ship.x - 11, ship.y - 5, ship.x - 6, ship.y + 6);
      if (this.scarred) ink.lineStyle(3, 0x45323c, 1).lineBetween(ship.x + 4, ship.y + 7, ship.x + 12, ship.y - 3);
    }
    return false;
  }

  update(
    dt: number,
    { x, drift: vx, habit }: PilotObservation,
    ink: Phaser.GameObjects.Graphics,
    shots: EnemyBullet[],
    crowded: () => boolean
  ) {
    if (!this.mission) return;
    // A contact can destroy the last guard before the same collision reports a shield hit.
    if (this.orders.length >= 3 && this.casualties === this.orders.length && this.clean) {
      this.clean = false;
      this.s.scoreManager.addScore(500);
      this.s.shipSystems.adjustCharge(0.25);
      createShipLabel(this.s.scene, this.s.player.x, this.s.player.y, 'CLEAN SWEEP +500', '#84ffcf');
    }
    this.age += dt;
    const { scene, enemyPool } = this.s;
    const width = combatWidth(scene.scale);
    this.drawCarrier(width);
    const convoy = this.mission === 'escort' || this.mission === 'fleet';
    if (convoy) {
      this.convoy.update(this.age, dt, ink, shots);
      if (!this.clearedAt && this.convoy.complete) this.clearedAt = this.age;
    }
    if (this.age < 950) return;
    if (!this.launched) this.launch();
    // Interference breaks live shield links and leaves the wing steering to stale coordinates.
    if (this.interference && this.age >= 2200 && this.age - dt < 2200)
      createShipLabel(
        scene,
        width / 2,
        125,
        this.interference === 'flare' ? 'SOLAR FLARE • LOCK LOST' : 'ION FRONT • WING COMMS FAILING',
        '#aafaff'
      );
    const disrupted = !!this.interference && this.age >= 4000 && this.age < 7200;
    if (disrupted && this.age - dt < 4000 && this.orders.some((m) => deployed(m) && m.order.protected))
      this.s.calls?.post('grid', 3200, true);
    const lead = this.orders[0];
    const command =
      lead && deployed(lead) && !lead.order.retreat && !lead.order.yielding && lead.order.role === 'lead'
        ? lead.ship
        : null;
    this.countermeasures(command, disrupted);
    if (this.reserves && command?.veteran && this.age >= 4800 && this.age < 6200 && !crowded())
      this.reinforce(command, width);
    const commit = this.age >= this.commitAt;
    if (commit) this.commitAt = this.age + (this.hard ? 1200 * (1 - this.pressure) : 1550);
    for (const m of this.orders) {
      if (!deployed(m) || m.order.retreat) continue;
      const { ship, order } = m;
      if (this.breakingOff(m, dt, ink)) continue;
      if (
        (!this.broken || order.korven) &&
        (!disrupted || ship === command) &&
        (commit || order.destination === undefined)
      ) {
        order.destination = destination(m, command, this.s.asteroidGroup, {
          width,
          x,
          vx,
          habit,
          age: this.age,
          casualties: this.casualties,
          hard: this.hard,
          pattern: this.s.director.pattern,
        });
      }
      order.protected = !disrupted && protectedByLeader(m, command);
      if (this.s.campaign && !disrupted && repairAtGunship(m, command)) {
        this.s.effectsManager.createSparkBurst(ship.x, ship.y);
        createShipLabel(scene, ship.x, ship.y, 'FIELD REPAIR', '#ffca97');
      }
      if (order.protected && command) {
        ink.lineStyle(2, 0x88e9ff, 0.6).lineBetween(command.x, command.y, ship.x, ship.y);
      }
      if (order.special === 'architect' && this.age >= this.minesAt) {
        this.minesAt += 3200;
        const group = enemyPool.getMineGroup();
        for (const offset of [-64, 0, 64]) {
          const mx = ship.x + offset;
          if (mx < 20 || mx > width - 20 || group.countActive(true) >= 6) continue;
          const mine = group.get(mx, ship.y) as Mine | null;
          mine?.launch(mx, ship.y + 24);
        }
      }
      if (order.special === 'parasite') this.parasite(m, dt, ink);
      if (order.role === 'lead' && ship.y > 0) {
        const y = ship.y - ship.displayHeight * 0.5 - 7;
        ink
          .lineStyle(2, 0xffd18a, 0.95)
          .lineBetween(ship.x - 8, y + 4, ship.x, y)
          .lineBetween(ship.x, y, ship.x + 8, y + 4);
      }
    }
    if (
      this.age > 10500 ||
      (!this.orders.some(deployed) && (!convoy || (this.clearedAt && this.age - this.clearedAt > 1400)))
    )
      this.end();
  }
  end() {
    if (!this.mission) return;
    for (const m of this.orders)
      if (deployed(m)) {
        m.order.yielding = undefined;
        m.order.retreat = true;
        m.order.protected = false;
      }
    this.s.calls?.cancel('standDown');
    this.countermeasures(null, false);
    this.orders.length = 0;
    this.mission = undefined;
    this.convoy.end(this.age);
    this.carrier.setVisible(false);
  }
}
