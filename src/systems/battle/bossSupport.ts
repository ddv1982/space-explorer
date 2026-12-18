import { drawRail } from './markers';
import { combatWidth } from '@/utils/flightFrame';
import type Phaser from 'phaser';
import type { LevelConfig } from '@/config/LevelsConfig';
import type { Asteroid } from '@/entities/Asteroid';
import type { EnemyBullet } from '@/entities/EnemyBullet';
import type { Boss } from '@/entities/enemies/Boss';
import type { EnemyBase } from '@/entities/enemies/EnemyBase';
import { createShipLabel } from '../effects/ephemeralOverlayTweens';
import type { BossSupportContext } from './contracts';
import { reinforcements } from './reinforcements';
import { Veyra } from './Veyra';

const SIDES = [-1, 1] as const;

/** Owns boss hardpoint readouts, boss arena abilities (siphon/rockLaunch), and allied boss-fight escorts. */
export class BossSupportController {
  private readonly modules = new WeakMap<Boss, number>();
  private wing?: Veyra;
  private help?: ReturnType<typeof reinforcements>;
  private launchIn = 2800;

  constructor(
    private readonly s: BossSupportContext,
    private readonly level: number,
    private readonly config: LevelConfig
  ) {}

  standDown(): void {
    this.wing?.standDown();
  }

  depart(): void {
    this.wing?.depart();
  }

  private drawHardpoints(boss: Boss, drawInk: () => Phaser.GameObjects.Graphics): void {
    const { scene, effectsManager } = this.s;
    const k = boss.hullScale;
    const previous = this.modules.get(boss) ?? 0;
    const lost = Number(boss.driveLost) + Number(boss.batteryLost) * 2;
    if (this.level === 3 && !this.modules.has(boss)) {
      this.modules.set(boss, 0);
      createShipLabel(
        scene,
        combatWidth(scene.scale) / 2,
        boss.y + 126,
        '← DRIVE     •     BATTERY →',
        '#fff3c6',
        3200
      );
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
      drawInk()
        .lineStyle(3, 0xfff5ac, 1)
        .lineBetween(boss.x - 10 * k, boss.y + 30 * k, boss.x + 10 * k, boss.y + 30 * k);
    }
    for (const side of SIDES) {
      const health = 1 - (side < 0 ? boss.driveDamage : boss.batteryDamage);
      if ((lost ^ previous) & (side < 0 ? 1 : 2)) effectsManager.createExplosion(boss.x + side * 26 * k, boss.y, 1.05);
      if (health > 0)
        drawRail(
          drawInk(),
          boss.x + side * 17 * k,
          boss.y + 30 * k,
          boss.x + side * (17 + 20 * health) * k,
          boss.y + 30 * k,
          side < 0 ? 0x80eaff : 0xffb079,
          0.95,
          2
        );
    }
  }

  update(
    boss: Boss,
    dt: number,
    ships: EnemyBase[],
    incoming: EnemyBullet[],
    observationX: number,
    drawInk: () => Phaser.GameObjects.Graphics
  ): void {
    const { effectsManager } = this.s;
    this.drawHardpoints(boss, drawInk);
    if (boss.twin?.active) {
      const other = boss.twin;
      this.drawHardpoints(other, drawInk);
      const cue = boss.exchangeCue;
      if (cue > 0) {
        // Two travelling lights meet just as the pilots exchange firing patterns.
        const ink = drawInk();
        const dx = (other.x - boss.x) * cue * 0.5,
          dy = (other.y - boss.y) * cue * 0.5;
        ink.lineStyle(1, 0x93faff, cue * 0.5).lineBetween(boss.x, boss.y, other.x, other.y);
        ink
          .fillStyle(0xd2fcff, cue)
          .fillCircle(boss.x + dx, boss.y + dy, 4)
          .fillCircle(other.x - dx, other.y - dy, 4);
      }
    }

    if (this.config.bossAbility === 'siphon') {
      // A siphon is powered by surviving skiffs. Cut the link by taking either end out.
      let linked = false;
      for (const ship of ships) {
        if (
          !ship.active ||
          ship.enemyType !== 'gunship' ||
          ship.y < 0 ||
          ship.y > this.s.scene.scale.height * 0.6 ||
          boss.batteryLost
        )
          continue;
        drawInk()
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
          drawInk()
            .fillStyle(0xffb03f, 0.87)
            .fillRect(x - 6, boss.y + 22 * boss.hullScale, 12 * (1 - this.launchIn / 600), 3);
          continue;
        }
        const rock = this.s.asteroidGroup.get(x, boss.y + 24 * boss.hullScale) as Asteroid | null;
        rock?.spawn(x, boss.y + 24 * boss.hullScale, 218, {
          velocityX: Math.max(-158, Math.min(158, (observationX - x) * 0.43)),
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
      this.wing.update(dt, boss, ships, incoming);
    }
  }
}
