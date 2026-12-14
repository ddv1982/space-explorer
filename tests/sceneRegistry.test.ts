import { describe, expect, mock, test } from 'bun:test';
import type Phaser from 'phaser';

mock.module('phaser', () => ({
  default: {
    Scenes: {
      Events: {
        SHUTDOWN: 'shutdown',
        DESTROY: 'destroy',
      },
    },
  },
}));

const { ensureSceneRegistered, startRegisteredScene } = await import('../src/scenes/sceneRegistry');

type MockSceneState = {
  addCalls: string[];
  startCalls: string[];
  callOrder: string[];
  missingSceneStartAttempts: number;
};

type MockManager = {
  keys: Record<string, unknown>;
  game: object | null;
  add: (key: string, sceneClass: unknown) => void;
};

function createMockManager(): { manager: MockManager; state: MockSceneState } {
  const keys: Record<string, unknown> = {};
  const state: MockSceneState = {
    addCalls: [],
    startCalls: [],
    callOrder: [],
    missingSceneStartAttempts: 0,
  };

  const manager: MockManager = {
    keys,
    game: {},
    add: (key: string, sceneClass: unknown) => {
      keys[key] = sceneClass;
      state.addCalls.push(key);
      state.callOrder.push(`add:${key}`);
    },
  };

  return { manager, state };
}

function createMockScene(shared?: { manager: MockManager; state: MockSceneState }): {
  scene: Phaser.Scene;
  state: MockSceneState;
  manager: MockManager;
  emit: (event: string) => void;
} {
  const { manager, state } = shared ?? createMockManager();
  const listeners = new Map<string, Set<() => void>>();

  const scene = {
    events: {
      once: (event: string, fn: () => void) => {
        const set = listeners.get(event) ?? new Set<() => void>();
        set.add(fn);
        listeners.set(event, set);
      },
      off: (event: string, fn: () => void) => {
        listeners.get(event)?.delete(fn);
      },
    },
    scene: {
      manager,
      add: (key: string, sceneClass: unknown) => manager.add(key, sceneClass),
      start: (key: string) => {
        if (!manager.keys[key]) {
          state.missingSceneStartAttempts += 1;
        }

        state.startCalls.push(key);
        state.callOrder.push(`start:${key}`);
      },
    },
  };

  const emit = (event: string): void => {
    const handlers = [...(listeners.get(event) ?? [])];
    listeners.delete(event);
    for (const handler of handlers) {
      handler();
    }
  };

  return {
    scene: scene as unknown as Phaser.Scene,
    state,
    manager,
    emit,
  };
}

async function flushMicrotasks(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
  await new Promise<void>((resolve) => {
    setTimeout(resolve, 0);
  });
}

