import { describe, expect, mock, test } from 'bun:test';
import { mockPhaserModule } from './helpers/phaserMock';
import {
  initHardwareKeyboardDetection,
  resetHardwareKeyboardDetection,
} from '../src/systems/hardwareKeyboardDetection';

mockPhaserModule();
const { default: Phaser } = await import('phaser');
let touchDevice = true;
mock.module('../src/utils/device', () => ({
  isTouchMobileDevice: () => touchDevice,
  prefersReducedMotion: () => false,
}));

const { MobileControls } = await import('../src/systems/MobileControls');

/** Any game object call chains back to the same stub. */
function chainable(target: Record<string, unknown> = {}): Record<string, unknown> {
  const proxy: Record<string, unknown> = new Proxy(target, {
    get: (object, key) => (key in object ? object[key as string] : () => proxy),
  });
  return proxy;
}

function createScene(viewport = { x: 0, y: 0, width: 390, height: 844 }) {
  const handlers = new Map<string, Array<(pointer: unknown) => void>>();
  const keys: { frame: string; visible: boolean; x: number; y: number }[] = [];
  const image = (_x: number, _y: number, _texture: string, frame: string) => {
    const state = { frame, visible: true, x: 0, y: 0 };
    keys.push(state);
    const sprite = chainable({
      setFrame(value: string) {
        state.frame = value;
        return sprite;
      },
      setVisible(value: boolean) {
        state.visible = value;
        return sprite;
      },
      setPosition(x: number, y: number) {
        Object.assign(state, { x, y });
        return sprite;
      },
    });
    return sprite;
  };
  /** Each control key's `pointerdown` handler, in creation order: pause, then swap. */
  const keyTaps: Array<(pointer: unknown) => void> = [];
  /** Tweens still running: the swap-hint pulse is the only one. */
  const tweens = new Set<object>();
  const zone = (): Record<string, unknown> => {
    const target: Record<string, unknown> = {};
    target.on = (_event: string, handler: (pointer: unknown) => void, context: unknown) => {
      keyTaps.push((pointer) => handler.call(context, pointer));
      return proxy;
    };
    const proxy = chainable(target);
    return proxy;
  };
  const scene = Object.assign(new Phaser.Scene(), {
    textures: { exists: () => true },
    add: { graphics: () => chainable(), image, zone, circle: () => chainable() },
    input: {
      manager: { pointersTotal: 3 },
      addPointer: () => {},
      on: (event: string, handler: (pointer: unknown) => void) => {
        handlers.set(event, [...(handlers.get(event) ?? []), handler]);
      },
      off: (event: string, handler: (pointer: unknown) => void) => {
        handlers.set(
          event,
          (handlers.get(event) ?? []).filter((candidate) => candidate !== handler)
        );
      },
    },
    scale: { getViewPort: () => viewport },
    tweens: {
      add: () => {
        const tween = { remove: () => tweens.delete(tween) };
        tweens.add(tween);
        return tween;
      },
    },
  });
  const emit = (event: string, pointer: { id: number; x: number; y: number; wasTouch?: boolean }) => {
    for (const handler of handlers.get(event) ?? []) handler({ wasTouch: true, ...pointer });
  };
  const tapKey = (index: number, pointer: { id: number; x: number; y: number }) => {
    emit('pointerdown', pointer);
    keyTaps[index]({ wasTouch: true, ...pointer });
  };
  return { scene, emit, tapKey, viewport, tweens, keys };
}

function createControls(viewport?: { x: number; y: number; width: number; height: number }) {
  const harness = createScene(viewport);
  const controls = new MobileControls().create(harness.scene);
  return { controls, ...harness };
}

// Pause button centre for a 390-wide viewport: right - 22 - 22, top + 84 + 22.
const PAUSE = { x: 346, y: 106 };
// The swap key sits 44 px + a 14 px gap under it.
const SWAP = { x: 346, y: 164 };
const SWAP_KEY = 1;

