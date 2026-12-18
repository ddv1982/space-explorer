import Phaser from 'phaser';
import { showLoadRetry } from '@/ui/loadRetry';

type SceneConstructor = new () => Phaser.Scene;
type SceneLoader = () => Promise<SceneConstructor>;
type SceneLoaderMap = Readonly<Record<string, SceneLoader>>;

const lazySceneLoaders: SceneLoaderMap = {
  Surface: async () => (await import('./SurfaceScene')).SurfaceScene,
  Prologue: async () => (await import('./PrologueScene')).PrologueScene,
  Passage: async () => (await import('./PassageScene')).PassageScene,
  Game: async () => (await import('./GameScene')).GameScene,
  PlanetIntermission: async () => (await import('./PlanetIntermissionScene')).PlanetIntermissionScene,
  GameOver: async () => (await import('./GameOverScene')).GameOverScene,
  Epilogue: async () => (await import('./EpilogueScene')).EpilogueScene,
  Victory: async () => (await import('./VictoryScene')).VictoryScene,
};

const pendingLoads = new WeakMap<Phaser.Scenes.SceneManager, Map<string, Promise<void>>>();

const getPendingLoadsForManager = (manager: Phaser.Scenes.SceneManager): Map<string, Promise<void>> => {
  const managerPendingLoads = pendingLoads.get(manager);

  if (managerPendingLoads) {
    return managerPendingLoads;
  }

  const nextPendingLoads = new Map<string, Promise<void>>();
  pendingLoads.set(manager, nextPendingLoads);
  return nextPendingLoads;
};

const isManagerDestroyed = (manager: Phaser.Scenes.SceneManager): boolean => {
  return (manager as Phaser.Scenes.SceneManager & { game?: unknown }).game === null;
};

const hasScene = (manager: Phaser.Scenes.SceneManager, key: string): boolean => {
  const sceneKeys = (manager as Phaser.Scenes.SceneManager & { keys?: Record<string, unknown> }).keys;
  return Boolean(sceneKeys?.[key]);
};

const addScene = (
  manager: Phaser.Scenes.SceneManager,
  scene: Phaser.Scene,
  key: string,
  sceneClass: SceneConstructor
): void => {
  if (typeof manager.add === 'function') {
    manager.add(key, sceneClass, false);
    return;
  }

  scene.scene?.add(key, sceneClass, false);
};

export const ensureSceneRegistered = async (
  scene: Phaser.Scene,
  key: string,
  sceneLoaders: SceneLoaderMap = lazySceneLoaders
): Promise<void> => {
  const manager = scene.scene?.manager;
  if (!manager || isManagerDestroyed(manager) || hasScene(manager, key)) {
    return;
  }

  const loadScene = sceneLoaders[key];
  if (!loadScene) {
    return;
  }

  const managerPendingLoads = getPendingLoadsForManager(manager);
  const pending = managerPendingLoads.get(key);
  if (pending) {
    return pending;
  }

  const loadingTask = loadScene()
    .then((sceneClass) => {
      if (!isManagerDestroyed(manager) && !hasScene(manager, key)) {
        addScene(manager, scene, key, sceneClass);
      }
    })
    .finally(() => {
      managerPendingLoads.delete(key);
    });

  managerPendingLoads.set(key, loadingTask);
  return loadingTask;
};

/** Commit only while the scene that requested the transition still owns it. */
export async function prepareScene(scene: Phaser.Scene, key: string, loaders = lazySceneLoaders, retry?: () => void) {
  const manager = scene.scene?.manager;
  if (!manager || isManagerDestroyed(manager)) return;
  let cancelled = false;
  const cancel = () => {
    cancelled = true;
  };
  const { SHUTDOWN, DESTROY } = Phaser.Scenes.Events;
  scene.events.once(SHUTDOWN, cancel);
  scene.events.once(DESTROY, cancel);
  let failure: unknown;
  try {
    await ensureSceneRegistered(scene, key, loaders);
  } catch (error) {
    failure = error;
  } finally {
    scene.events.off(SHUTDOWN, cancel);
    scene.events.off(DESTROY, cancel);
  }
  if (cancelled || isManagerDestroyed(manager)) return;
  if (!hasScene(manager, key)) {
    if (retry) showLoadRetry(scene, key, retry);
    else announceSceneLoadFailure(key, failure);
    return false;
  }
  globalThis.document?.getElementById('scene-load-failure')?.remove();
  return true;
}

export async function startRegisteredScene(
  scene: Phaser.Scene,
  key: string,
  loaders = lazySceneLoaders,
  data?: object
) {
  const ready = await prepareScene(scene, key, loaders);
  if (ready) scene.scene.start(key, data);
  return ready;
}

// A one-way exit has no live menu left to press again. Retry only the
// download and startup, never the crossing, awards or departure sequence.
export async function advanceScene(scene: Phaser.Scene, key: string, data?: object) {
  const ready = await prepareScene(scene, key, undefined, () => void advanceScene(scene, key, data));
  if (ready) scene.scene.start(key, data);
}

function announceSceneLoadFailure(key: string, error?: unknown): void {
  const documentRef = globalThis.document;
  const root = documentRef?.getElementById('game-root');
  if (root) {
    let banner = documentRef.getElementById('scene-load-failure');
    if (!banner) {
      banner = documentRef.createElement('p');
      banner.id = 'scene-load-failure';
      banner.setAttribute('role', 'alert');
      root.appendChild(banner);
    }
    banner.textContent = `Unable to open ${key}. Try again or reload.`;
  }

  if (error !== undefined) {
    console.error(`[sceneRegistry] Failed to register scene "${key}"`, error);
    return;
  }

  console.warn(`[sceneRegistry] Scene "${key}" is not registered and cannot be started`);
}
