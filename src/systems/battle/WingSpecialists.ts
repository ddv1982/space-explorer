import type Phaser from 'phaser';
import type { Mine } from '@/entities/Mine';
import type { EnemyBase } from '@/entities/enemies/EnemyBase';
import type { FormationContext } from './contracts';
import type { Member } from './orders';
import { near } from './fields';
import { combatWidth } from '@/utils/flightFrame';
import { createShipLabel } from '../effects/ephemeralOverlayTweens';

export class WingSpecialists {
  private minesAt = 0;
  private tether = 0;
  private attachedAt = 0;
  private flareSide = 1;
  private flare?: Phaser.GameObjects.Image;
  constructor(private s: FormationContext) {}
  reset() {
    this.tether = 0;
    this.minesAt = 2100;
  }
  countermeasures(age: number, command: EnemyBase | null, disrupted: boolean) {
    const { director, scene, enemyPool } = this.s;
    if (!command || command.y < 0 || disrupted || director.pattern !== 'seekers' || age < 2600 || age >= 4100) {
      this.flare?.setVisible(false);
      enemyPool.seekerDecoy = undefined;
      return;
    }
    const t = (age - 2600) / 1500;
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

  update(m: Member, age: number, dt: number, width: number, broken: boolean, ink: Phaser.GameObjects.Graphics) {
    const { ship, order } = m;
    const { enemyPool } = this.s;
    if (order.special === 'architect' && age >= this.minesAt) {
      this.minesAt += 3200;
      const group = enemyPool.getMineGroup();
      for (const offset of [-64, 0, 64]) {
        const mx = ship.x + offset;
        if (mx < 20 || mx > width - 20 || group.countActive(true) >= 6) continue;
        const mine = group.get(mx, ship.y) as Mine | null;
        mine?.launch(mx, ship.y + 24);
      }
    }
    if (order.special === 'parasite') this.parasite(m, age, dt, broken, ink);
  }
  private parasite(m: Member, age: number, dt: number, broken: boolean, ink: Phaser.GameObjects.Graphics) {
    const { player, shipSystems, scene } = this.s;
    const { ship, order } = m;
    const vx = player.body!.velocity.x;
    if (!player.phased && !this.tether && player.y > 105 && ship.y > 0 && near(ship, player, 110)) {
      this.tether = Math.abs(vx) > 35 ? Math.sign(vx) : ship.x > player.x ? 1 : -1;
      this.attachedAt = age;
      createShipLabel(scene, player.x, player.y, this.tether > 0 ? 'BREAK LEFT' : 'BREAK RIGHT', '#ffd091');
    }
    if (!this.tether) return;
    if (
      vx * this.tether < -70 ||
      age - this.attachedAt > 1650 ||
      player.phased ||
      player.y < 95 ||
      !player.isAlive ||
      broken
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
}
