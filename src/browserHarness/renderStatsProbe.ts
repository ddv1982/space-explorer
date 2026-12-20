import { frameTiming } from './frameTiming';
import { residency } from './residency';
import { gameSession } from './gameSession';
import { runtimePerformanceBudget } from '@/systems/RuntimePerformanceBudget';
import Phaser from 'phaser';

/** Draw calls, shader compiles and frame times since the last reset, for performance guardrails. */
export type RenderStats = ReturnType<ReturnType<typeof frameTiming>['read']> & {
  shaderCompiles: number;
  qualityChanges: { frame: number; width: number; height: number; pressure: number }[];
};

const DRAW_METHODS = ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced'] as const;

type CountedContext = WebGLRenderingContext & Partial<WebGL2RenderingContext>;

/**
 * Wraps the game's WebGL context so every draw and shader compile is counted, whichever Phaser code
 * issues it. Draw calls are tallied per rendered frame between PRE_RENDER and POST_RENDER.
 */
export function createRenderStatsProbe(game: Phaser.Game) {
  let drawCallsThisFrame = 0;
  let shaderCompiles = 0;
  let previousCompiles = 0;
  let timing: ReturnType<typeof frameTiming>;
  let frame = 0;
  const qualityChanges: RenderStats['qualityChanges'] = [];

  const webgl = () => {
    const renderer = game.renderer;
    if (!(renderer instanceof Phaser.Renderer.WebGL.WebGLRenderer)) {
      throw new Error('Render stats need the WebGL renderer');
    }
    return renderer;
  };

  const install = (): void => {
    if (timing) return;
    const gl = webgl().gl as CountedContext;
    timing = frameTiming(gl);
    game.events.on(Phaser.Core.Events.PRE_STEP, timing.begin);
    for (const method of DRAW_METHODS) {
      const original = gl[method] as ((...args: unknown[]) => void) | undefined;
      if (typeof original !== 'function') continue;
      (gl as unknown as Record<string, unknown>)[method] = function (this: unknown, ...args: unknown[]) {
        drawCallsThisFrame += 1;
        return original.apply(this, args);
      };
    }
    const compileShader = gl.compileShader;
    gl.compileShader = function (this: WebGLRenderingContext, shader: WebGLShader) {
      shaderCompiles += 1;
      return compileShader.call(this, shader);
    };
    game.events.on(Phaser.Core.Events.PRE_RENDER, () => {
      drawCallsThisFrame = 0;
    });
    game.events.on(Phaser.Core.Events.POST_RENDER, () => {
      timing.end(drawCallsThisFrame, shaderCompiles - previousCompiles);
      const { width, height } = game.canvas;
      const pressure = runtimePerformanceBudget.pressure;
      const prev = qualityChanges[qualityChanges.length - 1];
      if (!prev || prev.width !== width || prev.height !== height || prev.pressure !== pressure)
        qualityChanges.push({ frame, width, height, pressure });
      frame++;
      previousCompiles = shaderCompiles;
    });
  };

  return {
    resources() {
      const renderer = webgl();
      const { gl, glTextureWrappers, glFramebufferWrappers } = renderer;
      if (gl.isContextLost()) throw Error('Lost WebGL context');
      const keys = game.textures.getTextureKeys();
      return {
        ...residency(gl, glTextureWrappers, glFramebufferWrappers, renderer.glBufferWrappers),
        textureKeys: keys.length,
        surface: Object.fromEntries(
          keys.filter((key) => key.startsWith('surface-')).map((key) => [key, game.textures.get(key).source[0].width])
        ),
      };
    },
    combat() {
      const session = gameSession(game.scene.getScene('Game'));
      if (!session || !game.scene.isActive('Game')) return null;
      const { levelManager, enemyPool } = session;
      return {
        level: levelManager.currentLevel,
        seconds: levelManager.travelSeconds,
        enemies: enemyPool.getEnemyGroupRegistry().reduce((n, entry) => n + entry.group.countActive(true), 0),
      };
    },
    /** Starts (or restarts) counting from the next frame. */
    reset: (hz = 60, everyFrame = false): void => {
      install();
      timing.reset(hz, everyFrame);
      frame = qualityChanges.length = 0;
      previousCompiles = shaderCompiles = 0;
    },
    read: (): RenderStats => {
      install();
      return {
        ...timing.read(),
        shaderCompiles,
        qualityChanges: qualityChanges.slice(),
      };
    },
  };
}
