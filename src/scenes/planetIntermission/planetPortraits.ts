import type Phaser from 'phaser';
import type { FlightPath } from '../../config/flightPaths';

import { getTotalLevels } from '../../config/LevelsConfig';

// Shared by the menu, flight and refit views. Regenerate with bun scripts/renderWorlds.ts.
const PORTRAIT_URL_BASE = '/assets/planets';

export function getPlanetPortraitKey(level: number): string {
  return `planet-portrait-${String(level).padStart(2, '0')}`;
}

export function getPlanetPortraitUrl(level: number): string {
  return `${PORTRAIT_URL_BASE}/planet-${String(level).padStart(2, '0')}.webp`;
}

function isPortraitLevel(level: number): boolean {
  return Number.isInteger(level) && level >= 1 && level <= getTotalLevels();
}

export function hasPlanetPortrait(scene: Phaser.Scene, level: number): boolean {
  return isPortraitLevel(level) && scene.textures.exists(getPlanetPortraitKey(level));
}

function hasQueuedPortrait(scene: Phaser.Scene, key: string): boolean {
  return [scene.load.list, scene.load.inflight, scene.load.queue].some((files) =>
    Array.from(files).some((file) => file.type === 'image' && file.key === key)
  );
}

/**
 * Queue the portrait for `level` unless it is already cached. Returns true
 * when a file was queued. Call from a scene's preload() so Phaser runs the
 * loader to completion before create(); this keeps direct/dev scene starts
 * and resize restarts as robust as the normal boot-preload flow.
 */
export function queuePlanetPortrait(scene: Phaser.Scene, level: number): boolean {
  if (!isPortraitLevel(level)) {
    return false;
  }

  const key = getPlanetPortraitKey(level);
  if (hasPlanetPortrait(scene, level) || hasQueuedPortrait(scene, key)) {
    return false;
  }

  scene.load.image(key, getPlanetPortraitUrl(level));
  return true;
}

// The command deck stays resident so returning to the menu never needs a loader.
export const MENU_PLANETS = [1, 6] as const;

export function flightMoon(level: number, path: FlightPath): number | undefined {
  if (path.track === 'moons') return level === 7 ? 2 : 6;
}

export function queueFlightPortraits(scene: Phaser.Scene, level: number, path: FlightPath, transferred = false): void {
  // Always keep a complete sphere for refit and as a fallback if the HD hemisphere fails.
  const needed = new Set([...MENU_PLANETS, level, flightMoon(level, path)]);
  if (!transferred) needed.add(level - 1);
  for (let i = 1; i <= getTotalLevels(); i++) {
    if (needed.has(i)) queuePlanetPortrait(scene, i);
    else if (hasPlanetPortrait(scene, i)) scene.textures.remove(getPlanetPortraitKey(i));
  }
}
