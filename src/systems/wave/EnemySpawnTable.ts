import Phaser from 'phaser';

import type { AuthoredLaneAnchor, EnemySpawnConfig, EnemyType } from '@/config/LevelsConfig';

import { waveRandom } from '../gameplayRandom';

interface SpawnEntry {
  type: EnemyType;
  cumulativeWeight: number;
}

export class EnemySpawnTable {
  private entries: SpawnEntry[] = [];
  private totalWeight = 0;

  rebuild(enemyEntries: EnemySpawnConfig[]): void {
    let cumulativeWeight = 0;
    this.entries = enemyEntries
      .filter((entry) => entry.weight > 0)
      .map((entry) => {
        cumulativeWeight += entry.weight;
        return { type: entry.type, cumulativeWeight };
      });
    this.totalWeight = cumulativeWeight;
  }

  includes(type: EnemyType): boolean {
    return this.entries.some((entry) => entry.type === type);
  }

  pick(): EnemyType | null {
    if (this.totalWeight <= 0) return null;
    const roll = waveRandom.between(1, this.totalWeight);
    const match = this.entries.find((entry) => roll <= entry.cumulativeWeight);
    return match?.type ?? this.entries[this.entries.length - 1]?.type ?? null;
  }
}

interface EnemySpawnHandlerContext {
  spawnRepeated: (type: EnemyType, count: number, getX: () => number, getY: () => number) => boolean;
  getSpawnX: (anchorX: number, padding: number) => number;
  clampX: (x: number, padding: number) => number;
}

export function createEnemySpawnHandlers(
  context: EnemySpawnHandlerContext
): Record<EnemyType, (anchorX: number) => boolean> {
  const repeated = (type: EnemyType, count: number, anchorX: number, padding: number, minY = -80, maxY = -30) =>
    context.spawnRepeated(
      type,
      count,
      () => context.getSpawnX(anchorX, padding),
      () => waveRandom.between(minY, maxY)
    );

  return {
    scout: (anchorX) => repeated('scout', waveRandom.between(1, 2), anchorX, 50, -100),
    fighter: (anchorX) => repeated('fighter', 1, anchorX, 100),
    bomber: (anchorX) => repeated('bomber', 1, anchorX, 80),
    swarm: (anchorX) => {
      const baseX = context.getSpawnX(anchorX, 100);
      return context.spawnRepeated(
        'swarm',
        waveRandom.between(3, 5),
        () => context.clampX(baseX + waveRandom.between(-60, 60), 50),
        () => waveRandom.between(-120, -30)
      );
    },
    gunship: (anchorX) => repeated('gunship', 1, anchorX, 120),
    diver: (anchorX) => repeated('diver', waveRandom.between(1, 2), anchorX, 60, -100, -40),
    dodger: (anchorX) => repeated('dodger', 1, anchorX, 90),
    sower: (anchorX) => repeated('sower', 1, anchorX, 100),
    lancer: (anchorX) => repeated('lancer', 1, anchorX, 80),
    splitter: (anchorX) => repeated('splitter', waveRandom.between(1, 2), anchorX, 80, -90),
    rival: (anchorX) => repeated('rival', 1, anchorX, 120),
    magpie: (anchorX) => repeated('magpie', 1, anchorX, 80),
    tether: (anchorX) => repeated('tether', 2, anchorX, 90),
    sleeper: (anchorX) => repeated('sleeper', 1, anchorX, 90),
    mirror: (anchorX) => repeated('mirror', 1, anchorX, 110),
    courier: (anchorX) => repeated('courier', 1, anchorX, 60),
    swarmling: (anchorX) => {
      const baseX = context.getSpawnX(anchorX, 60);
      return context.spawnRepeated(
        'swarmling',
        waveRandom.between(2, 3),
        () => context.clampX(baseX + waveRandom.between(-40, 40), 40),
        () => waveRandom.between(-120, -30)
      );
    },
  };
}

export interface HorizontalRange {
  min: number;
  max: number;
}

export function getEncounterHorizontalRange(viewportWidth: number, padding: number): HorizontalRange {
  const effectivePadding = Math.min(padding, viewportWidth / 2);
  return { min: effectivePadding, max: Math.max(effectivePadding, viewportWidth - effectivePadding) };
}

export function clampEncounterX(viewportWidth: number, x: number, padding: number): number {
  const { min, max } = getEncounterHorizontalRange(viewportWidth, padding);
  return Phaser.Math.Clamp(x, min, max);
}

export function getLaneAnchorX(viewportWidth: number, lane: AuthoredLaneAnchor, padding: number): number {
  const { min, max } = getEncounterHorizontalRange(viewportWidth, padding);
  if (lane === 'left') return min;
  if (lane === 'right') return max;
  return (min + max) / 2;
}

/** The same anchor in a sector that is mirrored left to right. */
export function mirrorLaneAnchor(lane: AuthoredLaneAnchor): AuthoredLaneAnchor {
  return lane === 'left' ? 'right' : lane === 'right' ? 'left' : lane;
}
