import { afterEach, describe, expect, mock, test } from 'bun:test';
import { EventEmitter } from 'node:events';
import type Phaser from 'phaser';
import { RuntimePerformanceBudget } from '../src/systems/RuntimePerformanceBudget';
import { photoResolution } from '../src/systems/photo';

class FakeTransformMatrix {
  matrix = [1, 0, 0, 1, 0, 0];

  loadIdentity(): this {
    this.matrix = [1, 0, 0, 1, 0, 0];
    return this;
  }

  scale(x: number, y: number): this {
    this.matrix[0] *= x;
    this.matrix[1] *= x;
    this.matrix[2] *= y;
    this.matrix[3] *= y;
    return this;
  }

  copyFrom(source: FakeTransformMatrix): this {
    this.matrix = [...source.matrix];
    return this;
  }

  multiply(rhs: FakeTransformMatrix, out: FakeTransformMatrix): FakeTransformMatrix {
    const [a0, b0, c0, d0, e0, f0] = this.matrix;
    const [a1, b1, c1, d1, e1, f1] = rhs.matrix;
    out.matrix = [
      a0 * a1 + c0 * b1,
      b0 * a1 + d0 * b1,
      a0 * c1 + c0 * d1,
      b0 * c1 + d0 * d1,
      a0 * e1 + c0 * f1 + e0,
      b0 * e1 + d0 * f1 + f0,
    ];
    return out;
  }
}

class FakeWebGLRenderer extends EventEmitter {
  contextLost = false;
  width: number;
  height: number;
  resizeCalls: Array<[number, number]> = [];
  gl: { MAX_RENDERBUFFER_SIZE: number; getParameter: (param: number) => number };

  constructor(
    width: number,
    height: number,
    private readonly maxTexture: number,
    maxRenderbuffer: number
  ) {
    super();
    this.width = width;
    this.height = height;
    this.gl = {
      MAX_RENDERBUFFER_SIZE: 0x84e8,
      getParameter: () => maxRenderbuffer,
    };
  }

  getMaxTextureSize(): number {
    return this.maxTexture;
  }

  resize(width: number, height: number): void {
    this.width = width;
    this.height = height;
    this.resizeCalls.push([width, height]);
  }
}

mock.module('phaser', () => ({
  default: {
    Renderer: {
      WebGL: { WebGLRenderer: FakeWebGLRenderer },
      Events: {
        PRE_RENDER_CLEAR: 'prerenderclear',
        RESTORE_WEBGL: 'restorewebgl',
        RENDER: 'render',
      },
    },
    Scale: { Events: { RESIZE: 'resize' } },
    Cameras: { Scene2D: { Events: { POST_RENDER: 'postrender' } } },
    Core: { Events: { DESTROY: 'destroy' } },
    GameObjects: { Components: { TransformMatrix: FakeTransformMatrix } },
  },
}));

const { installRenderResolution } = await import('../src/systems/renderResolution');

function setWindowDpr(dpr: number): () => void {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: { devicePixelRatio: dpr },
  });
  return () => {
    if (previous) Object.defineProperty(globalThis, 'window', previous);
    else Reflect.deleteProperty(globalThis, 'window');
  };
}

function createFakeGame(width: number, height: number, maxTexture = 8192, maxRenderbuffer = 8192) {
  const renderer = new FakeWebGLRenderer(width, height, maxTexture, maxRenderbuffer);
  const scale = Object.assign(new EventEmitter(), { width, height });
  const events = new EventEmitter();
  const canvas = { width, height };
  const game = { renderer, canvas, scale, events } as unknown as Phaser.Game;
  return { game, renderer, canvas, scale, events };
}

function evaluateWindows(budget: RuntimePerformanceBudget, count: number, delta: number): void {
  for (let w = 0; w < count; w += 1) {
    let started = false;
    for (let i = 0; i < 400; i += 1) {
      budget.sampleFrame(delta);
      const c = budget.getSnapshot().sampleCount;
      if (c > 0) started = true;
      else if (started) break;
    }
  }
}

let restoreWindow: (() => void) | null = null;
afterEach(() => {
  restoreWindow?.();
  restoreWindow = null;
});

