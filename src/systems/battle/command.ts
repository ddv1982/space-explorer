import { combatWidth, movementFraction, movementX } from '@/utils/flightFrame';
import type Phaser from 'phaser';
import { fleetCatalog } from '@/config/fleetCatalog';
import { getGameplayDifficultyTier } from '@/config/gameplayDifficulty';
import { unlockShipHull } from '@/config/shipHulls';
import type { Bullet } from '@/entities/Bullet';
import type { EnemyBullet } from '@/entities/EnemyBullet';
import { audioManager } from '../AudioManager';
import { createShipLabel } from '../effects/ephemeralOverlayTweens';
import type { BattlefieldContext } from './contracts';
import { clearShots } from './fields';

type CommandContext = Pick<
  BattlefieldContext,
  | 'scene'
  | 'enemyPool'
  | 'levelManager'
  | 'player'
  | 'effectsManager'
  | 'scoreManager'
  | 'campaign'
  | 'shipSystems'
  | 'calls'
>;

type CommanderClass = 'destroyer' | 'carrier' | 'dreadnought';

const COMMANDER_FRAME: Record<CommanderClass, 0 | 1 | 2> = {
  destroyer: 0,
  carrier: 1,
  dreadnought: 2,
};

const COMMANDER_DEFEAT_SCORE = 2000;
const COMMANDER_DEFEAT_SIGNATURE_GAIN = 0.35;
const COMMANDER_MAX_AGE_MS = 20000;
const COMMANDER_ENTRY_END_MS = 1300;
const COMMANDER_DEPART_START_MS = 19000;
const COMMANDER_TELEGRAPH_MS = 850;
const HARDPOINT_INNER_EDGE = 12;

function planCommandWing(level: number): readonly CommanderClass[] {
  if (level < 4) return [];
  if (level === 10 || level === 14) return ['dreadnought', 'carrier'];
  if (level < 6) return ['destroyer'];
  if (level < 9) return ['carrier'];
  return ['dreadnought'];
}

function fireAimedBolt(
  group: Phaser.Physics.Arcade.Group,
  originX: number,
  originY: number,
  targetX: number,
  targetY: number,
  speed: number
): void {
  const shot = (group.getFirstDead(false) ?? group.get(originX, originY)) as EnemyBullet | null;
  shot?.fireAimed(originX, originY, targetX, targetY, speed);
}

/** A crossfire locks on a position once. The pilot has the whole warning to move. */
export class Interception {
  private taught = false;
  private warningRemainingMs = 0;
  private warningMs = 0;
  private lockedNormX = 0;
  private lockedNormY = 0;
  private cooldownMs: number;
  private originSide: 1 | -1 = 1;

  constructor(private readonly context: CommandContext) {
    this.cooldownMs = context.levelManager.currentLevel === 1 ? 14500 : 5800;
  }