describe('MobileControls relative drag', () => {
  test('a consumed key carries legends into the next flight without taking over steering', () => {
    const target = new EventTarget();
    initHardwareKeyboardDetection(target);
    try {
      target.addEventListener('keydown', (event) => event.stopImmediatePropagation(), { capture: true });
      target.dispatchEvent(new Event('keydown'));
      const { controls, keys } = createControls();
      expect(controls.isTouchSteeringActive()).toBe(true);
      expect(controls.showsTouchHints()).toBe(false);
      expect(keys[0]).toMatchObject({ ...PAUSE, frame: 'pauseEsc' });
      controls.destroy();
    } finally {
      resetHardwareKeyboardDetection();
    }
  });

  test('touch steering is active until a hardware keyboard takes over, and a touch hands it back', () => {
    const { controls, emit } = createControls();
    expect(controls.isTouchSteeringActive()).toBe(true);
    emit('pointerdown', { id: 1, x: 200, y: 700 });
    controls.setTouchSteeringSuppressed(true);
    expect(controls.isTouchSteeringActive()).toBe(false);
    expect(controls.getDragDesiredVelocity(195, 760, 0, 480)).toBeNull();
    controls.setTouchSteeringSuppressed(false);
    expect(controls.isTouchSteeringActive()).toBe(true);
  });

  test('ship follows the finger movement relative to where the drag began', () => {
    const { controls, emit } = createControls();
    emit('pointerdown', { id: 1, x: 200, y: 700 });
    expect(controls.getDragDesiredVelocity(195, 760, 0, 480)).toEqual({ vx: 0, vy: 0 });
    emit('pointermove', { id: 1, x: 260, y: 700 });
    const velocity = controls.getDragDesiredVelocity(195, 760, 0, 480);
    // A 60 px gap: speed is what the brakes can shed over it, so the ship does not overshoot.
    expect(velocity?.vx).toBeCloseTo(Math.sqrt(2 * 600 * 60), 6);
    expect(velocity?.vy).toBe(0);
  });

  test('finger movement before the first ship update still counts toward the drag', () => {
    const { controls, emit } = createControls();
    emit('pointerdown', { id: 1, x: 100, y: 700 });
    emit('pointermove', { id: 1, x: 160, y: 700 });
    const velocity = controls.getDragDesiredVelocity(195, 760, 0, 480);
    // A 60 px gap: speed is what the brakes can shed over it, so the ship does not overshoot.
    expect(velocity?.vx).toBeCloseTo(Math.sqrt(2 * 600 * 60), 6);
    expect(velocity?.vy).toBe(0);
  });

  test('a mouse or trackpad press never starts a touch drag', () => {
    const { controls, emit } = createControls();
    emit('pointerdown', { id: 5, x: 200, y: 700, wasTouch: false });
    expect(controls.getDragDesiredVelocity(195, 760, 0, 480)).toBeNull();
    expect(controls.isControlPointer({ id: 5 })).toBe(false);
  });

  test('a pause-button touch never starts a drag', () => {
    const { controls, emit } = createControls();
    emit('pointerdown', { id: 4, ...PAUSE });
    expect(controls.getDragDesiredVelocity(195, 760, 0, 480)).toBeNull();
  });

  test('a second finger while dragging does not steer', () => {
    const { controls, emit } = createControls();
    emit('pointerdown', { id: 1, x: 200, y: 700 });
    controls.getDragDesiredVelocity(195, 760, 0, 480);
    emit('pointerdown', { id: 2, x: 50, y: 300 });
    emit('pointermove', { id: 2, x: 10, y: 100 });
    expect(controls.getDragDesiredVelocity(195, 760, 0, 480)).toEqual({ vx: 0, vy: 0 });
    expect(controls.isControlPointer({ id: 2 })).toBe(false);
    expect(controls.isControlPointer({ id: 1 })).toBe(true);
  });

  test('lifting and touching again re-anchors without a jump', () => {
    const { controls, emit } = createControls();
    emit('pointerdown', { id: 1, x: 200, y: 700 });
    controls.getDragDesiredVelocity(195, 760, 0, 480);
    emit('pointermove', { id: 1, x: 300, y: 700 });
    emit('pointerup', { id: 1, x: 300, y: 700 });
    expect(controls.getDragDesiredVelocity(295, 760, 0, 480)).toBeNull();
    emit('pointerdown', { id: 3, x: 20, y: 200 });
    expect(controls.getDragDesiredVelocity(295, 760, 0, 480)).toEqual({ vx: 0, vy: 0 });
  });

  test('a respawned ship re-anchors to the held finger instead of flying back', () => {
    const { controls, emit } = createControls();
    emit('pointerdown', { id: 1, x: 200, y: 700 });
    controls.getDragDesiredVelocity(100, 400, 0, 480);
    emit('pointermove', { id: 1, x: 220, y: 700 });
    // New spawn generation at the spawn point: no pull back toward the old ship position.
    expect(controls.getDragDesiredVelocity(195, 760, 1, 480)).toEqual({ vx: 0, vy: 0 });
  });

  test('drag target stays inside the viewport after it shrinks', () => {
    const { controls, emit, viewport } = createControls({ x: 0, y: 0, width: 844, height: 390 });
    emit('pointerdown', { id: 1, x: 400, y: 200 });
    controls.getDragDesiredVelocity(700, 300, 0, 480);
    emit('pointermove', { id: 1, x: 800, y: 200 });
    viewport.width = 390;
    viewport.height = 844;
    // Ship already at the new right margin: it must not be pushed further off-screen.
    expect(controls.getDragDesiredVelocity(372, 300, 0, 480)).toEqual({ vx: 0, vy: 0 });
  });
});

