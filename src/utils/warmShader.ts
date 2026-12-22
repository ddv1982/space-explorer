import Phaser from 'phaser';

/**
 * Keeps a hidden shader in the picture until one frame has been drawn, so its program compiles behind the
 * loading screen. Scenes lay out more than once before their first frame, so only a drawn frame counts.
 */
export function warmShader(scene: Phaser.Scene) {
  let cold = true;
  const drawn = () => (cold = false);
  scene.game.events.once(Phaser.Core.Events.POST_RENDER, drawn);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => scene.game.events.off(Phaser.Core.Events.POST_RENDER, drawn));
  return () => cold;
}