  update(dt: number, overlay: Phaser.GameObjects.Graphics, held: boolean): void {
    const { scene, player, levelManager, enemyPool } = this.context;
    const width = combatWidth(scene.scale);
    const { height } = scene.scale;

    const locking = this.warningRemainingMs <= 0;
    if (locking) {
      this.cooldownMs -= dt;
      if (this.cooldownMs > 0 || held || enemyPool.masked || player.phased || !player.isAlive) return;

      const level = levelManager.currentLevel;
      const tier = getGameplayDifficultyTier();
      if (tier === 'low') {
        this.cooldownMs = 2000;
        return;
      }

      const playerCamped =
        Math.abs(movementX(scene.scale, this.lockedNormX) - player.x) < 48 &&
        Math.abs(this.lockedNormY * height - player.y) < 48;
      const baseCooldownMs = tier === 'nightmare' ? 3300 : tier === 'high' ? 4100 : 4900;
      this.cooldownMs = Math.max(2100, baseCooldownMs - level * 115 - (playerCamped ? 1700 : 0));
      this.warningRemainingMs = this.warningMs = tier === 'nightmare' ? 660 : 920;
      if (level === 1 && tier === 'normal' && !this.taught) {
        this.taught = true;
        this.warningRemainingMs = this.warningMs = 1650;
        createShipLabel(scene, width / 2, height * 0.42, 'DODGE THE AMBER LINE', '#ffdf9a', 1500);
      }
      this.lockedNormX = movementFraction(scene.scale, player.x);
      this.lockedNormY = player.y / height;
      this.originSide = this.originSide === 1 ? -1 : 1;
    }

    const targetX = movementX(scene.scale, this.lockedNormX);
    const targetY = height * this.lockedNormY;
    const originX =
      targetX < width * 0.25 ? width - 12 : targetX > width * 0.75 ? 12 : this.originSide > 0 ? 12 : width - 12;
    const originY = height * (this.lockedNormY > 0.5 ? 0.31 : 0.76);

    if (locking) audioManager.playSfx('approach', originX < targetX ? -0.75 : 0.75);
    this.warningRemainingMs -= dt;
    // Keep the hull clear. Light travels along the incoming lane to the locked point.
    const dx = targetX - originX,
      dy = targetY - originY;
    const length = Math.hypot(dx, dy);
    const stop = Math.max(0, 1 - 24 / length);
    const front = (1 - Math.max(0, this.warningRemainingMs) / this.warningMs) * stop;
    const back = Math.max(0, front - 65 / length);
    overlay
      .lineStyle(1, 0xff985b, 0.42)
      .lineBetween(originX, originY, originX + dx * stop, originY + dy * stop)
      .lineStyle(2, 0xffdd97, 0.95)
      .lineBetween(originX + dx * back, originY + dy * back, originX + dx * front, originY + dy * front)
      .fillStyle(0xff9951, 1)
      .fillTriangle(originX, originY - 6, originX, originY + 6, originX + (dx > 0 ? 14 : -14), originY);

    if (this.warningRemainingMs > 0 || player.phased || enemyPool.masked) return;

    const group = enemyPool.getEnemyBulletGroup();
    const speed = Math.min(750, Math.max(345, length * 0.95));
    fireAimedBolt(group, originX, originY, targetX, targetY, speed);
    if (levelManager.currentLevel >= 3) {
      fireAimedBolt(group, originX, originY, targetX, targetY - 80, speed);
      fireAimedBolt(group, originX, originY, targetX, targetY + 80, speed);
    }
  }

  cancel(): void {
    this.warningRemainingMs = 0;
  }
}

// Command ships occupy the ambient encounter slot. Destroying the port drive slows the
// hull and exposes the reactor for 2x damage; breaking the starboard battery stops escorts/spreads.
class Flagship {
  readonly sprite: Phaser.GameObjects.Image;
  private readonly profile: (typeof fleetCatalog.commanders)[number];
  private readonly maxHp: number;
  private hp: number;
  private driveHp: number;
  private batteryHp: number;
  private ageMs = 0;
  private fireCooldownMs = 2600;
  private sweepPhase = 0;
  private lockedAim?: { normX: number; normY: number };
  private volleyIndex = 0;

  get retired(): boolean {
    return this.ageMs >= COMMANDER_MAX_AGE_MS;
  }

  constructor(
    private readonly context: CommandContext,
    private readonly commanderClass: CommanderClass,
    private readonly lane: number
  ) {
    const frameIndex = COMMANDER_FRAME[commanderClass];
    this.profile = fleetCatalog.commanders[frameIndex];
    this.maxHp = this.profile.hull;
    this.hp = this.maxHp;
    const hardpointHp = Math.ceil(this.maxHp * 0.23);
    this.driveHp = hardpointHp;
    this.batteryHp = hardpointHp;
    this.sprite = context.scene.add.image(0, -100, 'command', String(frameIndex)).setDepth(2.6);
  }

