import { activeKit } from './exploration/rewards';
import type { PlayerStateData } from './PlayerState';
import { loadoutPressure, tuneSector } from '../config/pressure';
import { expeditionLevel } from './expedition/encounters';
import { storyFlight, type Voyage } from './expedition/modes';
import { LEVEL_DISTANCE, SCROLL_SPEED } from '../config/constants';
import { getLevelConfig } from '../config/LevelsConfig';
import type { LevelConfig } from '../config/LevelsConfig';

const NOMINAL_FRAMES_PER_SECOND = 60;

export class LevelManager {
  distance: number = 0;
  progress: number = 0;
  currentLevel: number = 1;
  private scrollSpeed: number = SCROLL_SPEED;
  private levelConfig!: LevelConfig;
  private levelDistance: number = LEVEL_DISTANCE;
  private bossSpawned: boolean = false;
  private bossDefeated: boolean = false;

  init(levelNumber: number, voyage?: Voyage, loadout?: PlayerStateData): void {
    this.currentLevel = levelNumber;
    const extra =
      loadout && storyFlight(voyage) ? loadoutPressure(levelNumber, loadout.upgrades, !!activeKit(loadout)) : 0;
    this.levelConfig = tuneSector(expeditionLevel(getLevelConfig(levelNumber), voyage), levelNumber, undefined, extra);
    this.levelDistance = this.levelConfig.levelDistance;
    this.distance = 0;
    this.progress = 0;
    this.bossSpawned = false;
    this.bossDefeated = false;
  }

  update(delta: number): void {
    const elapsedSeconds = Math.max(0, delta) / 1000;
    this.distance += this.scrollSpeed * NOMINAL_FRAMES_PER_SECOND * elapsedSeconds;
    this.progress = this.distance / this.levelDistance;
    if (this.progress >= 1.0 && !this.levelConfig.boss) {
      this.progress = 1.0;
    }
  }

  get travelSeconds(): number {
    return this.distance / (this.scrollSpeed * NOMINAL_FRAMES_PER_SECOND);
  }

  isComplete(): boolean {
    if (this.levelConfig.boss) {
      return this.bossDefeated;
    }
    return this.progress >= 1.0;
  }

  shouldSpawnBoss(): boolean {
    if (!this.levelConfig.boss || this.bossSpawned) return false;
    return this.progress >= this.levelConfig.bossTriggerProgress;
  }

  hasBossSpawned(): boolean {
    return this.bossSpawned;
  }

  markBossSpawned(): void {
    this.bossSpawned = true;
  }

  markBossDefeated(): void {
    this.bossDefeated = true;
    this.progress = 1.0;
  }

  getLevelConfig(): LevelConfig {
    return this.levelConfig;
  }
}
