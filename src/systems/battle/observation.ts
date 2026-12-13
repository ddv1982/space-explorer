import type { Sector } from '@/scenes/gameScene/gameplaySession';
import type { Bullet } from '@/entities/Bullet';
import type { Dodger } from '@/entities/enemies/Dodger';
import type { EnemyBase } from '@/entities/enemies/EnemyBase';

/** Squads, rivals and boss launches share the same delayed observation of the pilot. */
export class PilotObservation {
  private remaining = 0;
  private readonly trail: number[] = [];
  drift = 0;
  habit = 0;
  constructor(
    public x: number,
    private readonly mirror: boolean
  ) {}
  update(dt: number, sector: Sector, ships: readonly EnemyBase[], shots: readonly Bullet[]) {
    this.remaining -= dt;
    if (this.remaining > 0) return;
    this.remaining = 210;
    const { player, enemyPool, effectsManager } = sector;
    if (this.mirror) {
      this.trail.push(player.x);
      if (this.trail.length > 9) this.trail.shift();
    }
    // Remember repeated use of a shoulder. Weaving back through centre erases the bias.
    const side = player.x / sector.scene.scale.width - 0.5;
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
