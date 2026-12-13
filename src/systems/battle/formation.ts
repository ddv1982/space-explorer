import { electrical, SECTOR_PATHS } from '@/config/flightPaths';
import { rescueCall } from '../narrative/consequences';
import { getPlayerState, updatePlayerState } from '../PlayerState';
import { near } from './fields';
import { getActiveSection } from '@/config/LevelsConfig';
import { combatTactics } from '@/config/gameplayDifficulty';
import type Phaser from 'phaser';
import type { PilotObservation } from './observation';
import type { Sector } from '@/scenes/gameScene/gameplaySession';
import type { EnemyBase } from '@/entities/enemies/EnemyBase';
import type { EnemyBullet } from '@/entities/EnemyBullet';
import type { Mine } from '@/entities/Mine';
import { getBackgroundMotion } from '@/config/motionSettings';
import { createShipLabel } from '../effects/ephemeralOverlayTweens';
import { rosterFor, type Mission, type Order } from './tactics';
import { destination, protectedByLeader, deployed, type Member } from './orders';
import { shield } from './terrain';

const calls: Record<Mission, string> = {
  scout: 'STOP THE SCOUT',
  courier: 'SUPPLY COURIER',
  intercept: 'PATROL INBOUND',
  escort: 'FLY BESIDE THE TRANSPORT',
  fleet: 'FLEET • ESCORT THE TRANSPORT',
  hive: 'SHEPHERD • BREAK THE LINK',
  flock: 'PARASITE • REVERSE TO SHAKE',
  siege: 'ARCHITECT • MINE WALL',
  ambush: 'PHANTOM WING',
};

