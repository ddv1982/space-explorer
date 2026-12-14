import { afterEach, describe, expect, mock, test } from 'bun:test';
import { mockPhaserModule } from './helpers/phaserMock';

mockPhaserModule();

const { checkLayerBoundary } = await import('../scripts/ci/checkArchitecture');
const { hullDetail } = await import('../src/scenes/planetIntermission/hullDetail');
const { undock } = await import('../src/scenes/planetIntermission/undock');
const { setBackgroundMotion } = await import('../src/config/motionSettings');
const { audioManager } = await import('../src/systems/AudioManager');

const originalWindow = globalThis.window;
const originalDocument = globalThis.document;

interface MockElement {
  tagName: string;
  className: string;
  width: number;
  height: number;
  style: {
    zIndex: string;
    transformOrigin: string;
    transform: string;
    opacity: string;
    visibility: string;
    setProperty: (name: string, value: string) => void;
  };
  setAttribute: (name: string, value: string) => void;
  getAttribute: (name: string) => string | null;
  addEventListener: ReturnType<typeof mock>;
  querySelector: () => null;
  append: (...nodes: MockElement[]) => void;
  remove: () => void;
  getContext: () => {
    globalCompositeOperation: string;
    fillStyle: string;
    clearRect: () => void;
    drawImage: () => void;
    fillRect: () => void;
  };
  _children: MockElement[];
  _drawCalls: { clearRect: number; drawImage: number; fillRect: number; fillStyle: string };
  _isRemoved: () => boolean;
}

function createMockElement(tag: string): MockElement {
  const attrs = new Map<string, string>();
  const children: MockElement[] = [];
  const styleProps = new Map<string, string>();
  const drawCalls = { clearRect: 0, drawImage: 0, fillRect: 0, fillStyle: '' };
  let removed = false;

  const element: MockElement = {
    tagName: tag.toUpperCase(),
    className: '',
    width: 0,
    height: 0,
    style: {
      zIndex: '',
      transformOrigin: '',
      transform: '',
      opacity: '',
      visibility: '',
      setProperty: (name: string, value: string) => {
        styleProps.set(name, value);
      },
    },
    setAttribute: (name: string, value: string) => {
      attrs.set(name, value);
    },
    getAttribute: (name: string) => attrs.get(name) ?? null,
    addEventListener: mock(),
    querySelector: () => null,
    append: (...nodes: MockElement[]) => {
      children.push(...nodes);
    },
    remove: () => {
      removed = true;
    },
    getContext: () => ({
      globalCompositeOperation: 'source-over',
      get fillStyle() {
        return drawCalls.fillStyle;
      },
      set fillStyle(value: string) {
        drawCalls.fillStyle = value;
      },
      clearRect: () => {
        drawCalls.clearRect += 1;
      },
      drawImage: () => {
        drawCalls.drawImage += 1;
      },
      fillRect: () => {
        drawCalls.fillRect += 1;
      },
    }),
    _children: children,
    _drawCalls: drawCalls,
    _isRemoved: () => removed,
  };
  return element;
}

function installDom(dpr: number) {
  const created: MockElement[] = [];
  const body = createMockElement('body');
  const storage = new Map<string, string>();

  globalThis.window = {
    devicePixelRatio: dpr,
    matchMedia: () => ({ matches: false }),
    localStorage: {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
    },
  } as unknown as Window & typeof globalThis;

  globalThis.document = {
    body,
    getElementById: () => null,
    createElement: (tag: string) => {
      const el = createMockElement(tag);
      created.push(el);
      return el;
    },
  } as unknown as Document;

  return { body, created };
}

afterEach(() => {
  if (originalWindow === undefined) Reflect.deleteProperty(globalThis, 'window');
  else globalThis.window = originalWindow;
  if (originalDocument === undefined) Reflect.deleteProperty(globalThis, 'document');
  else globalThis.document = originalDocument;
});

