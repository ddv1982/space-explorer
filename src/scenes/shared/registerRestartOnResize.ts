import Phaser from 'phaser';

const RESIZE_DEBOUNCE_MS = 120;

type SceneWithResize = Phaser.Scene & { __resizeCleanup?: () => void };

export function registerRestartOnResize(scene: Phaser.Scene, shouldRestart: () => boolean = () => true): void {
  onSceneResize(scene, shouldRestart, () => scene.scene.restart());
}

export function onSceneResize(scene: Phaser.Scene, enabled: () => boolean, resize: () => void): void {
  const tracked = scene as SceneWithResize;
  tracked.__resizeCleanup?.();

  let width = Math.round(scene.scale.gameSize.width);
  let height = Math.round(scene.scale.gameSize.height);
  let pending: number | null = null;

  const handleResize = (gameSize: Phaser.Structs.Size): void => {
    const nextWidth = Math.round(gameSize.width);
    const nextHeight = Math.round(gameSize.height);

    if (pending !== null) {
      window.clearTimeout(pending);
      pending = null;
    }
    if (nextWidth === width && nextHeight === height) return;
    if (!enabled()) {
      width = nextWidth;
      height = nextHeight;
      return;
    }

    pending = window.setTimeout(() => {
      pending = null;
      width = nextWidth;
      height = nextHeight;
      if (enabled()) resize();
    }, RESIZE_DEBOUNCE_MS) as unknown as number;
  };

  const cleanup = (): void => {
    if (pending !== null) {
      window.clearTimeout(pending);
      pending = null;
    }

    scene.scale.off(Phaser.Scale.Events.RESIZE, handleResize);
    scene.events.off(Phaser.Scenes.Events.SHUTDOWN, cleanup);
    scene.events.off(Phaser.Scenes.Events.DESTROY, cleanup);
    if (tracked.__resizeCleanup === cleanup) {
      tracked.__resizeCleanup = undefined;
    }
  };

  tracked.__resizeCleanup = cleanup;
  scene.scale.on(Phaser.Scale.Events.RESIZE, handleResize);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, cleanup);
  scene.events.once(Phaser.Scenes.Events.DESTROY, cleanup);
}
