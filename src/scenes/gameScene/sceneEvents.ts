import { GAME_SCENE_EVENTS, type GameSceneHandlers } from '@/systems/GameSceneEvents';

type Listener = GameSceneHandlers[keyof GameSceneHandlers];
interface SceneEvents {
  on(event: string, listener: Listener): void;
  off(event: string, listener: Listener): void;
}

/** Each session owns its listeners. Leave probes and other subscribers alone at shutdown. */
export function bindSceneEvents(events: SceneEvents, handlers: GameSceneHandlers) {
  const keys = Object.keys(GAME_SCENE_EVENTS) as (keyof GameSceneHandlers)[];
  for (const key of keys) events.on(GAME_SCENE_EVENTS[key], handlers[key]);
  return () => {
    for (const key of keys) events.off(GAME_SCENE_EVENTS[key], handlers[key]);
  };
}
