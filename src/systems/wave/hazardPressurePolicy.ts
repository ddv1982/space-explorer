import Phaser from 'phaser';

import type { EnemyType, LevelSectionConfig, ScriptedHazardConfig } from '@/config/LevelsConfig';
import { resolveSectionSpawnRateScale } from '@/systems/sectionIdentity';

import { waveRandom, wormholeRandom } from '../gameplayRandom';

const HAZARD_PRESSURE_DECAY_PER_MS = 1 / 1800;
const HAZARD_PRESSURE_SPAWN_REDUCTION = 0.28;
const HAZARD_PRESSURE_MAX = 2.4;

const HAZARD_BASE_PRESSURE_COST: Record<ScriptedHazardConfig['type'], number> = {
  'ambient-asteroids': 0.35,
  'debris-surge': 0.55,
  minefield: 0.7,
  'nebula-ambush': 0.78,
  'ring-crossfire': 0.85,
  'rock-corridor': 1.05,
  'energy-storm': 0.95,
  'gravity-well': 1.1,
  'solar-flare': 1.0,
  'laser-lattice': 1.0,
  'wormhole-spawn': 0.9,
};

export function isHazardWithinDuration(hazard: ScriptedHazardConfig, sectionElapsedMs: number): boolean {
  if (hazard.durationMs === undefined) {
    return true;
  }

  return sectionElapsedMs <= Math.max(0, hazard.durationMs);
}

export function decayHazardPressure(hazardPressure: number, delta: number): number {
  return Math.max(0, hazardPressure - delta * HAZARD_PRESSURE_DECAY_PER_MS);
}

export function getHazardPressureCost(hazard: ScriptedHazardConfig): number {
  const baseCost = HAZARD_BASE_PRESSURE_COST[hazard.type];
  const intensity = Phaser.Math.Clamp(hazard.intensity ?? 0.5, 0, 1.25);
  return baseCost * Phaser.Math.Linear(0.8, 1.35, intensity);
}

export function canTriggerHazard(hazardPressure: number, hazard: ScriptedHazardConfig): boolean {
  return hazardPressure + getHazardPressureCost(hazard) <= HAZARD_PRESSURE_MAX;
}

export function consumeHazardPressure(hazardPressure: number, hazard: ScriptedHazardConfig): number {
  return Math.min(HAZARD_PRESSURE_MAX, hazardPressure + getHazardPressureCost(hazard));
}

export function getEncounterCountPressureScale(hazardPressure: number): number {
  return Phaser.Math.Clamp(1 - hazardPressure * HAZARD_PRESSURE_SPAWN_REDUCTION, 0.6, 1);
}

export function getEncounterIntervalPressureScale(hazardPressure: number): number {
  return Phaser.Math.Linear(1, 1.45, Phaser.Math.Clamp(hazardPressure / HAZARD_PRESSURE_MAX, 0, 1));
}

export function resolveEncounterRateMultiplier(input: {
  progress: number;
  section: LevelSectionConfig | null;
  sectionProgress: number;
  defaultMultiplier: number;
  deathReliefActive: boolean;
}): number {
  const rampProgress = Phaser.Math.Easing.Cubic.In(Phaser.Math.Clamp(input.progress, 0, 1));
  const intensityMultiplier = Phaser.Math.Linear(1, 1.5, rampProgress);
  const sectionMultiplier = input.section?.spawnRateMultiplier ?? input.defaultMultiplier;
  const sectionArcMultiplier = resolveSectionSpawnRateScale(input.section, input.sectionProgress);
  return sectionMultiplier * intensityMultiplier * sectionArcMultiplier * (input.deathReliefActive ? 0.75 : 1);
}

export function resolveEncounterInterval(rateMultiplier: number, pressure: number): number {
  return (2000 / rateMultiplier) * getEncounterIntervalPressureScale(pressure);
}

export function resolveEncounterCount(
  section: LevelSectionConfig | null,
  fallback: Readonly<{ min: number; max: number }>,
  pressure: number
): number {
  const size = section?.encounterSizeOverride ?? fallback;
  const scale = getEncounterCountPressureScale(pressure);
  const min = Math.max(1, Math.round(size.min * scale));
  return waveRandom.between(min, Math.max(min, Math.round(size.max * scale)));
}

export class HazardCadenceController {
  private pressure = 0;
  private sectionStartedAt = 0;
  private readonly lastTriggered = new Map<string, number>();

  reset(sectionStartedAt = this.sectionStartedAt): void {
    this.pressure = 0;
    this.sectionStartedAt = sectionStartedAt;
    this.lastTriggered.clear();
  }

