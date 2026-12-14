import type Phaser from 'phaser';
import type { EnemyBullet } from '@/entities/EnemyBullet';
import type { EnemyBase } from '@/entities/enemies/EnemyBase';
import type { Boss } from '@/entities/enemies/Boss';
import type { ShipHullId } from '@/config/shipHulls';
import type { BattlefieldContext } from './contracts';
import { clearShots } from './fields';
import { damageEnemy } from './actions';
import { createShipLabel } from '../effects/ephemeralOverlayTweens';
import { audioManager } from '../AudioManager';

const duration: Record<ShipHullId, number> = {
  vanguard: 1100,
  falcon: 420,
  bastion: 3000,
  spectre: 4000,
  kestrel: 1600,
  tempest: 450,
  leviathan: 8000,
  eclipse: 5000,
};
type Context = Pick<BattlefieldContext, 'scene' | 'player' | 'bulletPool' | 'effectsManager' | 'shipSystems'> & {
  enemyPool: Pick<BattlefieldContext['enemyPool'], 'findNearestEnemyAhead'>;
};
export class Signature {
  private volley = 0;
  private escorts: Phaser.GameObjects.Image[] = [];
  private arcs: { x: number; y: number }[] = [];
  private readonly id: ShipHullId;
  constructor(private readonly s: Context) {
    this.id = s.player.hull.id;
  }
  stop() {
    this.s.shipSystems.signature.remaining = 0;
    if (this.id === 'spectre') this.s.player.phased = false;
    for (const ship of this.escorts) ship.setVisible(false);
    this.arcs.length = 0;
  }
  update(
    dt: number,
    fire: boolean,
    ships: EnemyBase[],
    shots: EnemyBullet[],
    boss: Boss | null,
    ink: Phaser.GameObjects.Graphics
  ) {
    const { scene, player, shipSystems, bulletPool, effectsManager, enemyPool } = this.s;
    const meter = shipSystems.signature;
    const wasActive = meter.remaining > 0;
    meter.advance(dt);
    if (wasActive && !meter.remaining) this.stop();
    if (fire && meter.trigger(duration[this.id])) {
      this.volley = 0;
      audioManager.playSfx('gunSwap');
      createShipLabel(scene, player.x, player.y, player.hull.ability.toUpperCase(), '#8effec', 1300);
      effectsManager.createSurgePulse(player.x, player.y);
      switch (this.id) {
        case 'falcon':
          player.dash();
          break;
        case 'bastion':
          player.brace();
          clearShots(shots, player, 165);
          break;
        case 'spectre':
          player.phased = true;
          break;
        case 'tempest': {
          clearShots(shots, player, 200);
          this.arcs.push({ x: player.x, y: player.y });
          const targets = ships.filter(
            (ship) => ship.active && ship.y > 0 && !ship.standingDown && !ship.order?.retreat
          );
          if (boss?.active && boss.vulnerable) targets.push(boss);
          if (boss?.twin?.active && boss.twin.vulnerable) targets.push(boss.twin);
          for (let i = 0; i < 6 && targets.length; i++) {
            const start = this.arcs[i];
            const distance = (s: EnemyBase) => Math.hypot(s.x - start.x, s.y - start.y);
            targets.sort((a, b) => distance(b) - distance(a));
            const target = targets.pop()!;
            this.arcs.push({ x: target.x, y: target.y });
            damageEnemy(this.s, target, player.damage * 3);
          }
          break;
        }
      }
    }
    const active = meter.remaining > 0;
    if (this.id === 'eclipse' && (active || wasActive)) for (const shot of shots) if (shot.active) shot.setFold(active);
    if (!active) return;
    const { x, y } = player;
    if (this.id === 'bastion' || this.id === 'eclipse')
      ink.lineStyle(2, player.engineTint, 0.8).strokeCircle(x, y, this.id === 'bastion' ? 32 : 78);
    for (let i = 1; i < this.arcs.length; i++) {
      const a = this.arcs[i - 1],
        b = this.arcs[i];
      ink.lineStyle(3, 0x68edff, meter.remaining / 450).lineBetween(a.x, a.y, b.x, b.y);
    }
    this.volley -= dt;
    switch (this.id) {
      case 'leviathan':
        for (let i = 0; i < 2; i++) {
          const ship = (this.escorts[i] ??= scene.add.image(0, 0, 'helper-ship').setDepth(4.5).setTint(0x87ffcc));
          const sx = Math.max(14, Math.min(scene.scale.width - 14, x + (i ? 56 : -56)));
          ship.setVisible(true).setPosition(sx, y + 12);
          if (this.volley <= 0) bulletPool.fire(sx, y - 6, 0, -590, {}, 'dart');
        }
        if (this.volley <= 0) this.volley = 220;
        break;
      case 'kestrel':
        if (this.volley <= 0) {
          for (const side of [-1, 1])
            bulletPool.fire(
              x,
              y - 20,
              side * 230,
              -440,
              { seekDegreesPerSecond: 230, findTarget: (x, y) => enemyPool.findNearestEnemyAhead(x, y) },
              'dart'
            );
          this.volley = 145;
        }
        break;
      case 'vanguard':
        if (this.volley <= 0) {
          for (let i = -3; i <= 3; i++) bulletPool.fire(x, y - 20, 95 * i, -660, { pierce: true }, 'lance');
          this.volley = 235;
        }
        break;
    }
  }
}
