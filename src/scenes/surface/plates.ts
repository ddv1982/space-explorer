import type Phaser from 'phaser';
import { crossings, offsetTo, regionAt } from '@/systems/exploration/survey';

export const plates = ['surface-sky', 'surface-front', 'surface-refuge'];

export function plateUrl(level: number, index: number) {
  const file = index === 0 ? 'surfaces/' + level : 'regions/' + level + '-' + index;
  return '/assets/' + file + '.webp';
}

// The first and third bindings are the two regional paintings. All other
// samplers must survive a region swap, including a reversal during loading.
export const backdrop = (first: string, last: string) => [first, 'surface-flow', last, 'surface-basalt', 'surface-air'];

// Land with a single painting. Within a transition always protect both
// neighbours, even if the pilot stops or reverses while a file is in flight.
export function coastline(scene: Phaser.Scene, level: number, sky: Phaser.GameObjects.Shader) {
  let first = plates.findIndex((key) => scene.textures.exists(key));
  let last = first;
  let previous: number | undefined;
  let incoming = -1;
  let failed = -1;
  const state = { pair: first, blend: -1 };

  return (x: number) => {
    const motion = previous === undefined ? 0 : offsetTo(previous, x);
    previous = x;
    const here = regionAt(x);
    // While paused Phaser can finish a load and keep drawing the last
    // reflection. Only swap and evict when both shaders will update together.
    if (incoming >= 0 && !scene.load.isLoading()) {
      if (!scene.textures.exists(plates[incoming])) failed = incoming;
      else {
        const keep = here === first ? first : last;
        const before = (keep + 1) % 3 === incoming;
        first = before ? keep : incoming;
        last = before ? incoming : keep;
        sky.setTextures(backdrop(plates[first], plates[last]));
        const old = plates[(last + 1) % 3];
        if (scene.textures.exists(old)) scene.textures.remove(old);
      }
      incoming = -1;
    }
    const west = (here + 2) % 3;
    const ahead = offsetTo(x, crossings[here]);
    const behind = offsetTo(crossings[west], x);
    const next =
      here !== first && here !== last
        ? here
        : behind < 950 || (motion < 0 && behind < 2500)
          ? west
          : ahead < 950 || (motion > 0 && ahead < 2500)
            ? (here + 1) % 3
            : -1;
    if (next !== failed) failed = -1;
    if (incoming < 0 && next >= 0 && next !== failed && next !== first && next !== last) {
      incoming = next;
      scene.load.image(plates[next], plateUrl(level, next));
      scene.load.start();
    }
    state.pair = first;
    state.blend = first === last ? -1 : 0.19 + offsetTo(crossings[first], x) / 1240;
    return state;
  };
}