describe('MobileControls gun-swap key', () => {
  test('keyboard legends stay at the same anchors after touch takeover, including alternate home guns', () => {
    const { controls, keys, tapKey, emit } = createControls();
    const [pause, swap] = keys;
    expect(pause).toMatchObject({ ...PAUSE, frame: 'pause' });
    expect(swap.visible).toBe(false);
    controls.setGunChargeState('scatter', 1, true, 'scatter');
    expect(swap).toMatchObject({ ...SWAP, frame: 'swap', visible: true });
    controls.setTouchSteeringSuppressed(true);
    expect(pause).toMatchObject({ ...PAUSE, frame: 'pauseEsc' });
    expect(swap).toMatchObject({ ...SWAP, frame: 'swapQ' });
    tapKey(SWAP_KEY, { id: 2, ...SWAP });
    controls.setTouchSteeringSuppressed(false);
    expect(controls.isTouchSteeringActive()).toBe(true);
    expect(controls.showsTouchHints()).toBe(false);
    expect(swap.frame).toBe('swapActiveQ');
    expect(controls.isSteeringFingerDown()).toBe(false);
    expect(controls.consumeGunSwapPress()).toBe(true);
    expect(controls.consumeGunSwapPress()).toBe(false);
    controls.setGunChargeState('lance', 0.1, false, 'scatter');
    expect(swap.frame).toBe('swapDrainActiveQ');
    emit('pointerup', { id: 2, ...SWAP });
    expect(swap.frame).toBe('swapDrainQ');
    controls.setGunChargeState('scatter', 0.01, false, 'scatter');
    expect(swap.frame).toBe('swapDimQ');
    controls.setBlocked(true);
    expect(swap.visible).toBe(false);
    controls.setBlocked(false);
    expect(swap).toMatchObject({ ...SWAP, frame: 'swapDimQ', visible: true });
    controls.setGunChargeState('scatter', 1, false, 'scatter');
    expect(swap.frame).toBe('swapQ');
    controls.destroy();
  });

  test('a tap requests one swap, only from sector 3 where there is a gun to swap', () => {
    const { controls, tapKey } = createControls();
    tapKey(SWAP_KEY, { id: 4, ...SWAP });
    expect(controls.consumeGunSwapPress()).toBe(false);

    controls.setGunChargeState('lance', 1, false);
    tapKey(SWAP_KEY, { id: 4, ...SWAP });
    expect(controls.consumeGunSwapPress()).toBe(true);
    expect(controls.consumeGunSwapPress()).toBe(false);
    expect(controls.isControlPointer({ id: 4 })).toBe(true);
  });

  test('the swap key never starts a drag, and its spot steers again when there is no key', () => {
    const { controls, emit } = createControls();
    controls.setGunChargeState('scatter', 0.5, false);
    emit('pointerdown', { id: 4, ...SWAP });
    expect(controls.getDragDesiredVelocity(195, 760, 0, 480)).toBeNull();
    emit('pointerup', { id: 4, ...SWAP });

    controls.setGunChargeState(null, 0, false);
    emit('pointerdown', { id: 5, ...SWAP });
    expect(controls.getDragDesiredVelocity(195, 760, 0, 480)).toEqual({ vx: 0, vy: 0 });
  });

  test('pausing drops a tap that has not been handled yet', () => {
    const { controls, tapKey } = createControls();
    controls.setGunChargeState('lance', 1, false);
    tapKey(SWAP_KEY, { id: 4, ...SWAP });
    controls.setBlocked(true);
    expect(controls.consumeGunSwapPress()).toBe(false);
  });

  test('the swap hint pulses only while asked for, and stops with the controls', () => {
    const { controls, tweens } = createControls();
    expect(controls.showsTouchHints()).toBe(true);
    controls.setGunChargeState('lance', 1, true);
    expect(tweens.size).toBe(1);
    controls.setGunChargeState('lance', 1, true);
    expect(tweens.size).toBe(1);
    controls.setGunChargeState('scatter', 0.9, false);
    expect(tweens.size).toBe(0);

    controls.setGunChargeState('lance', 1, true);
    controls.destroy();
    expect(tweens.size).toBe(0);
  });
});