describe('sceneRegistry', () => {
  test('deduplicates concurrent async registration per scene key', async () => {
    const { scene, state } = createMockScene();

    let resolveLoader: ((sceneClass: new () => Phaser.Scene) => void) | null = null;
    let loaderCalls = 0;

    const sceneLoaders = {
      TestSceneDedupe: () => {
        loaderCalls += 1;

        return new Promise<new () => Phaser.Scene>((resolve) => {
          resolveLoader = resolve;
        });
      },
    };

    const first = ensureSceneRegistered(scene, 'TestSceneDedupe', sceneLoaders);
    const second = ensureSceneRegistered(scene, 'TestSceneDedupe', sceneLoaders);

    expect(loaderCalls).toBe(1);
    expect(state.addCalls).toEqual([]);

    const SceneClass = class {} as unknown as new () => Phaser.Scene;
    (resolveLoader as ((sceneClass: new () => Phaser.Scene) => void) | null)?.(SceneClass);
    await Promise.all([first, second]);

    expect(state.addCalls).toEqual(['TestSceneDedupe']);
  });

  test('does not start scene when lazy loader fails', async () => {
    const { scene, state } = createMockScene();
    const originalConsoleError = console.error;
    const errorMessages: unknown[][] = [];

    console.error = (...args: unknown[]) => {
      errorMessages.push(args);
    };

    const sceneLoaders = {
      TestSceneFailure: async () => {
        throw new Error('loader failed');
      },
    };

    try {
      startRegisteredScene(scene, 'TestSceneFailure', sceneLoaders);
      await flushMicrotasks();

      expect(state.startCalls).toEqual([]);
      expect(state.missingSceneStartAttempts).toBe(0);
      expect(errorMessages.length).toBe(1);
    } finally {
      console.error = originalConsoleError;
    }
  });

  test('completes pending warm-up registration after originating scene shuts down so the next scene can start it', async () => {
    const shared = createMockManager();
    const menu = createMockScene(shared);
    const prologue = createMockScene(shared);

    let resolvePrologue: ((sceneClass: new () => Phaser.Scene) => void) | null = null;
    let resolveGame: ((sceneClass: new () => Phaser.Scene) => void) | null = null;
    const sceneLoaders = {
      Prologue: () =>
        new Promise<new () => Phaser.Scene>((resolve) => {
          resolvePrologue = resolve;
        }),
      Game: () =>
        new Promise<new () => Phaser.Scene>((resolve) => {
          resolveGame = resolve;
        }),
    };

    const originalConsoleWarn = console.warn;
    const warnings: unknown[][] = [];
    console.warn = (...args: unknown[]) => {
      warnings.push(args);
    };

    try {
      // Menu starts idle warm-up for both Prologue and Game.
      const menuPrologueWarmup = ensureSceneRegistered(menu.scene, 'Prologue', sceneLoaders);
      const menuGameWarmup = ensureSceneRegistered(menu.scene, 'Game', sceneLoaders);

      // Prologue finishes first; Menu starts Prologue and shuts down while Game is still pending.
      const PrologueClass = class {} as unknown as new () => Phaser.Scene;
      (resolvePrologue as ((sceneClass: new () => Phaser.Scene) => void) | null)?.(PrologueClass);
      await menuPrologueWarmup;
      startRegisteredScene(menu.scene, 'Prologue', sceneLoaders);
      await flushMicrotasks();
      menu.emit('shutdown');

      // Prologue warms up Game and the player immediately skips intro before Game resolves.
      const prologueGameWarmup = ensureSceneRegistered(prologue.scene, 'Game', sceneLoaders);
      startRegisteredScene(prologue.scene, 'Game', sceneLoaders);

      const GameClass = class {} as unknown as new () => Phaser.Scene;
      (resolveGame as ((sceneClass: new () => Phaser.Scene) => void) | null)?.(GameClass);
      await Promise.all([menuGameWarmup, prologueGameWarmup]);
      await flushMicrotasks();

      expect(shared.state.addCalls).toEqual(['Prologue', 'Game']);
      expect(shared.state.startCalls).toEqual(['Prologue', 'Game']);
      expect(shared.state.missingSceneStartAttempts).toBe(0);
      expect(warnings).toEqual([]);
    } finally {
      console.warn = originalConsoleWarn;
    }
  });

  test('cancels a stale startRegisteredScene when the calling scene shuts down before loading completes', async () => {
    const shared = createMockManager();
    const menu = createMockScene(shared);

    let resolveGame: ((sceneClass: new () => Phaser.Scene) => void) | null = null;
    const sceneLoaders = {
      Game: () =>
        new Promise<new () => Phaser.Scene>((resolve) => {
          resolveGame = resolve;
        }),
    };

    startRegisteredScene(menu.scene, 'Game', sceneLoaders);
    menu.emit('shutdown');

    const GameClass = class {} as unknown as new () => Phaser.Scene;
    (resolveGame as ((sceneClass: new () => Phaser.Scene) => void) | null)?.(GameClass);
    await flushMicrotasks();

    expect(shared.state.addCalls).toEqual(['Game']);
    expect(shared.state.startCalls).toEqual([]);
  });

  test('skips registration if the scene manager is destroyed before the loader resolves', async () => {
    const shared = createMockManager();
    const menu = createMockScene(shared);

    let resolveGame: ((sceneClass: new () => Phaser.Scene) => void) | null = null;
    const sceneLoaders = {
      Game: () =>
        new Promise<new () => Phaser.Scene>((resolve) => {
          resolveGame = resolve;
        }),
    };

    const pending = ensureSceneRegistered(menu.scene, 'Game', sceneLoaders);
    shared.manager.game = null;

    const GameClass = class {} as unknown as new () => Phaser.Scene;
    (resolveGame as ((sceneClass: new () => Phaser.Scene) => void) | null)?.(GameClass);
    await pending;

    expect(shared.state.addCalls).toEqual([]);
  });
});
