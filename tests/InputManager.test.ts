import { describe, expect, mock, test } from 'bun:test';

mock.module('phaser', () => ({
  default: {
    Input: {
      Keyboard: {
        JustDown: () => false,
        KeyCodes: {
          LEFT: 37,
          RIGHT: 39,
          UP: 38,
          DOWN: 40,
          SPACE: 32,
          ESC: 27,
          W: 87,
          A: 65,
          S: 83,
          D: 68,
          Q: 81,
        },
      },
    },
  },
}));

let autoFire = { touch: true, keyboard: false };
mock.module('../src/config/autoFireSettings', () => ({
  getAutoFireSettings: () => autoFire,
}));

const { InputManager } = await import('../src/systems/InputManager');

const touchDefaults = {
  isTouchSteeringActive: () => false,
  isSteeringFingerDown: () => false,
  isControlPointer: () => false,
  getDragDesiredVelocity: () => null,
  consumeGunSwapPress: () => false,
};

function createManager(
  scene: ReturnType<typeof createScene>,
  touchSteeringActive: boolean,
  steeringFingerDown: () => boolean = () => false
) {
  const inputManager = new InputManager();
  inputManager.create(scene, {
    ...touchDefaults,
    isTouchSteeringActive: () => touchSteeringActive,
    isSteeringFingerDown: steeringFingerDown,
    isControlPointer: () => false,
    getDragDesiredVelocity: () => null,
  });
  return inputManager;
}

function createKey() {
  return { isDown: false, timeDown: 0, ctrlKey: false, altKey: false, metaKey: false };
}

function createScene() {
  const keys = new Map<number, ReturnType<typeof createKey>>();
  return {
    keys,
    input: {
      activePointer: { id: 0, isDown: false },

      keyboard: {
        addKey: (code: number) => {
          const key = createKey();
          keys.set(code, key);
          return key;
        },
      },
    },
  };
}

describe('InputManager autofire settings', () => {
  test('touch autofire off fires only while the steering finger is down', () => {
    autoFire = { touch: false, keyboard: false };
    const scene = createScene();
    let fingerDown = false;
    const inputManager = createManager(scene, true, () => fingerDown);
    expect(inputManager.isFiring()).toBe(false);
    fingerDown = true;
    expect(inputManager.isFiring()).toBe(true);
    autoFire = { touch: true, keyboard: false };
  });

  test('a second finger tapping and lifting does not stop touch firing', () => {
    autoFire = { touch: false, keyboard: false };
    const scene = createScene();
    const inputManager = createManager(scene, true, () => true);
    // Phaser leaves activePointer on the lifted second finger.
    scene.input.activePointer.isDown = false;
    expect(inputManager.isFiring()).toBe(true);
    autoFire = { touch: true, keyboard: false };
  });

  test('keyboard autofire on fires without Space and follows a change made mid-run', () => {
    const scene = createScene();
    const inputManager = createManager(scene, false);
    expect(inputManager.isFiring()).toBe(false);
    autoFire = { touch: true, keyboard: true };
    expect(inputManager.isFiring()).toBe(true);
    autoFire = { touch: true, keyboard: false };
    expect(inputManager.isFiring()).toBe(false);
  });

  test('keyboard autofire does not leak into touch flight with touch autofire off', () => {
    autoFire = { touch: false, keyboard: true };
    const inputManager = createManager(createScene(), true);
    expect(inputManager.isFiring()).toBe(false);
    autoFire = { touch: true, keyboard: false };
  });
});

