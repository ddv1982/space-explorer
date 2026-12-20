import type Phaser from 'phaser';

import { getLevelConfig } from '@/config/LevelsConfig';
import { endRun } from '@/scenes/shared/endRun';
import { ensureSceneRegistered } from '@/scenes/sceneRegistry';
import { getPlayerState, setPlayerState } from '@/systems/PlayerState';
import type { Voyage } from '@/systems/expedition/modes';

const ROUTABLE_SCENES = new Set(['PlanetIntermission', 'GameOver', 'Victory']);

function requireActiveScene(game: Phaser.Game): Phaser.Scene {
  const scene = game.scene.getScenes(true)[0];
  if (!scene) throw new Error('Browser harness cannot route without an active scene');
  return scene;
}

export function createBrowserHarnessNavigation(game: Phaser.Game) {
  async function routeFrom(active: Phaser.Scene, key: string) {
    if (key === 'GameOver' || key === 'Victory') await endRun(active, key);
    else {
      await ensureSceneRegistered(active, key);
      active.scene.start(key);
    }
    // A forced transition from Pause needs one game step to drain Phaser's scene queue.
    if (game.isPaused) game.resume();
  }

  return {
    completeSector(voyage?: Voyage) {
      const scene = requireActiveScene(game);
      if (scene.scene.key !== 'Game') throw new Error('Expected an active sector');
      if (voyage) setPlayerState(scene.registry, { ...getPlayerState(scene.registry), voyage });
      scene.events.emit('level-complete');
    },
    advancePassage(ticks: number) {
      const scene = requireActiveScene(game);
      if (scene.scene.key !== 'Passage') throw new Error('Expected free flight');
      for (let i = 0; i < ticks; i++) scene.events.emit('update', performance.now(), 100);
    },
    showPlanetIntermission: async (level: number) => {
      const normalizedLevel = Math.floor(level);
      const levelConfig = getLevelConfig(normalizedLevel);
      const activeScene = requireActiveScene(game);
      const state = getPlayerState(activeScene.registry);
      setPlayerState(activeScene.registry, {
        ...state,
        level: normalizedLevel,
        score: Math.max(state.score, 8_000),
        currentHp: Math.max(state.currentHp, 5),
      });
      await routeFrom(activeScene, 'PlanetIntermission');
      return { level: normalizedLevel, planetName: levelConfig.planetName };
    },
    route: async (key: string) => {
      if (!ROUTABLE_SCENES.has(key)) throw new Error(`Browser harness cannot route to scene: ${key}`);
      await routeFrom(requireActiveScene(game), key);
    },
  };
}