describe('installRenderResolution', () => {
  test('Low tier keeps canvas and renderer untouched at 1x logical size', () => {
    restoreWindow = setWindowDpr(2);
    const { game, canvas, renderer, scale } = createFakeGame(1920, 1080);
    const budget = new RuntimePerformanceBudget(() => false);
    installRenderResolution(game, { budget, tier: 'low' });
    expect(canvas).toEqual({ width: 1920, height: 1080 });
    expect(renderer.resizeCalls).toEqual([]);
    expect({ width: scale.width, height: scale.height }).toEqual({ width: 1920, height: 1080 });
  });

  test('Auto starts at higher desktop density, ramps to 4K, maintains logical sizing, and follows DPR changes', () => {
    restoreWindow = setWindowDpr(2);
    const { game, canvas, renderer, scale, events } = createFakeGame(1920, 1080);
    const budget = new RuntimePerformanceBudget(
      () => true,
      () => false
    );
    installRenderResolution(game, { budget, tier: 'auto' });

    // Higher desktop starting density: 1.5x (2880x1620), while logical ScaleManager stays 1920x1080.
    expect(canvas).toEqual({ width: 2880, height: 1620 });
    expect({ width: scale.width, height: scale.height }).toEqual({ width: 1920, height: 1080 });

    // Quicker Auto ramp reaches 1.75x then 2.0x native 4K.
    evaluateWindows(budget, 2, 16);
    expect(canvas).toEqual({ width: 3360, height: 1890 });
    evaluateWindows(budget, 2, 16);
    expect(canvas).toEqual({ width: 3840, height: 2160 });
    expect({ width: scale.width, height: scale.height }).toEqual({ width: 1920, height: 1080 });

    // Moving window to a 1x display drops back to 1920x1080 on pre-render display check.
    restoreWindow();
    restoreWindow = setWindowDpr(1);
    renderer.emit('prerenderclear');
    expect(canvas).toEqual({ width: 1920, height: 1080 });

    events.emit('destroy');
  });

  test('Protected Ultra starts at native 4K, respects hardware caps, and sheds decorative costs before pixels', () => {
    restoreWindow = setWindowDpr(2);
    const { game, canvas, events } = createFakeGame(1920, 1080);
    const budget = new RuntimePerformanceBudget(
      () => true,
      () => true
    );
    installRenderResolution(game, { budget, tier: 'ultra' });

    // Immediate native 4K on capable display.
    expect(canvas).toEqual({ width: 3840, height: 2160 });

    // Pressure 1 sheds decorative costs while keeping native 4K resolution.
    evaluateWindows(budget, 1, 26);
    expect(budget.pressure).toBe(1);
    expect(canvas).toEqual({ width: 3840, height: 2160 });

    // Pressure 2 cuts resolution to 1.25x (2400x1350); pressure 3 floors at 1x (1920x1080).
    evaluateWindows(budget, 1, 26);
    expect(budget.pressure).toBe(2);
    expect(canvas).toEqual({ width: 2400, height: 1350 });
    evaluateWindows(budget, 1, 26);
    expect(budget.pressure).toBe(3);
    expect(canvas).toEqual({ width: 1920, height: 1080 });

    events.emit('destroy');

    // Hardware renderbuffer cap limits even Ultra safely within device bounds.
    const capped = createFakeGame(1920, 1080, 8192, 2048);
    const cappedBudget = new RuntimePerformanceBudget(
      () => true,
      () => true
    );
    installRenderResolution(capped.game, { budget: cappedBudget, tier: 'ultra' });
    expect(capped.canvas).toEqual({ width: 1920, height: 1080 });
    capped.events.emit('destroy');
  });

  test('projects camera matrices and zoom for the backing buffer and restores exact logical state after render', () => {
    restoreWindow = setWindowDpr(2);
    const { game, renderer, events } = createFakeGame(1920, 1080);
    const budget = new RuntimePerformanceBudget(
      () => true,
      () => true
    );
    installRenderResolution(game, { budget, tier: 'ultra' });

    const view = new FakeTransformMatrix();
    view.matrix = [1, 0, 0, 1, -24, 12];
    const combined = new FakeTransformMatrix();
    combined.matrix = [1, 0, 0, 1, -24, 12];

    const camera = Object.assign(new EventEmitter(), {
      width: 1920,
      height: 1080,
      zoomX: 1.5,
      zoomY: 1.5,
      dirty: true,
      matrixCombined: combined,
      getViewMatrix: () => view,
      setSize(w: number, h: number) {
        this.width = w;
        this.height = h;
        return this;
      },
      setZoom(zx: number, zy: number) {
        this.zoomX = zx;
        this.zoomY = zy;
        return this;
      },
    });

    renderer.emit('render', {}, camera);
    expect({ width: camera.width, height: camera.height, zoomX: camera.zoomX, zoomY: camera.zoomY }).toEqual({
      width: 3840,
      height: 2160,
      zoomX: 3,
      zoomY: 3,
    });
    expect(view.matrix).toEqual([2, 0, 0, 2, -48, 24]);

    camera.emit('postrender', camera);
    expect({
      width: camera.width,
      height: camera.height,
      zoomX: camera.zoomX,
      zoomY: camera.zoomY,
      dirty: camera.dirty,
    }).toEqual({
      width: 1920,
      height: 1080,
      zoomX: 1.5,
      zoomY: 1.5,
      dirty: false,
    });
    expect(view.matrix).toEqual([1, 0, 0, 1, -24, 12]);
    expect(combined.matrix).toEqual([1, 0, 0, 1, -24, 12]);

    events.emit('destroy');
  });

  test('photoResolution temporarily overrides density and DESTROY cleans up all listeners', () => {
    restoreWindow = setWindowDpr(1);
    const { game, canvas, renderer, scale, events } = createFakeGame(1280, 720);
    const budget = new RuntimePerformanceBudget(
      () => true,
      () => false
    );
    installRenderResolution(game, { budget, tier: 'auto' });
    expect(canvas).toEqual({ width: 1280, height: 720 });

    events.emit(photoResolution, true);
    expect(canvas).toEqual({ width: 3840, height: 2160 });
    events.emit(photoResolution, false);
    expect(canvas).toEqual({ width: 1280, height: 720 });

    events.emit('destroy');
    expect(renderer.listenerCount('prerenderclear')).toBe(0);
    expect(renderer.listenerCount('restorewebgl')).toBe(0);
    expect(renderer.listenerCount('render')).toBe(0);
    expect(scale.listenerCount('resize')).toBe(0);
    expect(events.listenerCount(photoResolution)).toBe(0);
  });
});
