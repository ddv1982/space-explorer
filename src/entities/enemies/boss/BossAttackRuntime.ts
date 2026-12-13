import Phaser from 'phaser';

import type { EnemyType } from '@/config/LevelsConfig';
import { EnemyBullet } from '@/entities/EnemyBullet';
import { Player } from '@/entities/Player';
import { getViewportBounds } from '@/utils/layout';
import type { BossBeamShot } from './volleys';

export type BossSummonHandler = (type: EnemyType, x: number, y: number) => void;
export type BossBeamLauncher = (beam: BossBeamShot) => void;

export class BossAttackRuntime {
  private bulletGroup: Phaser.Physics.Arcade.Group | null = null;
  private summonHandler: BossSummonHandler | null = null;
  private beamLauncher: BossBeamLauncher | null = null;
  private player: Player | null = null;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly boss: { x: number; y: number; hullScale: number }
  ) {}

  setBulletGroup(group: Phaser.Physics.Arcade.Group): void {
    this.bulletGroup = group;
  }

  setSummonHandler(handler: BossSummonHandler): void {
    this.summonHandler = handler;
  }

  setBeamLauncher(launcher: BossBeamLauncher): void {
    this.beamLauncher = launcher;
  }

  launchBeam(beam: BossBeamShot): void {
    this.beamLauncher?.(beam);
  }

  setPlayer(player: Player | null): void {
    this.player = player;
  }

  hasBulletGroup(): boolean {
    return Boolean(this.bulletGroup);
  }

  fireBullet(x: number, y: number, velocityX: number, velocityY: number, look: 'barb' | 'aimed'): void {
    if (!this.bulletGroup) return;
    const bullet =
      (this.bulletGroup.getFirstDead(false) as EnemyBullet | null) ??
      (this.bulletGroup.get(x, y) as EnemyBullet | null);
    bullet?.fire(x, y, look, velocityX, velocityY);
  }

  summonEscorts(types: readonly EnemyType[]): void {
    if (!this.summonHandler) return;
    const { boss } = this;
    const viewport = getViewportBounds(this.scene);
    const padding = Math.min(50, viewport.width / 2);
    const minX = viewport.left + padding;
    const maxX = Math.max(minX, viewport.right - padding);

    types.forEach((type, index) => {
      const offset = (index === 0 ? -30 : 30) * boss.hullScale;
      this.summonHandler?.(type, Phaser.Math.Clamp(boss.x + offset, minX, maxX), boss.y + 24 * boss.hullScale);
    });
  }

  getPlayer(): Player | null {
    if (this.player?.scene === this.scene && this.player.active) return this.player;
    const match = this.scene.children.list.find((child) => child instanceof Player && child.active);
    this.player = (match as Player | undefined) ?? null;
    return this.player;
  }

  getPlayerAimAngle(exitY: number, leadSeconds = 0): number {
    const { boss } = this;
    const player = this.getPlayer();
    if (!player) return 90;
    const lead = Phaser.Math.Clamp((player.body?.velocity.x ?? 0) * leadSeconds, -76, 76);
    return Phaser.Math.RadToDeg(Phaser.Math.Angle.Between(boss.x, exitY, player.x + lead, player.y));
  }
}