/** Only the foreground transport and its pursuers participate in combat. */
export class Formation {
  private transport: Phaser.GameObjects.Image;
  private carrier: Phaser.GameObjects.Image;
  private fleet: Phaser.GameObjects.Image[] = [];
  private orders: Member[] = [];
  private age = 0;
  private center = 0;
  private sign = 1;
  private escortTime = 0;
  private casualties = 0;
  private minesAt = 0;
  private tether = 0;
  private attachedAt = 0;
  private launched = false;
  private commitAt = 0;
  private ionFront = false;
  private aceAvailable = false;
  private reserves = false;
  private hard = false;
  private savedAt = 0;
  private broken = false;
  clean = true;
  mission?: Mission;
  constructor(
    private s: Sector,
    private rescue: () => void
  ) {
    const { scene } = s;
    const level = s.levelManager.currentLevel;
    this.aceAvailable =
      s.campaign && [3, 6, 9, 11].includes(level) && getPlayerState(scene.registry).korven !== 'defeated';
    this.transport = scene.add.image(0, 0, 'transit', '0').setVisible(false).setDepth(2.4).setTint(0x9bfffa);
    this.carrier = scene.add.image(0, 0, 'transit', '1').setVisible(false).setDepth(0.8).setAlpha(0.68);
  }
  begin(mission: Mission, side: number) {
    this.mission = mission;
    if (this.s.calls && (mission === 'escort' || mission === 'fleet')) {
      const crew = rescueCall(this.s.levelManager.currentLevel, getPlayerState(this.s.scene.registry).rescues ?? 0);
      if (crew) this.s.calls.post(crew, 7000);
    }
    this.sign = side;
    const tactics = combatTactics(this.s.levelManager.currentLevel);
    const mode = this.s.voyage;
    this.ionFront =
      this.s.campaign &&
      electrical(SECTOR_PATHS[this.s.levelManager.currentLevel - 1].weather.field) &&
      (mission === 'hive' || mission === 'intercept' || mission === 'fleet');
    const elite = mode?.mode === 'plus' || (mode?.mode === 'frontier' && mode.leg >= 4);
    this.hard = tactics.flank || elite;
    this.reserves = tactics.reserves || elite;
    this.commitAt = 0;
    this.age = this.casualties = this.escortTime = this.tether = 0;
    this.minesAt = 2100;
    this.savedAt = 0;
    this.launched = this.broken = false;
    this.clean = true;
    const { width, height } = this.s.scene.scale;
    this.center = 0.5 + side * 0.21;
    createShipLabel(this.s.scene, width / 2, height * 0.32, calls[mission], '#ffe5ae');
    this.s.effectsManager.createSpawnWarning(width * this.center);
    if (mission === 'fleet' && !this.fleet.length) {
      for (let i = 0; i < 48; i++) {
        const allied = i % 2 === 0;
        this.fleet.push(
          this.s.scene.add
            .image(0, 0, 'helper-ship')
            .setDepth(0.6)
            .setScale(0.24 + (i % 7) * 0.035)
            .setTint(allied ? 0x73ddff : 0xff9a70)
            .setAlpha(0.56)
            .setRotation(allied ? 1.35 : Math.PI + 1.35)
        );
      }
    }
  }
  private launch() {
    const { enemyPool, scene } = this.s;
    const { width } = scene.scale;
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
      const order: Order = { role, side, special };
      ship.order = order;
      if (this.aceAvailable && type === 'fighter') {
        const previous = getPlayerState(scene.registry).korven;
        this.aceAvailable = false;
        order.korven = true;
        ship.promoteVeteran();
        ship.markAsAce();
        if (previous === 'wounded') ship.hp = Math.ceil(ship.maxHp * 0.8);
        this.s.calls?.post(previous === 'wounded' ? 'vengeance' : previous ? 'shadow' : 'contact', 5400);
        createShipLabel(scene, x, 92, 'KORVEN', '#ffbc82');
        updatePlayerState(scene.registry, { korven: 'escaped' });
      }
      this.orders.push({ ship, order });
    }
  }
  defeat(ship: EnemyBase) {
    if (ship.order?.korven) {
      updatePlayerState(this.s.scene.registry, { korven: 'defeated' });
      this.s.calls?.post('lost', 5000, true);
    }
    if (!this.mission || !ship.order || !this.orders.some((m) => m.order === ship.order)) return;
    this.casualties++;
    if (ship.order.role === 'lead') {
      this.broken = true;
      for (const m of this.orders) {
        if (!deployed(m) || m.ship === ship) continue;
        m.order.protected = false;
        m.order.retreat = m.order.role === 'guard' || m.order.special === 'parasite';
        m.order.destination = m.order.side > 0 ? this.s.scene.scale.width : 0;
      }
      if (this.mission !== 'scout' && this.mission !== 'courier')
        createShipLabel(this.s.scene, ship.x, ship.y, 'FORMATION BROKEN', '#ffe5ae');
    }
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

  private convoy(dt: number, ink: Phaser.GameObjects.Graphics, shots: EnemyBullet[]) {
    const { scene, player } = this.s;
    const { width, height } = scene.scale;
    const t = Math.min(10.5, this.age / 1000);
    if (this.mission === 'fleet') {
      const drift = getBackgroundMotion() === 'glide' ? t : 0;
      for (let i = 0; i < this.fleet.length; i++) {
        const p = (i * 0.382 + 0.043 * drift) % 1;
        this.fleet[i]
          .setVisible(true)
          .setAlpha(0.56 * Math.min(1, t, 10.5 - t, p * 8, (1 - p) * 8))
          .setPosition(
            width * (i % 2 ? 1 - p : p),
            height * (0.18 + ((i * 29) % 37) * 0.009 + 0.24 * (i % 2 ? p : 1 - p))
          );
      }
    }

    const lift = this.savedAt ? Math.min(1, (this.age - this.savedAt) / 1350) : 0;
    const x =
      width * (0.5 - this.sign * 0.21) +
      Math.sin(t * 0.6) * Math.min(55, width * 0.08) +
      this.sign * lift * lift * width * 0.18;
    const y = height * (0.78 - 0.048 * t - lift * lift) + Math.max(0, 1.3 - t) ** 2 * height * 0.22;
    const hull = this.transport
      .setVisible(true)
      .setPosition(x, y)
      .setFlipX(this.sign < 0)
      .setAngle(-this.sign * 32)
      .setAlpha(Math.min(1, t, 10.5 - t, 1 - lift))
      .setScale(1.06 - 0.025 * t - lift * 0.45);
    if (this.savedAt || t < 0.7 || t > 10) return;
    const radius = Math.min(98, width * 0.23);
    const close = player.isAlive && near(player, hull, radius);
    if (close) this.escortTime += dt;
    for (const shot of shots)
      if (shot.active && near(shot, hull, 30)) {
        shot.kill();
        this.s.effectsManager.createShieldImpact(x, y);
        if (!close) this.escortTime = Math.max(0, this.escortTime - 400);
      }
    if (close) {
      ink.lineStyle(2, 0xaaffed, 0.65).lineBetween(x, y, player.x, player.y);
      ink.lineStyle(3, 0x93ffdc, 0.95).lineBetween(x - 22, y + 34, x - 22 + (44 * this.escortTime) / 1200, y + 34);
    }
    if (this.escortTime >= 1200) {
      this.savedAt = this.age;
      this.rescue();
      createShipLabel(scene, x, y, shield(this.s) ? 'RESCUED • +1 SHIELD' : 'RESCUED', '#95ffdd');
    }
  }
  private parasite(m: Member, dt: number, ink: Phaser.GameObjects.Graphics) {
    const { player, shipSystems, scene } = this.s;
    const { ship, order } = m;
    const vx = player.body!.velocity.x;
    if (!this.tether && player.y > 105 && ship.y > 0 && near(ship, player, 110)) {
      this.tether = Math.abs(vx) > 35 ? Math.sign(vx) : ship.x > player.x ? 1 : -1;
      this.attachedAt = this.age;
      createShipLabel(scene, player.x, player.y, this.tether > 0 ? 'BREAK LEFT' : 'BREAK RIGHT', '#ffd091');
    }
    if (!this.tether) return;
    if (
      vx * this.tether < -70 ||
      this.age - this.attachedAt > 1650 ||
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
    const { width } = scene.scale;
    if (this.age < 2000) {
      this.carrier
        .setVisible(true)
        .setPosition(
          this.center * width + this.sign * (this.age - 950) * 0.11,
          -38 + 78 * Math.sin((this.age * Math.PI) / 2000)
        )
        .setScale(0.72 + this.age * 0.00023)
        .setAlpha(0.62 * Math.sin((this.age * Math.PI) / 2000));
    } else this.carrier.setVisible(false);
    const convoy = this.mission === 'escort' || this.mission === 'fleet';
    if (convoy) this.convoy(dt, ink, shots);
    if (this.age < 950) return;
    if (!this.launched) this.launch();
    // Interference breaks live shield links and leaves the wing steering to stale coordinates.
    if (this.ionFront && this.age >= 2200 && this.age - dt < 2200)
      createShipLabel(scene, width / 2, 125, 'ION FRONT • WING COMMS FAILING', '#aafaff');
    const disrupted = this.ionFront && this.age >= 4000 && this.age < 7200;
    if (disrupted && this.age - dt < 4000 && this.orders.some((m) => deployed(m) && m.order.protected))
      this.s.calls?.post('grid', 3200, true);
    const lead = this.orders[0];
    const command = lead && deployed(lead) && lead.order.role === 'lead' ? lead.ship : null;
    if (this.reserves && command?.veteran && this.age >= 4800 && this.age < 6200 && !crowded())
      this.reinforce(command, width);
    const commit = this.age >= this.commitAt;
    if (commit) this.commitAt = this.age + (this.hard ? 1200 : 1550);
    for (const m of this.orders) {
      if (!deployed(m) || m.order.retreat) continue;
      const { ship, order } = m;
      if (order.korven) {
        if (ship.hp <= ship.maxHp * 0.4) {
          order.retreat = true;
          order.protected = false;
          updatePlayerState(scene.registry, { korven: 'wounded' });
          createShipLabel(scene, ship.x, ship.y, 'KORVEN • BREAKING OFF', '#ffbc82');
          continue;
        }
        if (!disrupted && commit) order.destination = Math.max(32, Math.min(width - 32, x + habit * 100 + vx * 0.25));
        ink.lineStyle(2, 0xff963a, 1).lineBetween(ship.x - 11, ship.y - 5, ship.x - 6, ship.y + 6);
      } else if (!this.broken && (!disrupted || ship === command) && (commit || order.destination === undefined)) {
        order.destination = destination(m, command, this.s.asteroidGroup, {
          width,
          x,
          vx,
          habit,
          age: this.age,
          casualties: this.casualties,
          hard: this.hard,
        });
      }
      order.protected = !disrupted && protectedByLeader(m, command);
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
      (!this.orders.some(deployed) && (!convoy || (this.savedAt && this.age - this.savedAt > 1400)))
    )
      this.end();
  }
  end() {
    if (!this.mission) return;
    for (const m of this.orders)
      if (deployed(m)) {
        m.order.retreat = true;
        m.order.protected = false;
      }
    this.orders.length = 0;
    this.mission = undefined;
    this.transport.setVisible(false);
    this.carrier.setVisible(false);
    for (const ship of this.fleet) ship.setVisible(false);
  }
}