  update(
    dt: number,
    overlay: Phaser.GameObjects.Graphics,
    shots: Bullet[],
    incoming: EnemyBullet[],
    held: boolean
  ): void {
    const width = combatWidth(this.context.scene.scale);
    const { height } = this.context.scene.scale;
    this.ageMs += dt;

    const scale = Math.min(2.35, (width * (this.lane === 0.5 ? 0.47 : 0.34)) / 88, height / 222);
    this.sweepPhase += dt * (this.driveHp > 0 ? 0.001 : 0.00036);
    const x = width * (this.lane + Math.sin(this.sweepPhase) * (this.lane === 0.5 ? 0.17 : 0.058));
    const entryOffset = Math.max(0, 1 - this.ageMs / 1600) * 240;
    const exitOffset = Math.max(0, this.ageMs - COMMANDER_DEPART_START_MS) * 0.3;
    const y = Math.min(height * 0.32, 150) - entryOffset - exitOffset;
    this.sprite.setPosition(x, y).setScale(scale);

    if (this.ageMs < COMMANDER_ENTRY_END_MS || this.ageMs > COMMANDER_DEPART_START_MS) return;

    if (this.processPlayerShots(x, y, scale, shots, incoming)) return;
    this.drawStatusOverlay(overlay, x, y, scale);
    this.updateWeaponCycle(dt, overlay, x, y + scale * 25, scale, height, held);
  }

  private processPlayerShots(x: number, y: number, scale: number, shots: Bullet[], incoming: EnemyBullet[]): boolean {
    const { player, scene, effectsManager, scoreManager, shipSystems, campaign } = this.context;

    for (const shot of shots) {
      if (
        !shot.active ||
        Math.abs(shot.y - y) > scale * 22 ||
        Math.abs(shot.x - x) > scale * 39 ||
        !shot.registerHit(this.sprite)
      ) {
        continue;
      }

      const localX = (shot.x - x) / scale;
      const damage = player.damage;

      if (localX < -HARDPOINT_INNER_EDGE && this.driveHp > 0) {
        this.driveHp = Math.max(0, this.driveHp - damage);
        if (this.driveHp === 0) {
          effectsManager.createExplosion(shot.x, shot.y, 1);
          createShipLabel(scene, x, y + 90, 'REACTOR OPEN', '#9bffdf');
        }
      } else if (localX > HARDPOINT_INNER_EDGE && this.batteryHp > 0) {
        this.batteryHp = Math.max(0, this.batteryHp - damage);
        if (this.batteryHp === 0) {
          effectsManager.createExplosion(shot.x, shot.y, 1);
          createShipLabel(scene, x, y + 90, 'BATTERY OFFLINE', '#9bffdf');
        }
      }

      const reactorExposed = Math.abs(localX) <= HARDPOINT_INNER_EDGE && this.driveHp === 0;
      this.hp -= reactorExposed ? damage * 2 : damage;
      effectsManager.createSparkBurst(shot.x, shot.y);

      if (this.hp <= 0) {
        effectsManager.createExplosion(x, y, 2);
        clearShots(incoming, this.sprite, 170);
        scoreManager.addScore(COMMANDER_DEFEAT_SCORE);
        shipSystems.signature.gain(COMMANDER_DEFEAT_SIGNATURE_GAIN);
        const unlockedSpectre = campaign && unlockShipHull('spectre');
        createShipLabel(
          scene,
          x,
          y + 86,
          unlockedSpectre ? 'SPECTRE UNLOCKED  +2000' : 'COMMAND DOWN  +2000',
          '#9bffdf',
          2200
        );
        audioManager.playSfx('explosionLarge');
        this.sprite.destroy();
        return true;
      }
    }

    return false;
  }

  private drawStatusOverlay(overlay: Phaser.GameObjects.Graphics, x: number, y: number, scale: number): void {
    const barY = y + scale * 25;
    overlay
      .lineStyle(5, 0x061627, 1)
      .lineBetween(x - scale * 36, barY, x + scale * 36, barY)
      .lineStyle(3, this.profile.colour, 1)
      .lineBetween(x - scale * 36, barY, x + scale * ((72 * this.hp) / this.maxHp - 36), barY);

    const driveX = x - scale * 24;
    if (this.driveHp > 0) overlay.lineStyle(2, 0x67efff, 1).strokeCircle(driveX, y, scale * 7);
    else overlay.fillStyle(0x040c19, 0.9).fillCircle(driveX, y, scale * 7);

    const batteryX = x + scale * 24;
    if (this.batteryHp > 0) overlay.lineStyle(2, 0xffb64a, 1).strokeCircle(batteryX, y, scale * 7);
    else overlay.fillStyle(0x040c19, 0.9).fillCircle(batteryX, y, scale * 7);

    if (this.driveHp === 0) overlay.lineStyle(2, 0xfff5ac, 1).strokeCircle(x, y, scale * 9);
  }

