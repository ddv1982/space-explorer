import { fleetCatalog } from '@/config/fleetCatalog';
import type Phaser from 'phaser';
import type { Bullet } from '@/entities/Bullet';
import type { EnemyBullet } from '@/entities/EnemyBullet';
import { getGameplayDifficultyTier } from '@/config/gameplayDifficulty';
import { unlockShipHull } from '@/config/shipHulls';
import { createShipLabel } from '../effects/ephemeralOverlayTweens';
import { audioManager } from '../AudioManager';
import type { BattlefieldContext } from './contracts';
import { clearShots } from './fields';

type CommandContext = Pick<
  BattlefieldContext,
  'scene' | 'enemyPool' | 'levelManager' | 'player' | 'effectsManager' | 'scoreManager' | 'campaign' | 'shipSystems'
>;

function flagshipPlan(level: number) {
  if (level < 4) return [];
  if (level === 10 || level === 14) return [2, 1];
  return [level < 6 ? 0 : level < 9 ? 1 : 2];
}

function bolt(
  group: Phaser.Physics.Arcade.Group,
  x: number,
  y: number,
  targetX: number,
  targetY: number,
  speed: number
) {
  const shot = (group.getFirstDead(false) ?? group.get(x, y)) as EnemyBullet | null;
  shot?.fireAimed(x, y, targetX, targetY, speed);
}

/** A crossfire locks on a position once. The pilot has the whole warning to move. */
export class Interception {
  private remaining = 0;
  private x = 0;
  private y = 0;
  private delay: number;
  private side = 1;
  constructor(private readonly s: CommandContext) {
    this.delay = s.levelManager.currentLevel === 1 ? 14500 : 5800;
  }
  update(dt: number, ink: Phaser.GameObjects.Graphics, held: boolean) {
    const { scene, player, levelManager, enemyPool } = this.s;
    const { width, height } = scene.scale;
    if (this.remaining <= 0) {
      this.delay -= dt;
      if (this.delay > 0 || held || enemyPool.masked || player.phased || !player.isAlive) return;
      const level = levelManager.currentLevel;
      const tier = getGameplayDifficultyTier();
      if (tier === 'low') {
        this.delay = 2000;
        return;
      }
      const repeated = Math.abs(this.x * width - player.x) < 48 && Math.abs(this.y * height - player.y) < 48;
      this.delay = Math.max(
        2100,
        (tier === 'nightmare' ? 3300 : tier === 'high' ? 4100 : 4900) - level * 115 - (repeated ? 1700 : 0)
      );
      this.remaining = tier === 'nightmare' ? 660 : 920;
      this.x = player.x / width;
      this.y = player.y / height;
      this.side *= -1;
    }
    const tx = width * this.x,
      ty = height * this.y;
    const x = tx < width * 0.25 ? width - 12 : tx > width * 0.75 ? 12 : this.side > 0 ? 12 : width - 12;
    const y = height * (this.y > 0.5 ? 0.31 : 0.76);
    this.remaining -= dt;
    ink
      .lineStyle(1.5, 0xff784d, 0.5)
      .lineBetween(x, y, tx, ty)
      .lineStyle(2, 0xff9966, 1)
      .strokeCircle(tx, ty, 13 + Math.max(0, this.remaining) * 0.025)
      .fillStyle(0xff793f, 1)
      .fillTriangle(x, y - 8, x, y + 8, x + (x > tx ? -12 : 12), y);
    if (this.remaining > 0 || player.phased || enemyPool.masked) return;
    const group = enemyPool.getEnemyBulletGroup();
    const speed = Math.min(750, Math.max(345, Math.hypot(tx - x, ty - y) * 0.95));
    bolt(group, x, y, tx, ty, speed);
    if (levelManager.currentLevel >= 3) for (const d of [-1, 1]) bolt(group, x, y, tx, ty + d * 80, speed);
  }
  cancel() {
    this.remaining = 0;
  }
}

