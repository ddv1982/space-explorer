import Phaser from 'phaser';

import type { Boss } from '../Boss';
import type { combatTactics } from '@/config/gameplayDifficulty';
import type { BossAttackConfig, BossShotPattern, EnemyType } from '@/config/LevelsConfig';
import { EnemyBullet } from '@/entities/EnemyBullet';
import { Player } from '@/entities/Player';
import { getCombatBounds, getMovementBounds } from '@/utils/layout';
import { fireAt, fireBossPattern, type BossBeamShot } from './volleys';

export type BossSummonHandler = (type: EnemyType, x: number, y: number) => void;
export type BossBeamLauncher = (beam: BossBeamShot) => void;

/** A queued shot of an aimed burst, due at a time on the boss's gameplay clock. */
interface QueuedShot {
  at: number;
  speed: number;
  originY: number;
}

interface VolleyState {
  time: number;
  moveDir: number;
  volley: number;
  tactics: ReturnType<typeof combatTactics>;
  finalPhase: boolean;
}

export class BossAttackRuntime {
  private salvoIndex = 0;
  private readonly patternUses = new Map<BossShotPattern | string, number>();
  private readonly queuedShots: QueuedShot[] = [];

  private bulletGroup: Phaser.Physics.Arcade.Group | null = null;
  private summonHandler: BossSummonHandler | null = null;
  private beamLauncher: BossBeamLauncher | null = null;
  private player: Player | null = null;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly boss: Pick<
      Boss,
      'x' | 'y' | 'muzzleY' | 'hullScale' | 'batteryLost' | 'driveLost' | 'twin' | 'rotorAngle' | 'lens'
    >
  ) {}

  reset() {
    this.salvoIndex = 0;
    this.patternUses.clear();
    this.cancelBurst();
  }

  cancelBurst() {
    this.queuedShots.length = 0;
  }

  setBulletGroup(group: Phaser.Physics.Arcade.Group): void {
    this.bulletGroup = group;
  }

  setSummonHandler(handler: BossSummonHandler): void {
    this.summonHandler = handler;
  }

  setBeamLauncher(launcher: BossBeamLauncher): void {
    this.beamLauncher = launcher;
  }

  setPlayer(player: Player | null): void {
    this.player = player;
  }

  hasBulletGroup(): boolean {
    return Boolean(this.bulletGroup);
  }

  private fireBullet(
    x: number,
    y: number,
    velocityX: number,
    velocityY: number,
    look: 'barb' | 'aimed',
    lens?: { x: number }
  ): void {
    if (!this.bulletGroup) return;
    const bullet =
      (this.bulletGroup.getFirstDead(false) as EnemyBullet | null) ??
      (this.bulletGroup.get(x, y) as EnemyBullet | null);
    bullet?.fire(x, y, look, velocityX, velocityY);
    if (bullet && lens) bullet.pullToward(lens.x);
  }

  private summonEscorts(types: readonly EnemyType[]): void {
    if (!this.summonHandler) return;
    const { boss } = this;
    const viewport = getCombatBounds(this.scene);
    const padding = Math.min(50, viewport.width / 2);
    const minX = viewport.left + padding;
    const maxX = Math.max(minX, viewport.right - padding);

    types.forEach((type, index) => {
      const offset = (index === 0 ? -30 : 30) * boss.hullScale;
      this.summonHandler?.(type, Phaser.Math.Clamp(boss.x + offset, minX, maxX), boss.muzzleY(24));
    });
  }

  getPlayer(): Player | null {
    if (this.player?.scene !== this.scene || !this.player.active) {
      this.player =
        this.scene.children.list.find((child): child is Player => child instanceof Player && child.active) ?? null;
    }
    // Keep the cached hull so the cloak never forces a per-frame scene scan.
    return this.player?.phased ? null : this.player;
  }

  private getPlayerAimAngle(exitY: number, leadSeconds = 0): number {
    const { boss } = this;
    const player = this.getPlayer();
    if (!player) return 90;
    const lead = Phaser.Math.Clamp((player.body?.velocity.x ?? 0) * leadSeconds, -76, 76);
    return Phaser.Math.RadToDeg(Phaser.Math.Angle.Between(boss.x, exitY, player.x + lead, player.y));
  }

  fireVolley(attack: BossAttackConfig, { time, moveDir, volley, tactics, finalPhase }: VolleyState) {
    const { boss } = this;
    const viewport = getMovementBounds(this.scene);
    // Replace a scheduled attack only. Keep the warning, wall openings and twin rotations intact.
    const counter = tactics.crossfireShots > 0 && boss.batteryLost;
    const exposed = boss.driveLost && finalPhase;
    const finalBurst =
      exposed && volley % 3 === 1 && !boss.twin && !attack.volley.some((p) => p.kind === 'wall' || p.kind === 'beam');
    if (counter && (finalBurst || attack.volley.every((p) => p.kind === 'summon'))) {
      this.crossfire(tactics);
      return;
    }
    let countered = false;
    for (let pattern of attack.volley) {
      const spiral = pattern.kind === 'spiral';
      if (pattern.kind === 'spiral' && boss.lens && boss.batteryLost) pattern = { ...pattern, mirrored: false };
      if (pattern.kind === 'arc' && pattern.originsX && (boss.driveLost || boss.batteryLost)) {
        const arms = pattern.originsX.filter((x) => x === 0 || (x < 0 ? !boss.driveLost : !boss.batteryLost));
        if (!arms.length) {
          if (counter && !countered) {
            this.crossfire(tactics);
            countered = true;
          }
          continue;
        }
        pattern = { ...pattern, originsX: arms };
      }
      let uses = 0;
      if (pattern.kind === 'wall') {
        const key = pattern.cycle ?? pattern;
        uses = this.patternUses.get(key) ?? 0;
        this.patternUses.set(key, uses + 1);
      }
      const look = pattern.kind === 'aimedBurst' || pattern.kind === 'aimedArc' ? 'aimed' : 'barb';
      fireBossPattern(pattern, {
        x: boss.x,
        muzzleY: (offset) => boss.muzzleY(offset),
        scale: boss.hullScale,
        moveDir,
        volley,
        time,
        patternUses: uses,
        rotorAngle: boss.rotorAngle,
        viewport: { left: viewport.left, width: viewport.width },
        fireBullet: (x, y, velocityX, velocityY) => {
          if (this.canFire())
            this.fireBullet(x, y, velocityX, velocityY, look, spiral && !boss.batteryLost ? boss.lens : undefined);
        },
        getPlayerAimAngle: (exitY) => this.getPlayerAimAngle(exitY, tactics.leadSeconds),
        summonEscorts: (types) => {
          if (!boss.batteryLost) this.summonEscorts(types);
        },
        launchBeam: (beam) => this.beamLauncher?.(beam),
        queueAimedShot: (delayMs, speed, originY) => this.queuedShots.push({ at: time + delayMs, speed, originY }),
      });
    }
  }

  private crossfire({ crossfireShots, leadSeconds }: VolleyState['tactics']) {
    const { boss } = this;
    // Two crossing groups leave a seam around the predicted heading.
    const exitY = boss.muzzleY(24);
    const angle = this.getPlayerAimAngle(exitY, leadSeconds);
    for (const side of [-1, 1]) {
      for (let i = 0; i < crossfireShots; i++) {
        fireAt(
          (x, y, vx, vy) => this.fireBullet(x, y, vx, vy, 'aimed'),
          boss.x + side * 26 * boss.hullScale,
          exitY,
          angle + side * (9 + i * 10),
          1.08
        );
      }
    }
  }

  private canFire() {
    return !this.boss.batteryLost || ++this.salvoIndex % 3 !== 0;
  }

  fireQueuedShots(time: number): void {
    if (this.queuedShots.length === 0) return;
    const { boss } = this;
    let pending = 0;
    for (const shot of this.queuedShots) {
      if (shot.at > time) {
        this.queuedShots[pending++] = shot;
        continue;
      }
      if (!this.canFire()) continue;
      const exitY = boss.muzzleY(shot.originY);
      fireAt(
        (x, y, velocityX, velocityY) => this.fireBullet(x, y, velocityX, velocityY, 'aimed'),
        boss.x,
        exitY,
        this.getPlayerAimAngle(exitY),
        shot.speed
      );
    }
    this.queuedShots.length = pending;
  }
}