  private updateWeaponCycle(
    dt: number,
    overlay: Phaser.GameObjects.Graphics,
    x: number,
    muzzleY: number,
    scale: number,
    height: number,
    held: boolean
  ): void {
    const { player, enemyPool, scene } = this.context;
    this.fireCooldownMs -= dt;
    if (this.fireCooldownMs > COMMANDER_TELEGRAPH_MS) return;

    if (!this.lockedAim) {
      if (held || enemyPool.masked || player.phased) return;
      this.lockedAim = { normX: movementFraction(scene.scale, player.x), normY: player.y / height };
      this.fireCooldownMs = COMMANDER_TELEGRAPH_MS;
    }

    const targetX = movementX(scene.scale, this.lockedAim.normX);
    const targetY = this.lockedAim.normY * height;
    overlay.lineStyle(1.5, 0xff8751, 0.7).lineBetween(x, muzzleY, targetX, targetY);
    if (this.fireCooldownMs > 0) return;

    this.lockedAim = undefined;
    this.fireCooldownMs = this.profile.interval * (this.hp < this.maxHp * 0.4 ? 0.78 : 1);
    if (held || player.phased || enemyPool.masked || Math.hypot(targetX - x, targetY - muzzleY) < 85) return;

    const group = enemyPool.getEnemyBulletGroup();
    fireAimedBolt(group, x, muzzleY, targetX, targetY, 345);
    if (this.batteryHp <= 0) return;

    if (this.commanderClass === 'carrier' && this.volleyIndex++ % 2 === 0) {
      enemyPool.spawnEnemy('fighter', x - 22 * scale, muzzleY);
      enemyPool.spawnEnemy('fighter', x + 22 * scale, muzzleY);
    } else {
      const spreadCount = this.commanderClass === 'dreadnought' ? 3 : 1;
      for (let offset = -spreadCount; offset <= spreadCount; offset++) {
        if (offset !== 0) fireAimedBolt(group, x, muzzleY, targetX + offset * 65, targetY, 320);
      }
    }
  }
}

export class CommandWing {
  private flagships: Flagship[] = [];
  private deployed = false;
  private readonly plan: readonly CommanderClass[];

  constructor(
    private readonly context: CommandContext,
    private readonly destroyed?: (x: number, y: number) => void
  ) {
    this.plan = planCommandWing(context.levelManager.currentLevel);
  }

  clear(): void {
    for (const ship of this.flagships) {
      if (ship.sprite.active) ship.sprite.destroy();
    }
    this.flagships.length = 0;
  }

  update(
    dt: number,
    overlay: Phaser.GameObjects.Graphics,
    shots: Bullet[],
    incoming: EnemyBullet[],
    busy: boolean,
    held: boolean
  ): boolean {
    const { levelManager, scene } = this.context;
    const progress = levelManager.progress;

    if (!this.deployed && this.plan.length > 0 && progress >= 0.4 && progress < 0.61 && !busy && !held) {
      this.deployed = true;
      this.flagships = this.plan.map(
        (commanderClass, index) =>
          new Flagship(this.context, commanderClass, this.plan.length === 1 ? 0.5 : index === 0 ? 0.28 : 0.72)
      );
      const warningLabel =
        this.plan.length > 1 ? 'COMMAND FLEET INBOUND' : fleetCatalog.commanders[COMMANDER_FRAME[this.plan[0]]].name;
      createShipLabel(scene, combatWidth(scene.scale) / 2, scene.scale.height * 0.45, warningLabel, '#ffb791', 2200);
      audioManager.playSfx('bossWarning');
    }

    for (const ship of this.flagships) {
      if (!ship.sprite.active) continue;
      ship.update(dt, overlay, shots, incoming, held);
      if (!ship.sprite.active) this.destroyed?.(ship.sprite.x, ship.sprite.y);
    }

    if (this.flagships.length > 0 && this.flagships.every((ship) => !ship.sprite.active || ship.retired)) {
      if (this.context.campaign && this.flagships.some((ship) => ship.retired && ship.sprite.active))
        this.context.calls?.post('farSpear', 6400);
      this.clear();
    }

    return this.flagships.length > 0;
  }
}