describe('InputManager touch momentum flight', () => {
  test('autofires while touch steering is active, even with no fire touch', () => {
    const scene = createScene();
    const inputManager = new InputManager();
    inputManager.create(scene, {
      ...touchDefaults,
      isTouchSteeringActive: () => true,
      isControlPointer: () => false,
      getDragDesiredVelocity: () => ({ vx: 12, vy: -3 }),
    });

    expect(inputManager.isFiring()).toBe(true);
    expect(inputManager.getTouchDesiredVelocity(0, 0, 0, 480)).toEqual({ vx: 12, vy: -3 });
  });

  test('a keyboard user on a touch device fires with Space or a held pointer, not automatically', () => {
    const scene = createScene();
    const inputManager = new InputManager();
    inputManager.create(scene, {
      ...touchDefaults,
      isTouchSteeringActive: () => false,
      isControlPointer: () => false,
      getDragDesiredVelocity: () => null,
    });

    expect(inputManager.isFiring()).toBe(false);
    scene.keys.get(32)!.isDown = true;
    expect(inputManager.isFiring()).toBe(true);
    expect(inputManager.getTouchDesiredVelocity(0, 0, 0, 480)).toBeNull();
  });
});

test('a brief pause press survives release before the next gameplay update', () => {
  const scene = createScene();
  const manager = new InputManager();
  manager.create(scene);
  const escape = scene.keys.get(27);
  if (!escape) throw new Error('Escape was not registered');
  expect(manager.consumePauseToggleRequest()).toBe(false);
  escape.timeDown = 100;
  escape.isDown = false;
  expect(manager.consumePauseToggleRequest()).toBe(true);
  expect(manager.consumePauseToggleRequest()).toBe(false);
  escape.timeDown = 200;
  escape.isDown = true;
  expect(manager.consumePauseToggleRequest()).toBe(true);
  expect(manager.consumePauseToggleRequest()).toBe(false);
  escape.timeDown = 0;
  escape.isDown = false;
  expect(manager.consumePauseToggleRequest()).toBe(false);
  escape.timeDown = 300;
  expect(manager.consumePauseToggleRequest()).toBe(true);
});

test('Q and the touch swap button each request one gun swap per press', () => {
  const scene = createScene();
  let buttonPresses = 0;
  const manager = new InputManager();
  manager.create(scene, {
    ...touchDefaults,
    consumeGunSwapPress: () => {
      const pressed = buttonPresses > 0;
      buttonPresses = 0;
      return pressed;
    },
  });
  const swapKey = scene.keys.get(81);
  if (!swapKey) throw new Error('Q was not registered');
  expect(manager.consumeGunSwapRequest()).toBe(false);
  swapKey.timeDown = 100;
  expect(manager.consumeGunSwapRequest()).toBe(true);
  expect(manager.consumeGunSwapRequest()).toBe(false);
  buttonPresses = 1;
  expect(manager.consumeGunSwapRequest()).toBe(true);
  expect(manager.consumeGunSwapRequest()).toBe(false);
  swapKey.timeDown = 200;
  swapKey.isDown = true;
  buttonPresses = 1;
  expect(manager.consumeGunSwapRequest()).toBe(true);
  expect(manager.consumeGunSwapRequest()).toBe(false);
  swapKey.isDown = false;
  expect(manager.consumeGunSwapRequest()).toBe(false);
});

test('modified shortcuts never queue a swap or pause, even after the modifier is released', () => {
  const scene = createScene();
  const manager = new InputManager();
  manager.create(scene);
  for (const modifier of ['altKey', 'metaKey', 'ctrlKey'] as const) {
    const swap = scene.keys.get(81)!;
    const pause = scene.keys.get(27)!;
    swap[modifier] = pause[modifier] = true;
    swap.timeDown++;
    pause.timeDown++;
    expect(manager.consumeGunSwapRequest()).toBe(false);
    expect(manager.consumePauseToggleRequest()).toBe(false);
    swap[modifier] = pause[modifier] = false;
    expect(manager.consumeGunSwapRequest()).toBe(false);
    expect(manager.consumePauseToggleRequest()).toBe(false);
  }
});

test('clicking an on-screen control does not fire the main gun', () => {
  autoFire = { touch: true, keyboard: false };
  const scene = createScene();
  let overControl = true;
  const inputManager = new InputManager();
  inputManager.create(scene, {
    ...touchDefaults,
    isTouchSteeringActive: () => false,
    isControlPointer: () => overControl,
  });
  scene.input.activePointer.isDown = true;
  expect(inputManager.isFiring()).toBe(false);
  overControl = false;
  expect(inputManager.isFiring()).toBe(true);
});
