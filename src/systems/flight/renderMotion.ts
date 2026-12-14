import Phaser from 'phaser';

interface Motion {
  sprite: Phaser.Physics.Arcade.Sprite;
  x: number;
  y: number;
  dx: number;
  dy: number;
  shifted: boolean;
}

/**
 * Arcade writes body travel to sprites at POST_UPDATE. Blend only that travel for
 * the camera and put the authoritative coordinates back before the next update.
 * Scripted motion (boss anchors, formations, banking) already runs at display rate.
 */
export function bindRenderMotion(scene: Phaser.Scene) {
  const { world } = scene.physics;
  const events = Phaser.Scenes.Events;
  const moves: Motion[] = [];
  let count = 0,
    steps = 0,
    phase = 0,
    fastFrames = 0;

  // Registered after Arcade's UPDATE, before POST_UPDATE clears stepsLastFrame.
  // Count actual ticks so a pause, a catch-up step or a frame-rate change cannot
  // advance a second simulation clock.
  function sample(_time: number, delta: number) {
    steps = world.stepsLastFrame;
    if (!world.fixedStep || !world.bodies.size) {
      count = phase = fastFrames = 0;
      return;
    }
    if (!steps && world.isPaused) return;
    const fraction = (delta * world.fps) / (1000 * world.timeScale);
    phase = Math.min(1, Math.max(0, phase + fraction - steps));
    // Stay on the native pose at 60 Hz. A single slow frame shouldn't switch modes.
    fastFrames = fraction < 0.86 ? Math.min(6, fastFrames + 1) : Math.max(0, fastFrames - 1);
    if (fastFrames < 2 || steps > 1) count = 0;
  }
  function draw() {
    if (fastFrames < 2) return;
    if (steps === 1) {
      count = 0;
      for (const body of world.bodies) {
        const sprite = body.gameObject;
        if (!body.enable || !body.moves || !(sprite instanceof Phaser.Physics.Arcade.Sprite) || !sprite.active)
          continue;
        const dx = body.deltaXFinal(),
          dy = body.deltaYFinal();
        if (!dx && !dy) continue;
        const move = (moves[count++] ??= { sprite, x: 0, y: 0, dx: 0, dy: 0, shifted: false });
        move.sprite = sprite;
        move.x = sprite.x;
        move.y = sprite.y;
        move.dx = dx;
        move.dy = dy;
      }
    }
    steps = 0;
    for (let i = 0; i < count; i++) {
      const move = moves[i];
      const { sprite, x, y } = move;
      // The pool can recycle a shot or teleport a ship between physics steps.
      if (!sprite.active || !sprite.visible || !sprite.body?.enable) continue;
      if ((move.dx && sprite.x !== x) || (move.dy && sprite.y !== y)) continue;
      // Preserve direct movement on the other axis, e.g. a scripted lateral drift.
      move.x = sprite.x;
      move.y = sprite.y;
      sprite.x -= move.dx * (1 - phase);
      sprite.y -= move.dy * (1 - phase);
      move.shifted = true;
    }
  }
  function restore() {
    for (let i = 0; i < count; i++) {
      const move = moves[i];
      if (!move.shifted) continue;
      move.sprite.x = move.x;
      move.sprite.y = move.y;
      move.shifted = false;
    }
  }
  scene.events.on(events.UPDATE, sample);
  scene.events.on(events.PRE_RENDER, draw);
  scene.events.on(events.RENDER, restore);
  return () => {
    scene.events.off(events.UPDATE, sample);
    scene.events.off(events.PRE_RENDER, draw);
    scene.events.off(events.RENDER, restore);
  };
}
