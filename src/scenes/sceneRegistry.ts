import Phaser from 'phaser';
import { showLoadRetry } from '@/ui/loadRetry';
import { exhausted, moduleRequest } from './shared/moduleRequest';

type SceneConstructor = new () => Phaser.Scene;
type SceneLoader = () => Promise<SceneConstructor>;
type SceneLoaderMap = Readonly<Record<string, SceneLoader>>;

const lazySceneLoaders: SceneLoaderMap = {
  Surface: moduleRequest(async () => (await import('./SurfaceScene')).SurfaceScene, 3),
  Prologue: moduleRequest(async () => (await import('./PrologueScene')).PrologueScene, 3),
  Game: moduleRequest(async () => (await import('./GameScene')).GameScene, 3),
  // These transitions may be the only way forward with unsaved progress.
  Passage: moduleRequest(async () => (await import('./PassageScene')).PassageScene),
  PlanetIntermission: moduleRequest(async () => (await import('./PlanetIntermissionScene')).PlanetIntermissionScene),
  GameOver: moduleRequest(async () => (await import('./GameOverScene')).GameOverScene),
  Epilogue: moduleRequest(async () => (await import('./EpilogueScene')).EpilogueScene),
  Victory: moduleRequest(async () => (await import('./VictoryScene')).VictoryScene),
};

const registrations = new WeakMap<Phaser.Scenes.SceneManager, Map<string, Promise<void>>>();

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

  let pending = registrations.get(manager);
  if (!pending) {
    pending = new Map();
    registrations.set(manager, pending);
  }
  const existing = pending.get(key);
  if (existing) return existing;
  const registration = loadScene().then((sceneClass) => {
    if (!isManagerDestroyed(manager) && !hasScene(manager, key)) addScene(manager, scene, key, sceneClass);
  });
  pending.set(key, registration);
  try {
    await registration;
  } finally {
    pending.delete(key);
  }
};

/** Commit only while the scene that requested the transition still owns it. */
export async function prepareScene(scene: Phaser.Scene, key: string, loaders = lazySceneLoaders, retry?: () => void) {
  const manager = scene.scene?.manager;
  if (!manager || isManagerDestroyed(manager)) return;
  globalThis.document?.getElementById('scene-load-failure')?.remove();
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
    if (retry && failure !== exhausted) showLoadRetry(scene, key, retry);
    else {
      // The intro has no live menu left; no combat has started yet.
      if (retry && scene.scene.key === 'Prologue') scene.scene.start('Menu');
      announceSceneLoadFailure(key, failure);
    }
    return false;
  }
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
    banner.textContent = error === exhausted ? `${key} unavailable in this tab.` : `Unable to open ${key}. Try again.`;
  }

  if (error !== undefined) {
    console.error(`[sceneRegistry] Failed to register scene "${key}"`, error);
    return;
  }

  console.warn(`[sceneRegistry] Scene "${key}" is not registered and cannot be started`);
}
