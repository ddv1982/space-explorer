import type Phaser from 'phaser';
import { crossings, offsetTo, regionAt } from '@/systems/exploration/survey';

export const plates = ['surface-sky', 'surface-front', 'surface-refuge'];

export function plateUrl(level: number, index: number) {
  const file = index === 0 ? 'surfaces/' + level : 'regions/' + level + '-' + index;
  return '/assets/' + file + '.webp';
}

// Land with a single painting. Within a transition always protect both
// neighbours, even if the pilot stops or reverses while a file is in flight.
export function coastline(scene: Phaser.Scene, level: number, sky: Phaser.GameObjects.Shader) {
  let first = plates.findIndex((key) => scene.textures.exists(key));
  let last = first;
  let previous: number | undefined;
  let loading = false;
  let failed = -1;
  const state = { pair: first, blend: -1 };

  function request(index: number) {
    if (loading || index === failed || index === first || index === last) return;
    loading = true;
    scene.load.image(plates[index], plateUrl(level, index));
    scene.load.once('complete', () => {
      loading = false;
      if (!scene.textures.exists(plates[index])) {
        failed = index;
        return;
      }
      const here = regionAt(previous!);
      // A shortcut may have moved the pilot to the incoming region.
      const keep = here === first ? first : last;
      const before = (keep + 1) % 3 === index;
      first = before ? keep : index;
      last = before ? index : keep;
      sky.setTextures([plates[first], 'surface-flow', plates[last], 'surface-basalt']);
      const old = plates[(last + 1) % 3];
      if (scene.textures.exists(old)) scene.textures.remove(old);
    });
    scene.load.start();
  }
  return (x: number) => {
    const motion = previous === undefined ? 0 : offsetTo(previous, x);
    previous = x;
    const here = regionAt(x);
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
    if (next >= 0) request(next);
    state.pair = first;
    state.blend = first === last ? -1 : 0.19 + offsetTo(crossings[first], x) / 1240;
    return state;
  };
}
