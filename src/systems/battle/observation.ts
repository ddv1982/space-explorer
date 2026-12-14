import { combatWidth } from '@/utils/flightFrame';
import type { ObservationContext } from './contracts';
import type { Bullet } from '@/entities/Bullet';
import type { Dodger } from '@/entities/enemies/Dodger';
import type { EnemyBase } from '@/entities/enemies/EnemyBase';

/** Squads, rivals and boss launches share the same delayed observation of the pilot. */
export class PilotObservation {
  private samples = 0;
  private edges = 0;
  private forward = 0;
  private distant = 0;
  private turns = 0;
  private heading = 0;
  private seekers = 0;

  // One coarse habit survives a sector. Mixed flying leaves no reliable prediction.
  get pattern() {
    const n = this.samples;
    if (n < 20) return;
    if (this.seekers > n * 0.48) return 'seekers';
    if (this.edges > n * 0.54) return 'edge';
    if (this.forward > n * 0.38) return 'rush';
    if (this.turns > n * 0.1) return 'weave';
    if (this.distant > n * 0.74) return 'range';
  }
  private remaining = 0;
  private readonly trail: number[] = [];
  drift = 0;
  habit = 0;
  constructor(
    public x: number,
    private readonly mirror: boolean
  ) {}
  update(dt: number, sector: ObservationContext, ships: readonly EnemyBase[], shots: readonly Bullet[]) {
    this.remaining -= dt;
    if (this.remaining > 0) return;
    this.remaining = 210;
    const { player, enemyPool, effectsManager } = sector;
    if (player.phased) return;
    if (this.mirror) {
      this.trail.push(player.x);
      if (this.trail.length > 9) this.trail.shift();
    }
    // Remember repeated use of a shoulder. Weaving back through centre erases the bias.
    const side = player.x / combatWidth(sector.scene.scale) - 0.5;
    if (sector.campaign && player.isAlive && !sector.levelManager.hasBossSpawned()) {
      this.samples++;
      if (Math.abs(side) > 0.32) this.edges++;
      const altitude = player.y / sector.scene.scale.height;
      if (altitude < 0.46) this.forward++;
      if (altitude > 0.76) this.distant++;
      if (sector.shipSystems.getGun() === 'seekers') this.seekers++;
      const vx = player.body!.velocity.x;
      if (Math.abs(vx) > 110) {
        if (this.heading * vx < 0) this.turns++;
        this.heading = Math.sign(vx);
      }
    }
    this.habit = this.habit * 0.89 + (Math.abs(side) > 0.22 ? Math.sign(side) * 0.11 : 0);
    this.drift = this.drift * 0.68 + player.body!.velocity.x * 0.32;
    for (const ship of ships) {
      if (!ship.active) continue;
      if (ship.hp < ship.maxHp * 0.55 && ship.y > 0) effectsManager.trailDamagedHull(ship.x, ship.y - 12);
      if (ship.veteran) ship.aimLead = enemyPool.masked ? 0 : Math.max(-92, Math.min(92, this.drift * 0.21));
      if (
        !(ship.veteran && ship.enemyType === 'fighter') &&
        ship.enemyType !== 'dodger' &&
        ship.enemyType !== 'courier' &&
        ship.enemyType !== 'rival'
      )
        continue;
      if (this.mirror && ship.enemyType === 'dodger' && !ship.order) {
        (ship as Dodger).echoX = this.trail[0];
        continue;
      }
      ship.evadeX = 0;
      if (enemyPool.masked) continue;
      for (const b of shots) {
        if (b.active && b.y > ship.y && b.y < ship.y + 190 && Math.abs(b.x - ship.x) < 33) {
          ship.evadeX = b.x > ship.x ? -1 : 1;
          break;
        }
      }
    }
    this.x = enemyPool.decoy?.x ?? player.x;
  }
}
