import type Phaser from 'phaser';
import type { GameScene } from '@/scenes/GameScene';

// Keep GameScene lazy-loaded. Phaser's scene manager returns the base type for every key.
export function gameSession(scene: Phaser.Scene | null | undefined) {
  return scene?.sys.settings.key === 'Game' ? (scene as GameScene).session : null;
}
