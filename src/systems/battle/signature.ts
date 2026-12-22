import { fleetCatalog } from '@/config/fleetCatalog';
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

type SignatureContext = Pick<
  BattlefieldContext,
  'scene' | 'player' | 'bulletPool' | 'effectsManager' | 'shipSystems'
> & {
  enemyPool: Pick<BattlefieldContext['enemyPool'], 'findNearestEnemyAhead'>;
};

const LANCE = { pierce: true, signature: true };

/** Width, colour and strength of the glow, then of the core. */
const ARC = [
  [9, 0x3aa8ff, 0.24],
  [2.4, 0xd8f8ff, 1],
] as const;

/** One arc of the chain: a jagged core inside a wide glow. Its shape holds while it fades. */
function fork(
  ink: Phaser.GameObjects.Graphics,
  from: { x: number; y: number },
  to: { x: number; y: number },
  seed: number,
  alpha: number
) {
  const dx = to.x - from.x,
    dy = to.y - from.y;
  const length = Math.max(1, Math.hypot(dx, dy));
  const joints = Math.max(3, Math.round(length / 22));
  for (const [width, colour, strength] of ARC) {
    ink
      .lineStyle(width, colour, alpha * strength)
      .beginPath()
      .moveTo(from.x, from.y);
    for (let i = 1; i < joints; i++) {
      const t = i / joints;
      const kick = ((Math.sin(seed * 12.9 + i * 78.2) * 11) / length) * Math.min(1, 4 * t * (1 - t) + 0.3);
      ink.lineTo(from.x + dx * t - dy * kick, from.y + dy * t + dx * kick);
    }
    ink.lineTo(to.x, to.y).strokePath();
  }
}

export class Signature {
  private volleyCooldownMs = 0;
  private escorts: Phaser.GameObjects.Image[] = [];
  private chainPoints: { x: number; y: number }[] = [];
  private dashFromX = 0;
  private dashFromY = 0;
  private readonly hullId: ShipHullId;
  private readonly durationMs: number;

  constructor(private readonly context: SignatureContext) {
    this.hullId = context.player.hull.id;
    const profile = fleetCatalog.commander[this.hullId];
    this.durationMs = context.player.variant ? profile.commanderMs : profile.standardMs;
  }

  /** Radius in which the ability clears incoming fire. */
  private get reach() {
    const { variant } = this.context.player;
    if (this.hullId === 'bastion') return variant ? 310 : 165;
    if (this.hullId === 'tempest') return 200;
    return this.hullId === 'oriole' ? 135 : 150;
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

    if (activate && meter.trigger(this.durationMs)) {
      this.volleyCooldownMs = 0;
      audioManager.playSfx('gunSwap');
      createShipLabel(scene, player.x, player.y, player.hull.ability.toUpperCase(), '#8effec', 1300);
      this.triggerImmediateEffect(ships, shots, boss);
      effectsManager.createSignature(player.x, player.y, player.engineTint, {
        reach: this.reach,
        from: this.hullId === 'falcon' ? { x: this.dashFromX, y: this.dashFromY } : undefined,
      });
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
      const width = this.hullId === 'bastion' ? 32 : 78;
      const ink = drawOverlay().lineStyle(2, player.engineTint, 0.8);
      for (let side = -1; side <= 1; side += 2) {
        const edge = x + width * side;
        ink.lineBetween(edge - 6 * side, y - 17, edge, y - 9).lineBetween(edge, y - 9, edge, y + 11);
      }
    }

    if (this.chainPoints.length > 1) {
      const overlay = drawOverlay();
      const alpha = meter.remaining / this.durationMs;
      for (let i = 1; i < this.chainPoints.length; i++) {
        const from = this.chainPoints[i - 1];
        const to = this.chainPoints[i];
        fork(overlay, from, to, i, alpha);
      }
    }

    this.volleyCooldownMs -= dt;
    switch (this.hullId) {
      case 'leviathan':
        for (let i = 0; i < 2; i++) {
          const escort = (this.escorts[i] ??= scene.add.image(0, 0, 'helper-ship').setDepth(4.5).setTint(0x87ffcc));
          const spread = player.variant ? 48 : 60 + 22 * Math.sin(meter.remaining * 0.002);
          const escortX = clampFlightX(scene.scale, x, 14 + spread) + (i === 0 ? -spread : spread);
          escort.setVisible(true).setPosition(escortX, Math.min(scene.scale.height - 14, y + 12));
          if (player.variant) clearShots(shots, escort, 38);
          else if (this.volleyCooldownMs <= 0) bulletPool.fire(escortX, y - 6, 0, -590, { signature: true }, 'dart');
        }
        if (this.volleyCooldownMs <= 0) this.volleyCooldownMs = 220;
        break;
      case 'kestrel':
        if (this.volleyCooldownMs <= 0) {
          const findTarget = (originX: number, originY: number) => enemyPool.findNearestEnemyAhead(originX, originY);
          const homing = { signature: true, seekDegreesPerSecond: 230, findTarget };
          bulletPool.fire(x, y - 20, -230, -440, homing, 'dart');
          bulletPool.fire(x, y - 20, 230, -440, homing, 'dart');
          if (player.variant) bulletPool.fire(x, y - 20, 0, -580, homing, 'dart');
          this.volleyCooldownMs = 145;
        }
        break;
      case 'oriole':
        if (this.volleyCooldownMs <= 0) {
          const spread = player.variant ? 2 : 1;
          for (let lane = -spread; lane <= spread; lane++)
            bulletPool.fire(x + lane * (player.variant ? 45 : 19), y - 22, 0, -740, LANCE, 'lance');
          this.volleyCooldownMs = 185;
        }
        break;
      case 'vanguard':
        if (this.volleyCooldownMs <= 0) {
          const width = player.variant ? 1 : 3;
          for (let offset = -width; offset <= width; offset++) {
            bulletPool.fire(
              x,
              y - 20,
              (player.variant ? 38 : 95) * offset + player.body!.velocity.x * 0.18,
              -660,
              LANCE,
              'lance'
            );
          }
          this.volleyCooldownMs = player.variant ? 145 : 235;
        }
        break;
    }
  }

