import { drawRail } from './markers';
import type { Bullet } from '@/entities/Bullet';
import type { Terrain } from './terrain';
import { VENT_PERIOD_MS, VENT_CHARGE_MS } from './terrainMechanics';
import { near } from './fields';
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
import { PART } from '@/entities/enemies/boss/hull';

const SIDES = [-1, 1] as const;

/** Owns boss hardpoint readouts, boss arena abilities (siphon/rockLaunch), and allied boss-fight escorts. */
export class BossSupportController {
  private readonly modules = new WeakMap<Boss, number>();
  private wing?: Veyra;
  private help?: ReturnType<typeof reinforcements>;
  private launchIn = 2800;
  private cue?: string;
  private linked = false;
  private broken = false;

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

  private drawHardpoints(boss: Boss, ink: Phaser.GameObjects.Graphics): void {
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
      ink.lineStyle(3, 0xfff5ac, 1).lineBetween(boss.x - 10 * k, boss.y + 30 * k, boss.x + 10 * k, boss.y + 30 * k);
    }
    for (const side of SIDES) {
      const health = 1 - (side < 0 ? boss.driveDamage : boss.batteryDamage);
      if ((lost ^ previous) & (side < 0 ? 1 : 2)) {
        effectsManager.createExplosion(boss.x + side * (boss.capital ? 14 : 26) * k, boss.y, boss.capital ? 2 : 1.05);
        if (boss.capital) effectsManager.shedHull(boss, side < 0 ? PART.drive : PART.battery);
      }
      if (health > 0)
        drawRail(
          ink,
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

  private couple(
    boss: Boss,
    ink: Phaser.GameObjects.Graphics,
    { arenaSite: site, arenaElapsed, arenaDisabled }: Pick<Terrain, 'arenaSite' | 'arenaElapsed' | 'arenaDisabled'>,
    shots: readonly Bullet[]
  ) {
    const { terrain } = this.config;
    const { effectsManager, player } = this.s;
    const x = boss.x,
      y = boss.y + 30 * boss.hullScale;
    const spinning = boss.nextPattern === 'spiral';
    if (terrain === 'rotor') {
      boss.rotorAngle = site?.rotation;
      if (arenaDisabled) {
        this.broken = true;
        if (spinning) boss.redirectVolley(null);
        return 'Spirals offline';
      }
    }
    if (!site) return;
    if (terrain === 'vent') {
      // Let the first eruption teach its cadence. The Herald draws from the second.
      const elapsed = arenaElapsed - VENT_PERIOD_MS;
      if (this.broken && elapsed < VENT_PERIOD_MS) return 'Volley stopped';
      if (elapsed < 0 || elapsed >= VENT_CHARGE_MS) return;
      if (!this.linked) {
        this.linked = true;
        boss.redirectVolley(this.config.boss!.phases[0].attacks[1], VENT_CHARGE_MS - elapsed);
      }
      for (const shot of shots) {
        if (!player.isAlive || !shot.active || !near(shot, site, 40) || !shot.registerHit(site)) continue;
        boss.redirectVolley(null);
        this.broken = true;
        effectsManager.createSparkBurst(site.x, site.y);
        return 'Volley stopped';
      }
      const t = elapsed / VENT_CHARGE_MS;
      drawRail(ink, site.x, site.y, x, y, 0xff762e, 0.62, 3);
      drawRail(ink, site.x, site.y, site.x + (x - site.x) * t, site.y + (y - site.y) * t, 0xffef99);
      return 'Shoot vent • stop volley';
    }
    if (terrain === 'rotor') {
      if (spinning) drawRail(ink, site.x, site.y, x, y, 0xffdf9a, 0.65);
      return 'Shoot hub • stop spirals';
    }
    if (terrain === 'lens' && boss.phase >= 3) {
      boss.lens = site;
      if (boss.phase > 3) return;
      if (boss.batteryLost) return 'Outer ring offline';
      if (spinning) drawRail(ink, site.x, site.y, x + 26 * boss.hullScale, y, 0xaaaaff, 0.65);
      return 'Battery → disable gravity';
    }
  }

  update(
    boss: Boss,
    dt: number,
    ships: EnemyBase[],
    incoming: EnemyBullet[],
    observationX: number,
    ink: Phaser.GameObjects.Graphics,
    terrain: Pick<Terrain, 'arenaSite' | 'arenaElapsed' | 'arenaDisabled'>,
    shots: readonly Bullet[]
  ): void {
    const { effectsManager } = this.s;
    // Keep changing orders in the boss bar, clear of the target and approaching shots.
    const cue = boss.phase >= 2 ? this.couple(boss, ink, terrain, shots) : undefined;
    if (this.cue !== cue) {
      this.cue = cue;
      this.s.hud.showBossPhaseAnnouncement(boss.phase, cue);
    }
    this.drawHardpoints(boss, ink);
    if (boss.twin?.active) {
      const other = boss.twin;
      this.drawHardpoints(other, ink);
      const cue = boss.exchangeCue;
      if (cue > 0) {
        // Two travelling lights meet just as the pilots exchange firing patterns.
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
        ink.lineStyle(2, 0x6fffbe, 0.8).lineBetween(ship.x, ship.y, boss.x + 25 * boss.hullScale, boss.y);
        linked = true;
      }
      boss.siphoning = linked;
    }

    if (this.config.bossAbility === 'rockLaunch' && boss.vulnerable && (this.launchIn -= dt) < 600) {
      for (const side of SIDES) {
        if (side < 0 ? boss.driveLost : boss.batteryLost) continue;
        const x = boss.x + side * 30 * boss.hullScale;
        if (this.launchIn > 0) {
          ink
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
