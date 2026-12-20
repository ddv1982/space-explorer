import Phaser from 'phaser';
import './ui/ui.css';
import { installRenderResolution } from './systems/renderResolution';
import { BootScene } from './scenes/BootScene';
import { PreloadScene } from './scenes/PreloadScene';
import { MenuScene } from './scenes/MenuScene';
import { audioManager } from './systems/AudioManager';
import { initHardwareKeyboardDetection } from './systems/hardwareKeyboardDetection';
import { runtimePerformanceBudget } from './systems/RuntimePerformanceBudget';

const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.WEBGL,
  callbacks: { postBoot: installRenderResolution },
  parent: 'game-root',
  width: 1280,
  height: 720,
  // Follow browser refresh. Avoid dragging a stalled frame through ten input samples.
  fps: { deltaHistory: 2, limit: 0 },
  transparent: false,
  backgroundColor: '#000011',
  // Smooth lines analytically and downsample power-of-two artwork with trilinear filtering.
  // Leave the backbuffer single-sampled and avoid rebuilding filter mipmaps every frame.
  render: {
    antialias: true,
    antialiasGL: false,
    sdfShapes: true,
    mipmapFilter: 'LINEAR_MIPMAP_LINEAR',
    mipmapRegeneration: false,
    powerPreference: 'high-performance',
  },
  // Compiled into the lighting shader; the active count is budgeted per quality tier.
  maxLights: 8,
  physics: {
    default: 'arcade',
    arcade: {
      gravity: { x: 0, y: 0 },
      debug: false,
    },
  },
  scene: [BootScene, PreloadScene, MenuScene],
  scale: {
    mode: Phaser.Scale.RESIZE,
  },
};

function supportsWebGL(): boolean {
  if (typeof document === 'undefined') return true;

  try {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('webgl2') ?? canvas.getContext('webgl');
    context?.getExtension('WEBGL_lose_context')?.loseContext();
    return Boolean(context);
  } catch {
    return false;
  }
}

const game = supportsWebGL() ? new Phaser.Game(config) : null;

if (!game && typeof document !== 'undefined') {
  document.getElementById('game-shell')?.setAttribute('hidden', '');
  document.getElementById('webgl-unsupported')?.removeAttribute('hidden');
}

if (
  import.meta.env.DEV &&
  game &&
  typeof window !== 'undefined' &&
  new URLSearchParams(window.location.search).get('browserHarness') === '1'
) {
  void import('./browserHarness').then(({ installBrowserHarness }) => installBrowserHarness(game));
}

if (typeof window !== 'undefined') {
  initHardwareKeyboardDetection(window);
}

