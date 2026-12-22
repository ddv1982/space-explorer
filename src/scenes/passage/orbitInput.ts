import type Phaser from 'phaser';

// Pointer events cover the canvas and HTML controls together, including a
// second finger that Phaser's single active pointer would otherwise miss.
export function orbitInput(
  scene: Phaser.Scene,
  root: HTMLElement,
  hit: (x: number, y: number) => string | number | undefined,
  tap: (target: string | number) => void
) {
  const controller = new AbortController();
  const options = { capture: true, signal: controller.signal };
  let start: PointerEvent | undefined,
    target: ReturnType<typeof hit>,
    dragged = false,
    allowClick = false;
  function cancel() {
    start = undefined;
    allowClick = false;
  }
  function locate(e: PointerEvent) {
    return hit(scene.scale.transformX(e.pageX), scene.scale.transformY(e.pageY));
  }
  function move(e: PointerEvent) {
    if (
      start &&
      e.pointerId === start.pointerId &&
      Math.hypot(e.clientX - start.clientX, e.clientY - start.clientY) >= 9
    )
      dragged = true;
  }
  window.addEventListener(
    'pointerdown',
    (e) => {
      cancel();
      if (!e.isPrimary || e.button !== 0 || !scene.scene.isActive()) return;
      start = e;
      dragged = false;
      target = e.target === scene.game.canvas ? locate(e) : undefined;
    },
    options
  );
  window.addEventListener('pointermove', move, options);
  window.addEventListener(
    'pointerup',
    (e) => {
      if (start?.pointerId !== e.pointerId) return;
      move(e);
      const canvas = start.target === scene.game.canvas;
      start = undefined;
      if (dragged) return;
      allowClick = !canvas;
      if (!canvas || e.target !== scene.game.canvas) return;
      const end = locate(e);
      if (typeof target === 'string') tap(target);
      else if (typeof end === 'string') tap(end);
      else if (target !== undefined && end !== undefined) tap(target);
    },
    options
  );
  root.addEventListener(
    'click',
    (e) => {
      if (e.detail && !allowClick) e.stopPropagation();
    },
    options
  );
  window.addEventListener('pointercancel', cancel, options);
  window.addEventListener(
    'blur',
    (e) => {
      // Capture also sees a button losing focus to the one being pressed.
      if (e.target === window) cancel();
    },
    options
  );
  document.addEventListener('visibilitychange', cancel, options);
  scene.scale.on('resize', cancel);
  scene.events.once('shutdown', () => {
    scene.scale.off('resize', cancel);
    controller.abort();
  });
  return { cancel, steering: () => dragged && start?.target === scene.game.canvas };
}