test('desktop and hybrid pointer keys work without enabling touch steering or autofire', () => {
  touchDevice = false;
  try {
    const { controls, tapKey, emit, keys } = createControls();
    expect(keys[0].frame).toBe('pauseEsc');
    expect(controls.isEnabled()).toBe(true);
    expect(controls.isTouchSteeringActive()).toBe(false);
    expect(controls.showsTouchHints()).toBe(false);
    tapKey(SWAP_KEY, { id: 0, ...SWAP });
    expect(controls.consumeGunSwapPress()).toBe(false);
    controls.setGunChargeState('lance', 1, false);
    expect(keys[1].frame).toBe('swapQ');
    tapKey(SWAP_KEY, { id: 0, ...SWAP });
    expect(controls.consumeGunSwapPress()).toBe(true);
    expect(controls.consumeGunSwapPress()).toBe(false);
    expect(controls.isControlPointer({ id: 0 })).toBe(true);
    emit('pointerup', { id: 0, ...SWAP });
    expect(controls.isControlPointer({ id: 0 })).toBe(false);
    controls.setBlocked(true);
    tapKey(SWAP_KEY, { id: 0, ...SWAP });
    expect(controls.consumeGunSwapPress()).toBe(false);
    controls.setBlocked(false);
    let paused = false;
    controls.setPauseButtonHandler(() => {
      paused = true;
    });
    tapKey(0, { id: 0, ...PAUSE });
    expect(paused).toBe(true);
    emit('pointerdown', { id: 2, x: 100, y: 700, wasTouch: false });
    expect(controls.getDragDesiredVelocity(195, 760, 0, 480)).toBeNull();
    controls.destroy();
  } finally {
    touchDevice = true;
  }
});
