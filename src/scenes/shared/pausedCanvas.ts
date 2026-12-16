import Phaser from 'phaser';

// A static DOM dialog needs a single fresh frame only when the backing canvas
// is resized. Cancel the queued freeze if the pilot resumes during that frame.
export function pausedCanvas(scene: Phaser.Scene, redraw?: () => void) {
  const { game, scale } = scene;
  let held = false;
  function freeze() {
    if (held) game.pause();
  }
  function resize() {
    redraw?.();
    if (held && game.isPaused) {
      game.events.once(Phaser.Core.Events.POST_RENDER, freeze);
      game.resume();
    }
  }
  function resume() {
    if (!held) return;
    held = false;
    game.events.off(Phaser.Core.Events.POST_RENDER, freeze);
    game.resume();
  }
  scale.on(Phaser.Scale.Events.RESIZE, resize);
  function destroy() {
    scale.off(Phaser.Scale.Events.RESIZE, resize);
    resume();
  }
  return {
    pause(afterRender = false) {
      if (held) return;
      held = true;
      if (afterRender && !game.isPaused) game.events.once(Phaser.Core.Events.POST_RENDER, freeze);
      else freeze();
    },
    resume,
    destroy,
  };
}