if (game && typeof window !== 'undefined') {
  let pendingScaleRefresh: number | null = null;
  let destroyed = false;
  const recoveryTimeouts = new Set<number>();
  const visualViewport = window.visualViewport;
  const gameRoot = document.getElementById('game-root');
  // A key consumed by a menu reveals cinematic shortcuts without changing combat steering.
  const showKeyHints = () => gameRoot?.toggleAttribute('data-keyboard', true);
  window.addEventListener('keydown', showKeyHints, { capture: true, once: true });
  const sampleRuntimePerformance = (): void => {
    // Phaser smooths simulation delta. Only the raw clock shows missed refreshes.
    if (
      !document.hidden &&
      (game.scene.isActive('Game') || game.scene.isActive('Surface') || game.scene.isActive('Passage'))
    )
      runtimePerformanceBudget.sampleFrame(game.loop.rawDelta);
  };
  game.events.on(Phaser.Core.Events.STEP, sampleRuntimePerformance);
  game.events.on(Phaser.Core.Events.CONTEXT_LOST, (renderer: Phaser.Renderer.WebGL.WebGLRenderer) => {
    // Phaser 4.3 would delete the lost framebuffer and depth handles in the new
    // context, leaving INVALID_OPERATION for the next streamed texture.
    for (const target of renderer.glFramebufferWrappers) target.webGLFramebuffer = null;
  });
  let lastViewportWidth = 0;
  let lastViewportHeight = 0;
  let queuedViewportWidth = 0;
  let queuedViewportHeight = 0;
  let queuedForceRefresh = false;

  const getViewportSize = (): { width: number; height: number } => {
    const rootBounds = gameRoot?.getBoundingClientRect();

    if (rootBounds && rootBounds.width > 0 && rootBounds.height > 0) {
      return {
        width: Math.max(1, Math.round(rootBounds.width)),
        height: Math.max(1, Math.round(rootBounds.height)),
      };
    }

    return {
      width: Math.max(1, Math.round(visualViewport?.width ?? window.innerWidth)),
      height: Math.max(1, Math.round(visualViewport?.height ?? window.innerHeight)),
    };
  };

  const scheduleScaleRefresh = (force = false): void => {
    if (destroyed) return;
    const nextViewport = getViewportSize();
    queuedViewportWidth = nextViewport.width;
    queuedViewportHeight = nextViewport.height;
    queuedForceRefresh = queuedForceRefresh || force;

    if (
      !queuedForceRefresh &&
      !pendingScaleRefresh &&
      nextViewport.width === lastViewportWidth &&
      nextViewport.height === lastViewportHeight
    ) {
      return;
    }

    if (pendingScaleRefresh) {
      return;
    }

    pendingScaleRefresh = window.requestAnimationFrame(() => {
      pendingScaleRefresh = null;
      if (destroyed) return;

      const forceRefresh = queuedForceRefresh;
      queuedForceRefresh = false;

      if (!forceRefresh && queuedViewportWidth === lastViewportWidth && queuedViewportHeight === lastViewportHeight) {
        return;
      }

      lastViewportWidth = queuedViewportWidth;
      lastViewportHeight = queuedViewportHeight;
      game.scale.refresh();
    });
  };

  const handleVisualViewportChange = (): void => {
    if (visualViewport && Math.abs(visualViewport.scale - 1) > 0.01) {
      return;
    }

    scheduleScaleRefresh();
  };

  const scheduleRecoveryScaleRefresh = (): void => {
    if (destroyed) return;
    scheduleScaleRefresh(true);
    const timeout = window.setTimeout(() => {
      recoveryTimeouts.delete(timeout);
      scheduleScaleRefresh(true);
    }, 50);
    recoveryTimeouts.add(timeout);
  };

  const handleWindowResize = (): void => scheduleScaleRefresh();
  const handleVisibilityChange = (): void => {
    audioManager.setPaused('visibility', document.hidden);
    if (!document.hidden) scheduleRecoveryScaleRefresh();
  };

  window.addEventListener('resize', handleWindowResize, { passive: true });
  window.addEventListener('orientationchange', handleWindowResize, { passive: true });
  window.addEventListener('focus', scheduleRecoveryScaleRefresh, { passive: true });
  window.addEventListener('pageshow', scheduleRecoveryScaleRefresh, { passive: true });
  visualViewport?.addEventListener('resize', handleVisualViewportChange, { passive: true });
  visualViewport?.addEventListener('scroll', handleVisualViewportChange, { passive: true });

  let rootResizeObserver: ResizeObserver | null = null;
  if (typeof ResizeObserver !== 'undefined' && gameRoot) {
    rootResizeObserver = new ResizeObserver(() => scheduleScaleRefresh());
    rootResizeObserver.observe(gameRoot);
  }

  document.addEventListener('visibilitychange', handleVisibilityChange);
  audioManager.setPaused('visibility', document.hidden);
  // Browsers keep audio asleep until the player does something, and can put it back to sleep later.
  // Any key or touch wakes it, so the music never waits for a menu button.
  const wakeAudio = (): void => audioManager.resumeFromUserGesture();
  const wakeAudioEvents = ['pointerdown', 'pointerup', 'keydown', 'touchend'] as const;
  for (const type of wakeAudioEvents) window.addEventListener(type, wakeAudio, { capture: true, passive: true });

  game.events.once(Phaser.Core.Events.DESTROY, () => {
    destroyed = true;
    window.removeEventListener('keydown', showKeyHints, true);
    window.removeEventListener('resize', handleWindowResize);
    window.removeEventListener('orientationchange', handleWindowResize);
    window.removeEventListener('focus', scheduleRecoveryScaleRefresh);
    window.removeEventListener('pageshow', scheduleRecoveryScaleRefresh);
    visualViewport?.removeEventListener('resize', handleVisualViewportChange);
    visualViewport?.removeEventListener('scroll', handleVisualViewportChange);
    document.removeEventListener('visibilitychange', handleVisibilityChange);
    for (const type of wakeAudioEvents) window.removeEventListener(type, wakeAudio, { capture: true });
    rootResizeObserver?.disconnect();
    if (pendingScaleRefresh !== null) window.cancelAnimationFrame(pendingScaleRefresh);
    for (const timeout of recoveryTimeouts) window.clearTimeout(timeout);
    recoveryTimeouts.clear();
    audioManager.destroy();
    game.events.off(Phaser.Core.Events.STEP, sampleRuntimePerformance);
    runtimePerformanceBudget.reset();
  });

  scheduleScaleRefresh();
}