  private triggerImmediateEffect(ships: EnemyBase[], shots: EnemyBullet[], boss: Boss | null): void {
    const { player, bulletPool } = this.context;
    switch (this.hullId) {
      case 'eclipse':
        if (player.variant) clearShots(shots, player, this.reach);
        break;
      case 'oriole':
        clearShots(shots, player, this.reach);
        break;
      case 'falcon': {
        const { x, y } = player;
        this.dashFromX = x;
        this.dashFromY = y;
        player.dash();
        const dx = player.x - x,
          dy = player.y - y;
        const length = dx * dx + dy * dy;
        for (const shot of shots) {
          if (!shot.active) continue;
          const t = length ? Math.min(1, Math.max(0, ((shot.x - x) * dx + (shot.y - y) * dy) / length)) : 0;
          if ((shot.x - x - t * dx) ** 2 + (shot.y - y - t * dy) ** 2 < (player.variant ? 63 : 33) ** 2) shot.kill();
        }
        break;
      }
      case 'bastion':
        player.brace(this.durationMs);
        clearShots(shots, player, this.reach);
        break;
      case 'spectre':
        player.phased = true;
        if (player.variant)
          for (let i = -2; i <= 2; i++) bulletPool.fire(player.x, player.y - 15, 60 * i, -675, LANCE, 'lance');
        break;
      case 'tempest': {
        clearShots(shots, player, this.reach);
        this.chainPoints.length = 0;
        this.chainPoints.push({ x: player.x, y: player.y });
        const candidates = ships.filter(
          (ship) => ship.active && ship.y > 0 && !ship.standingDown && !ship.order?.retreat
        );
        if (boss?.active && boss.vulnerable) candidates.push(boss);
        if (boss?.twin?.active && boss.twin.vulnerable) candidates.push(boss.twin);

        for (let hop = 0; hop < (player.variant ? 3 : 6) && candidates.length > 0; hop++) {
          const origin = this.chainPoints[hop];
          const distanceToOrigin = (enemy: EnemyBase) => Math.hypot(enemy.x - origin.x, enemy.y - origin.y);
          candidates.sort((a, b) => distanceToOrigin(b) - distanceToOrigin(a));
          const nearest = candidates.pop()!;
          this.chainPoints.push({ x: nearest.x, y: nearest.y });
          damageEnemy(this.context, nearest, player.damage * (player.variant ? 5 : 3));
        }
        break;
      }
    }
  }
}
