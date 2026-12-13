import { gameSession } from './gameSession';
import type Phaser from 'phaser';
import { ParallaxBackground } from '../systems/ParallaxBackground';

export function createProceduralBackgroundProbes(game: Phaser.Game) {
  const activeParallax = () => {
    const scenes = [
      ...game.scene.getScenes(true),
      ...game.scene.getScenes(false).filter((scene) => scene.sys.isPaused()),
    ];
    for (const scene of scenes) {
      const parallax = gameSession(scene)?.parallax ?? ('parallax' in scene ? scene.parallax : null);
      if (parallax instanceof ParallaxBackground) return { scene, parallax };
    }
    return null;
  };
  return {
    getProceduralBackgroundSnapshot: () => {
      const current = activeParallax();
      return { scene: current?.scene.sys.settings.key ?? null, background: current?.parallax.snapshot() ?? null };
    },
  };
}
