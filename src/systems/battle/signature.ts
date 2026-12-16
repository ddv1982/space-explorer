import { clampFlightX } from '@/utils/flightFrame';
import type Phaser from 'phaser';
import type { ShipHullId } from '@/config/shipHulls';
import type { Boss } from '@/entities/enemies/Boss';
import type { EnemyBase } from '@/entities/enemies/EnemyBase';
import type { EnemyBullet } from '@/entities/EnemyBullet';
import { audioManager } from '../AudioManager';
import { createShipLabel } from '../effects/ephemeralOverlayTweens';
import { damageEnemy } from './actions';
import type { BattlefieldContext } from './contracts';
import { clearShots } from './fields';

const SIGNATURE_DURATION_MS: Record<ShipHullId, number> = {
  vanguard: 1100,
  falcon: 420,
  bastion: 3000,
  spectre: 4000,
  kestrel: 1600,
  tempest: 450,
  leviathan: 8000,
  eclipse: 5000,
  oriole: 1600,
};

type SignatureContext = Pick<
  BattlefieldContext,
  'scene' | 'player' | 'bulletPool' | 'effectsManager' | 'shipSystems'
> & {
  enemyPool: Pick<BattlefieldContext['enemyPool'], 'findNearestEnemyAhead'>;
};

export class Signature {
  private volleyCooldownMs = 0;
  private escorts: Phaser.GameObjects.Image[] = [];
  private chainPoints: { x: number; y: number }[] = [];
  private readonly hullId: ShipHullId;

  constructor(private readonly context: SignatureContext) {
    this.hullId = context.player.hull.id;
  }

  stop(): void {
    this.context.shipSystems.signature.remaining = 0;
    if (this.hullId === 'spectre') this.context.player.phased = false;
    for (const escort of this.escorts) escort.setVisible(false);
    this.chainPoints.length = 0;
  }

  update(
    dt: number,
    activate: boolean,
    ships: EnemyBase[],
    shots: EnemyBullet[],
    boss: Boss | null,
    drawOverlay: () => Phaser.GameObjects.Graphics
  ): void {
    const { scene, player, shipSystems, bulletPool, effectsManager, enemyPool } = this.context;
    const meter = shipSystems.signature;
    const wasActive = meter.remaining > 0;
    meter.advance(dt);
    if (wasActive && meter.remaining === 0) this.stop();

    if (activate && meter.trigger(SIGNATURE_DURATION_MS[this.hullId])) {
      this.volleyCooldownMs = 0;
      audioManager.playSfx('gunSwap');
      createShipLabel(scene, player.x, player.y, player.hull.ability.toUpperCase(), '#8effec', 1300);
      effectsManager.createSurgePulse(player.x, player.y);
      this.triggerImmediateEffect(ships, shots, boss);
    }

    const active = meter.remaining > 0;
    if (this.hullId === 'eclipse' && (active || wasActive)) {
      for (const shot of shots) {
        if (shot.active) shot.setFold(active);
      }
    }
    if (!active) return;

    const { x, y } = player;
    if (this.hullId === 'bastion' || this.hullId === 'eclipse') {
      drawOverlay()
        .lineStyle(2, player.engineTint, 0.8)
        .strokeCircle(x, y, this.hullId === 'bastion' ? 32 : 78);
    }

    if (this.chainPoints.length > 1) {
      const overlay = drawOverlay();
      const alpha = meter.remaining / SIGNATURE_DURATION_MS.tempest;
      for (let i = 1; i < this.chainPoints.length; i++) {
        const from = this.chainPoints[i - 1];
        const to = this.chainPoints[i];
        overlay.lineStyle(3, 0x68edff, alpha).lineBetween(from.x, from.y, to.x, to.y);
      }
    }

    this.volleyCooldownMs -= dt;
    switch (this.hullId) {
      case 'leviathan':
        for (let i = 0; i < 2; i++) {
          const escort = (this.escorts[i] ??= scene.add.image(0, 0, 'helper-ship').setDepth(4.5).setTint(0x87ffcc));
          const escortX = clampFlightX(scene.scale, x + (i === 0 ? -56 : 56), 14);
          escort.setVisible(true).setPosition(escortX, y + 12);
          if (this.volleyCooldownMs <= 0) bulletPool.fire(escortX, y - 6, 0, -590, {}, 'dart');
        }
        if (this.volleyCooldownMs <= 0) this.volleyCooldownMs = 220;
        break;
      case 'kestrel':
        if (this.volleyCooldownMs <= 0) {
          const findTarget = (originX: number, originY: number) => enemyPool.findNearestEnemyAhead(originX, originY);
          bulletPool.fire(x, y - 20, -230, -440, { seekDegreesPerSecond: 230, findTarget }, 'dart');
          bulletPool.fire(x, y - 20, 230, -440, { seekDegreesPerSecond: 230, findTarget }, 'dart');
          this.volleyCooldownMs = 145;
        }
        break;
      case 'oriole':
        if (this.volleyCooldownMs <= 0) {
          for (const lane of [-1, 0, 1]) bulletPool.fire(x + lane * 19, y - 22, 0, -740, { pierce: true }, 'lance');
          this.volleyCooldownMs = 185;
        }
        break;
      case 'vanguard':
        if (this.volleyCooldownMs <= 0) {
          for (let offset = -3; offset <= 3; offset++) {
            bulletPool.fire(x, y - 20, 95 * offset, -660, { pierce: true }, 'lance');
          }
          this.volleyCooldownMs = 235;
        }
        break;
    }
  }

  private triggerImmediateEffect(ships: EnemyBase[], shots: EnemyBullet[], boss: Boss | null): void {
    const { player } = this.context;
    switch (this.hullId) {
      case 'oriole':
        clearShots(shots, player, 135);
        break;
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
        this.chainPoints.length = 0;
        this.chainPoints.push({ x: player.x, y: player.y });
        const candidates = ships.filter(
          (ship) => ship.active && ship.y > 0 && !ship.standingDown && !ship.order?.retreat
        );
        if (boss?.active && boss.vulnerable) candidates.push(boss);
        if (boss?.twin?.active && boss.twin.vulnerable) candidates.push(boss.twin);

        for (let hop = 0; hop < 6 && candidates.length > 0; hop++) {
          const origin = this.chainPoints[hop];
          const distanceToOrigin = (enemy: EnemyBase) => Math.hypot(enemy.x - origin.x, enemy.y - origin.y);
          candidates.sort((a, b) => distanceToOrigin(b) - distanceToOrigin(a));
          const nearest = candidates.pop()!;
          this.chainPoints.push({ x: nearest.x, y: nearest.y });
          damageEnemy(this.context, nearest, player.damage * 3);
        }
        break;
      }
    }
  }
}
