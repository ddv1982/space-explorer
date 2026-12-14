import { combatWidth } from '@/utils/flightFrame';
import type Phaser from 'phaser';
import type { EnemyBase } from '@/entities/enemies/EnemyBase';
import { TRUCE_WINDOW, type Rival } from '@/entities/enemies/Rival';
import type { DuelContext } from './contracts';
import { neonLabelStyle } from '@/ui/neonTheme';
import { createShipLabel } from '../effects/ephemeralOverlayTweens';
import type { PilotObservation } from './observation';

/** Only the last rival can offer terms. The prompt follows the same clock as the offer. */
export class Duel {
  private offerTime = 0;
  private clearTime = 0;
  private prompt?: Phaser.GameObjects.Text;
  constructor(private readonly s: DuelContext) {}
  reset() {
    this.offerTime = this.clearTime = 0;
    this.prompt?.setVisible(false);
  }
  update(dt: number, ships: EnemyBase[], observation: PilotObservation, ink: Phaser.GameObjects.Graphics) {
    const { scene, player, director } = this.s;
    let last: Rival | undefined;
    let count = 0;
    for (const ship of ships) {
      if (!ship.active || ship.enemyType !== 'rival') continue;
      count++;
      last = ship as Rival;
      ship.order ??= { role: 'lead', side: 1 };
      if (director.priorDuel) {
        ship.order.destination =
          observation.x + Math.min(74, Math.max(-74, observation.drift * 0.21 + observation.habit * 48));
        ink.lineStyle(2, 0xff9756, 0.98).lineBetween(ship.x + 7, ship.y - 11, ship.x + 15, ship.y + 2);
      }
    }
    if (!last || count !== 1 || !director.canSpare || last.hp > last.maxHp * 0.35 || this.offerTime >= TRUCE_WINDOW) {
      this.prompt?.setVisible(false);
      return;
    }
    this.prompt ??= scene.add
      .text(0, 0, 'FLY WIDE TO SPARE VEYRA', neonLabelStyle(15, '#ffdfab', 0.6))
      .setOrigin(0.5)
      .setStroke('#020718', 5)
      .setDepth(3);
    this.prompt.setPosition(combatWidth(scene.scale) / 2, scene.scale.height * 0.44).setVisible(true);
    this.offerTime += dt;
    last.truceRemaining = Math.max(0, TRUCE_WINDOW - this.offerTime);
    this.clearTime =
      player.isAlive && Math.abs(player.x - last.x) > Math.min(190, combatWidth(scene.scale) * 0.24)
        ? this.clearTime + dt
        : 0;
    const left = last.x - 30,
      y = last.y + 32;
    ink
      .lineStyle(3, 0xffd485, 1)
      .lineBetween(left, y, left + (60 * last.truceRemaining) / TRUCE_WINDOW, y)
      .lineStyle(3, 0x93ffdc, 1)
      .lineBetween(left, y + 5, left + 60 * Math.min(1, this.clearTime / 1200), y + 5);
    if (this.clearTime >= 1200) {
      this.reset();
      director.spareRival();
      createShipLabel(scene, last.x, last.y, 'TRUCE • I WILL REMEMBER', '#97ffe7');
      last.despawn();
    }
  }
}