  decay(delta: number): void {
    this.pressure = decayHazardPressure(this.pressure, delta);
  }

  getPressure(): number {
    return this.pressure;
  }

  tryTrigger(time: number, hazard: ScriptedHazardConfig, key: string): boolean {
    const cadence = hazard.cadenceMs ?? 2000;
    const lastTriggered = this.lastTriggered.get(key) ?? this.sectionStartedAt;
    const sectionElapsedMs = Math.max(0, time - this.sectionStartedAt);

    if (
      !isHazardWithinDuration(hazard, sectionElapsedMs) ||
      time <= lastTriggered + cadence ||
      !canTriggerHazard(this.pressure, hazard)
    ) {
      return false;
    }

    this.lastTriggered.set(key, time);
    this.pressure = consumeHazardPressure(this.pressure, hazard);
    return true;
  }
}

interface PendingWormholePack {
  hazard: ScriptedHazardConfig;
  x: number;
  y: number;
  remainingMs: number;
}

export class WormholePackController {
  private pending: PendingWormholePack[] = [];

  reset(): void {
    this.pending.length = 0;
  }

  schedule(
    hazard: ScriptedHazardConfig,
    viewport: { left: number; right: number; width: number },
    emitTelegraph: (x: number, y: number) => void
  ): void {
    const portalCount = 1 + Math.round(hazard.intensity ?? 0.5);
    for (let index = 0; index < portalCount; index++) {
      const x = wormholeRandom.between(
        Math.round(viewport.left + viewport.width * 0.1),
        Math.round(viewport.right - viewport.width * 0.1)
      );
      const y = wormholeRandom.between(150, 280);
      emitTelegraph(x, y);
      this.pending.push({ hazard, x, y, remainingMs: 600 });
    }
  }

  reframe(scaleX: number, scaleY: number) {
    for (const entry of this.pending) {
      entry.x *= scaleX;
      entry.y *= scaleY;
    }
  }

  update(delta: number, materialize: (hazard: ScriptedHazardConfig, x: number, y: number) => void): void {
    if (this.pending.length === 0) return;
    const elapsed = Math.max(0, delta);
    let writeIndex = 0;
    for (let i = 0; i < this.pending.length; i++) {
      const entry = this.pending[i];
      entry.remainingMs -= elapsed;
      if (entry.remainingMs > 0) {
        this.pending[writeIndex++] = entry;
      } else {
        materialize(entry.hazard, entry.x, entry.y);
      }
    }
    this.pending.length = writeIndex;
  }
}

interface WaveHazardActions {
  spawnAsteroidBurst: (count: number, minSpeed: number, maxSpeed: number, padding?: number) => void;
  spawnMirroredAsteroids: (minSpeed: number, maxSpeed: number) => void;
  spawnEdgeAsteroids: (hazard: ScriptedHazardConfig) => void;
  spawnEncounter: (types: EnemyType[], intensity: number) => void;
  spawnSolarFlare: (intensity: number) => void;
  spawnLaserLattice: (intensity: number) => void;
  spawnWormholePack: (hazard: ScriptedHazardConfig) => void;
}

export function triggerWaveHazard(hazard: ScriptedHazardConfig, actions: WaveHazardActions): void {
  const intensity = hazard.intensity ?? 0.5;
  switch (hazard.type) {
    case 'ambient-asteroids':
    case 'debris-surge':
      actions.spawnAsteroidBurst(2 + Math.round(intensity * 2), 65, 130);
      return;
    case 'minefield':
      actions.spawnAsteroidBurst(2, 40, 70, 30);
      return;
    case 'ring-crossfire':
      actions.spawnMirroredAsteroids(90, 150);
      return;
    case 'rock-corridor':
      actions.spawnEdgeAsteroids(hazard);
      return;
    case 'energy-storm':
      actions.spawnEncounter(['fighter', 'gunship', 'swarm'], intensity);
      return;
    case 'nebula-ambush':
      actions.spawnEncounter(['fighter', 'bomber', 'swarm'], intensity);
      return;
    case 'gravity-well':
      actions.spawnMirroredAsteroids(110, 160);
      actions.spawnEncounter(['fighter', 'gunship'], hazard.intensity ?? 0.75);
      return;
    case 'solar-flare':
      actions.spawnSolarFlare(intensity);
      return;
    case 'laser-lattice':
      actions.spawnLaserLattice(intensity);
      return;
    case 'wormhole-spawn':
      actions.spawnWormholePack(hazard);
  }
}