// Command ships occupy the ambient encounter slot. Destroying a drive slows the
// hull and opens the reactor. The other hardpoint supplies guns or escorts.
class Flagship {
  readonly sprite: Phaser.GameObjects.Image;
  private readonly profile;
  private readonly max: number;
  private readonly ports: number[];
  private readonly armour: number;
  private hp: number;
  private age = 0;
  private clock = 2600;
  private sweep = 0;
  private aim?: { x: number; y: number };
  private phase = 0;
  get retired() {
    return this.age >= 20000;
  }
  constructor(
    private readonly s: CommandContext,
    private kind: number,
    private lane: number
  ) {
    this.profile = fleetCatalog.commanders[kind];
    this.max = this.hp = this.profile.hull;
    this.armour = Math.ceil(this.max * 0.23);
    this.ports = [this.armour, this.armour];
    this.sprite = s.scene.add.image(0, -100, 'command', String(kind)).setDepth(2.6);
  }
  update(dt: number, ink: Phaser.GameObjects.Graphics, shots: Bullet[], incoming: EnemyBullet[], held: boolean) {
    const { player, scene, effectsManager: fx, enemyPool } = this.s;
    const { width, height } = scene.scale;
    this.age += dt;
    const scale = Math.min(2.35, (width * (this.lane === 0.5 ? 0.47 : 0.34)) / 88, height / 222);
    this.sweep += dt * (this.ports[0] > 0 ? 0.001 : 0.00036);
    const x = width * (this.lane + Math.sin(this.sweep) * (this.lane === 0.5 ? 0.17 : 0.058));
    const y =
      Math.min(height * 0.32, 150) - Math.max(0, 1 - this.age / 1600) * 240 - Math.max(0, this.age - 19000) * 0.3;
    this.sprite.setPosition(x, y).setScale(scale);
    if (this.age < 1300 || this.age > 19000) return;
    for (const shot of shots) {
      if (
        !shot.active ||
        Math.abs(shot.y - y) > scale * 22 ||
        Math.abs(shot.x - x) > scale * 39 ||
        !shot.registerHit(this.sprite)
      )
        continue;
      const dx = (shot.x - x) / scale;
      const port = Number(dx > 0);
      const damage = player.damage;
      if (Math.abs(dx) > 12 && this.ports[port] > 0) {
        this.ports[port] = Math.max(0, this.ports[port] - damage);
        if (!this.ports[port]) {
          fx.createExplosion(shot.x, shot.y, 1);
          createShipLabel(scene, x, y + 90, port ? 'BATTERY OFFLINE' : 'REACTOR OPEN', '#9bffdf');
        }
      }
      this.hp -= Math.abs(dx) <= 12 && !this.ports[0] ? damage * 2 : damage;
      fx.createSparkBurst(shot.x, shot.y);
      if (this.hp <= 0) {
        fx.createExplosion(x, y, 2);
        clearShots(incoming, this.sprite, 170);
        this.s.scoreManager.addScore(2000);
        this.s.shipSystems.signature.gain(0.35);
        const unlock = this.s.campaign && unlockShipHull('spectre');
        createShipLabel(scene, x, y + 86, unlock ? 'SPECTRE UNLOCKED  +2000' : 'COMMAND DOWN  +2000', '#9bffdf', 2200);
        audioManager.playSfx('explosionLarge');
        this.sprite.destroy();
        return;
      }
    }
    const base = y + scale * 25;
    ink
      .lineStyle(5, 0x061627, 1)
      .lineBetween(x - scale * 36, base, x + scale * 36, base)
      .lineStyle(3, this.profile.colour, 1)
      .lineBetween(x - scale * 36, base, x + scale * ((72 * this.hp) / this.max - 36), base);
    for (let i = 0; i < 2; i++) {
      const px = x + (i ? 1 : -1) * scale * 24;
      if (this.ports[i]) ink.lineStyle(2, i ? 0xffb64a : 0x67efff, 1).strokeCircle(px, y, scale * 7);
      else ink.fillStyle(0x040c19, 0.9).fillCircle(px, y, scale * 7);
    }
    if (!this.ports[0]) ink.lineStyle(2, 0xfff5ac, 1).strokeCircle(x, y, scale * 9);
    this.clock -= dt;
    if (this.clock > 850) return;
    if (!this.aim) {
      if (held || enemyPool.masked || player.phased) return;
      this.aim = { x: player.x / width, y: player.y / height };
      this.clock = 850;
    }
    const tx = this.aim.x * width,
      ty = this.aim.y * height;
    ink.lineStyle(1.5, 0xff8751, 0.7).lineBetween(x, base, tx, ty);
    if (this.clock > 0) return;
    this.aim = undefined;
    this.clock = this.profile.interval * (this.hp < this.max * 0.4 ? 0.78 : 1);
    if (held || player.phased || enemyPool.masked || Math.hypot(tx - x, ty - base) < 85) return;
    const group = enemyPool.getEnemyBulletGroup();
    bolt(group, x, base, tx, ty, 345);
    if (!this.ports[1]) return;
    if (this.kind === 1 && this.phase++ % 2 === 0) {
      for (const side of [-1, 1]) enemyPool.spawnEnemy('fighter', x + side * 22 * scale, base);
    } else {
      const spread = this.kind === 2 ? 3 : 1;
      for (let i = -spread; i <= spread; i++) if (i) bolt(group, x, base, tx + i * 65, ty, 320);
    }
  }
}

export class CommandWing {
  private wing: Flagship[] = [];
  private deployed = false;
  private readonly plan;
  constructor(private readonly s: CommandContext) {
    this.plan = flagshipPlan(s.levelManager.currentLevel);
  }
  clear() {
    for (const ship of this.wing) if (ship.sprite.active) ship.sprite.destroy();
    this.wing.length = 0;
  }
  update(
    dt: number,
    ink: Phaser.GameObjects.Graphics,
    shots: Bullet[],
    incoming: EnemyBullet[],
    busy: boolean,
    held: boolean
  ) {
    const { levelManager, scene } = this.s;
    const progress = levelManager.progress;
    if (!this.deployed && this.plan.length && progress >= 0.4 && !busy && !held && progress < 0.61) {
      this.deployed = true;
      this.wing = this.plan.map(
        (kind, i) => new Flagship(this.s, kind, this.plan.length === 1 ? 0.5 : i ? 0.72 : 0.28)
      );
      createShipLabel(
        scene,
        scene.scale.width / 2,
        scene.scale.height * 0.45,
        this.plan.length > 1 ? 'COMMAND FLEET INBOUND' : fleetCatalog.commanders[this.plan[0]].name,
        '#ffb791',
        2200
      );
      audioManager.playSfx('bossWarning');
    }
    for (const ship of this.wing) if (ship.sprite.active) ship.update(dt, ink, shots, incoming, held);
    if (this.wing.length && this.wing.every((ship) => !ship.sprite.active || ship.retired)) this.clear();
    return !!this.wing.length;
  }
}
