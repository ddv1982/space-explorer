import { approachScale } from '@/utils/flightFrame';
import { asteroidRandom } from '../gameplayRandom';
import Phaser from 'phaser';
import type { Asteroid, AsteroidSpawnConfig } from '../../entities/Asteroid';
import type { LevelConfig, LevelSectionConfig, ScriptedHazardConfig } from '../../config/LevelsConfig';
import { getCombatBounds, getMovementBounds } from '../../utils/layout';

const ASTEROID_SPAWN_Y = -50;
/** Ambient rocks reach right up to the screen edges, so hugging a wall is not a safe spot. */
const EDGE_PADDING = 20;
/** Corridor rocks are 75–101 px wide; 64 px spacing leaves no ship-sized hole in a wall. */
const CORRIDOR_ROCK_SPACING = 64;
/** Height fraction at which a ring-crossfire pair crosses: the ship's flying row. */
const CROSSFIRE_MEET_HEIGHT = 0.75;

export class WaveAsteroidSpawner {
  private corridorGapCenter: number;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly asteroidGroup: Phaser.Physics.Arcade.Group,
    /** Loose rock takes the colour of the world it came from. */
    private readonly stone?: number
  ) {
    this.corridorGapCenter = getCombatBounds(scene).centerX;
  }

  spawnAsteroids(
    time: number,
    activeSection: LevelSectionConfig | null,
    levelConfig: LevelConfig,
    lastAsteroidSpawn: number
  ): number {
    const interval = activeSection?.asteroidInterval ?? levelConfig.asteroidInterval;
    if (time <= lastAsteroidSpawn + interval) {
      return lastAsteroidSpawn;
    }

    this.spawnSingleAsteroid(this.getRandomX(EDGE_PADDING), asteroidRandom.between(60, 120));
    return time;
  }

  spawnAsteroidBurst(count: number, minSpeed: number, maxSpeed: number, edgePadding: number = EDGE_PADDING): void {
    for (let i = 0; i < count; i++) {
      this.spawnSingleAsteroid(this.getRandomX(edgePadding), asteroidRandom.between(minSpeed, maxSpeed));
    }
  }

  /** A mirrored pair that angles inward and crosses in the ship's flying row. */
  spawnMirroredAsteroids(leftSpeed: number, rightSpeed: number): void {
    const { min, max } = this.getHorizontalRange(70);
    const leftX = asteroidRandom.between(min, Math.min(max, min + 80));
    const { centerX, height } = getCombatBounds(this.scene);
    const rightX = 2 * centerX - leftX;
    // On short screens 75% can be the exact spawn point. Keep the
    // intersection at least 70px ahead of that row, as on desktop.
    const fallDistance = Math.max(0, Math.min(height * CROSSFIRE_MEET_HEIGHT, height - 150)) - ASTEROID_SPAWN_Y;

    this.spawnSingleAsteroid(leftX, leftSpeed, { velocityX: ((centerX - leftX) * leftSpeed) / fallDistance });
    this.spawnSingleAsteroid(rightX, rightSpeed, { velocityX: ((centerX - rightX) * rightSpeed) / fallDistance });
  }

  spawnEdgeAsteroids(hazard: ScriptedHazardConfig): void {
    const corridorWidth = Phaser.Math.Clamp(hazard.corridorWidth ?? 190, 150, 240);
    const laneCount = Phaser.Math.Clamp(hazard.laneCount ?? 2, 1, 3);
    const { width: viewportWidth, centerX: viewportCenterX } = getCombatBounds(this.scene);
    const sidePadding = Math.min(170, viewportWidth / 2);

    this.corridorGapCenter = Phaser.Math.Clamp(
      this.corridorGapCenter + asteroidRandom.between(-28, 28),
      sidePadding,
      Math.max(sidePadding, viewportWidth - sidePadding)
    );

    const gapCenter = this.corridorGapCenter;
    const leftEdge = Phaser.Math.Clamp(gapCenter - corridorWidth / 2, 70, viewportCenterX - 40);
    const rightEdge = Phaser.Math.Clamp(gapCenter + corridorWidth / 2, viewportCenterX + 40, viewportWidth - 70);
    const collisionDamage = hazard.damage ?? 1;
    const baseConfig: AsteroidSpawnConfig = {
      collisionDamage,
      destroyOnPlayerImpact: false,
      indestructible: hazard.coverIndestructible ?? hazard.coverHp === undefined,
      blocksEnemyProjectiles: hazard.blocksEnemyProjectiles ?? false,
      hp: hazard.coverHp,
      scoreValue: 0,
      tint: hazard.blocksEnemyProjectiles ? 0xffc48a : 0xb68b69,
      depth: 3,
      scaleRange: { min: 1.7, max: 2.3 },
      angularVelocityRange: { min: -0.9, max: 0.9 },
    };

    // Each wall runs from the corridor edge all the way to the screen edge.
    const { left: viewportLeft, right: viewportRight } = getMovementBounds(this.scene);
    const leftCount = Math.max(laneCount, Math.ceil((leftEdge - viewportLeft) / CORRIDOR_ROCK_SPACING));
    const rightCount = Math.max(laneCount, Math.ceil((viewportRight - rightEdge) / CORRIDOR_ROCK_SPACING));

    for (let lane = 0; lane < leftCount; lane++) {
      const laneOffset = 30 + lane * CORRIDOR_ROCK_SPACING;
      this.spawnSingleAsteroid(leftEdge - laneOffset - asteroidRandom.between(0, 8), asteroidRandom.between(110, 155), {
        ...baseConfig,
        velocityX: asteroidRandom.between(-12, 6),
      });
    }
    for (let lane = 0; lane < rightCount; lane++) {
      const laneOffset = 30 + lane * CORRIDOR_ROCK_SPACING;
      this.spawnSingleAsteroid(
        rightEdge + laneOffset + asteroidRandom.between(0, 8),
        asteroidRandom.between(115, 160),
        {
          ...baseConfig,
          velocityX: asteroidRandom.between(-6, 12),
        }
      );
    }
  }

  private spawnSingleAsteroid(spawnX: number, speed: number, config: AsteroidSpawnConfig = {}): void {
    const asteroid = this.acquireAsteroid(spawnX, ASTEROID_SPAWN_Y);
    const scale = approachScale(this.scene.scale.getViewPort().height);
    if (config.velocityX) config.velocityX *= scale;
    asteroid?.spawn(spawnX, ASTEROID_SPAWN_Y, speed * scale, { tint: this.stone, ...config });
  }

  private acquireAsteroid(x: number, y: number): Asteroid | null {
    const existing = this.asteroidGroup.getFirstDead(false) as Asteroid | null;
    if (existing) {
      return existing;
    }

    return this.asteroidGroup.get(x, y) as Asteroid | null;
  }

  private getRandomX(padding: number): number {
    const { min, max } = this.getHorizontalRange(padding);
    return asteroidRandom.between(min, max);
  }

  private getHorizontalRange(padding: number): { min: number; max: number } {
    const { left, right, width } = getMovementBounds(this.scene);
    const effectivePadding = Math.min(padding, width / 2);
    return { min: left + effectivePadding, max: right - effectivePadding };
  }
}