describe('hullDetail', () => {
  test('skips non-Retina displays or sprites already at 1:1 resolution', () => {
    installDom(1);
    const frame = { cutWidth: 512, cutHeight: 512, cutX: 0, cutY: 0, source: { image: {} } };
    const ship = { frame, displayWidth: 256, setVisible: mock() };
    const fittings = { frame, displayWidth: 120, displayHeight: 120, setVisible: mock() };

    expect(hullDetail(ship as never, fittings as never)).toBeUndefined();

    installDom(2);
    const fullSizeShip = { frame, displayWidth: 512, setVisible: mock() };
    expect(hullDetail(fullSizeShip as never, fittings as never)).toBeUndefined();
  });

  test('repaints on pose, equipment, or tint changes, syncs fade opacity, and removes its layer on destroy', () => {
    const { body } = installDom(2);
    const frameA = { cutWidth: 512, cutHeight: 512, cutX: 0, cutY: 0, source: { image: {} } };
    const frameB = { cutWidth: 512, cutHeight: 512, cutX: 512, cutY: 0, source: { image: {} } };
    const fittingFrame = { cutWidth: 144, cutHeight: 176, cutX: 0, cutY: 0, source: { image: {} } };

    const ship = {
      frame: frameA,
      displayWidth: 256,
      x: 320,
      y: 240,
      rotation: 0.25,
      scaleX: 0.5,
      scaleY: 0.5,
      alpha: 1,
      tintTopLeft: 0xffffff,
      setVisible: mock(),
    };
    const fittings = {
      frame: fittingFrame,
      displayWidth: 140,
      displayHeight: 100,
      setVisible: mock(),
    };

    const detail = hullDetail(ship as never, fittings as never);
    expect(detail).toBeDefined();

    const layer = body._children[0];
    const canvas = layer._children[0];
    expect(layer.style.zIndex).toBe('1');
    expect(ship.setVisible).toHaveBeenCalledWith(false);
    expect(fittings.setVisible).toHaveBeenCalledWith(false);

    // First sync draws the hull + fittings
    detail!.sync(true);
    expect(canvas._drawCalls.clearRect).toBe(1);
    expect(canvas._drawCalls.drawImage).toBe(2);
    expect(canvas.style.opacity).toBe('1');
    expect(canvas.style.visibility).toBe('visible');

    // Pure movement + fade update skips redraw and scales opacity by (1 - fade)
    ship.x = 340;
    detail!.sync(true, 0.4);
    expect(canvas._drawCalls.clearRect).toBe(1);
    expect(canvas.style.opacity).toBe('0.6');
    expect(canvas.style.transform).toContain('translate(340px,240px)');

    // Tint change alone triggers a repaint with multiply + destination-in mask
    ship.tintTopLeft = 0x79eeff;
    detail!.sync(true, 1);
    expect(canvas._drawCalls.clearRect).toBe(2);
    expect(canvas._drawCalls.fillRect).toBe(1);
    expect(canvas.style.opacity).toBe('0');
    expect(canvas.style.visibility).toBe('hidden');

    // Pose and equipment change triggers a repaint
    ship.frame = frameB;
    detail!.sync(false, 0);
    expect(canvas._drawCalls.clearRect).toBe(3);

    detail!.destroy();
    expect(layer._isRemoved()).toBe(true);
  });
});

describe('undock', () => {
  test('short undock fades detail in lockstep and invokes onComplete once', () => {
    installDom(2);
    setBackgroundMotion('still');

    const syncCalls: Array<{ equipped: boolean; fade: number | undefined }> = [];
    const alphas: number[] = [];
    const onComplete = mock();
    const shade = {
      setDepth() {
        return this;
      },
      clear() {
        return this;
      },
      fillStyle() {
        return this;
      },
      fillRect() {
        return this;
      },
    };
    const scene = {
      scale: { width: 1280, height: 720 },
      add: { graphics: () => shade },
    };
    const bay = {
      level: 1,
      pilot: {
        image: {
          setAlpha: (a: number) => alphas.push(a),
        },
      },
      detail: {
        sync: (equipped: boolean, fade?: number) => syncCalls.push({ equipped, fade }),
        destroy: mock(),
      },
    };

    const sequence = undock(scene as never, bay as never, onComplete);
    // Advance in 100 ms steps (undock clamps each frame delta to 100 ms; short duration is 500 ms)
    for (let i = 0; i < 6; i++) sequence.update(100);

    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(syncCalls.at(-1)?.fade).toBe(1);
    expect(alphas.at(-1)).toBe(0);

    // Restoring gameplay audio pause on destroy is safe even when never paused
    const setPaused = mock();
    const originalSetPaused = audioManager.setPaused.bind(audioManager);
    audioManager.setPaused = setPaused;
    try {
      sequence.destroy();
      expect(setPaused).not.toHaveBeenCalled();
    } finally {
      audioManager.setPaused = originalSetPaused;
    }
  });
});

describe('storage layer boundary', () => {
  test('forbids src/storage from importing higher layers while allowing config -> storage', () => {
    expect(checkLayerBoundary('src/storage/storedPreference.ts', 'src/config/shipHulls.ts', 'static')).toContain(
      'must not import config'
    );
    expect(checkLayerBoundary('src/storage/storedPreference.ts', 'src/systems/PlayerState.ts', 'static')).toContain(
      'must not import systems'
    );
    expect(checkLayerBoundary('src/config/shipHulls.ts', 'src/storage/storedPreference.ts', 'static')).toBeNull();
  });
});
