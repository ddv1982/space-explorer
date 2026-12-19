import type Phaser from 'phaser';
import { crossings, offsetTo, regionAt } from '@/systems/exploration/survey';

export const grotto = '/assets/regions/grotto.webp';
export const plates = ['surface-sky', 'surface-front', 'surface-refuge'];

export function plateUrl(level: number, index: number) {
  const file = index === 0 ? 'surfaces/' + level : 'regions/' + level + '-' + index;
  return '/assets/' + file + '.webp';
}

// The first and third bindings are the two regional paintings. All other
// samplers must survive a region swap, including a reversal during loading.
export const backdrop = (first: string, last: string) => [first, 'surface-flow', last, 'surface-air'];

// Let the browser decode the compressed plate away from the render step.
// The callback only hands over pixels. A late response cannot touch Phaser.
type PlateReader = (url: string, ready: (image: HTMLImageElement | null) => void) => void;
const readPlate: PlateReader = (url, ready) => {
  const image = new Image();
  image.decoding = 'async';
  image.src = url;
  image.decode().then(
    () => ready(image),
    () => ready(null)
  );
};

// Land with a single painting. Within a transition always protect both
// neighbours, even if the pilot stops or reverses while a file is in flight.
export function coastline(
  scene: Phaser.Scene,
  level: number,
  sky: Phaser.GameObjects.Shader,
  initial: number,
  read: PlateReader = readPlate
) {
  let first = initial;
  let last = first;
  let previous: number | undefined;
  let incoming = -1;
  let decoded: HTMLImageElement | null | undefined;
  const receive = (image: HTMLImageElement | null) => {
    decoded = image;
  };
  let failed = -1;
  let attempts = 0;
  let retryAt = 0;
  function resetRetry() {
    failed = -1;
    attempts = 0;
    retryAt = 0;
  }
  const state = { pair: first, blend: -1 };

  function stream(x: number) {
    const motion = previous === undefined ? 0 : offsetTo(previous, x);
    previous = x;
    const here = regionAt(x);
    // Swap only on the next live frame so a paused shader never samples an evicted texture.
    if (decoded !== undefined) {
      if (decoded) scene.textures.addImage(plates[incoming], decoded);
      decoded = undefined;
      if (!scene.textures.exists(plates[incoming])) {
        failed = incoming;
        // Space out retries while the same painting is needed. No timers
        // or loader callbacks can outlive the visit or swap a paused view.
        retryAt = attempts < 3 ? scene.time.now + 1000 * 3 ** attempts : Infinity;
        attempts++;
      } else {
        resetRetry();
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
    if (failed >= 0 && next !== failed) resetRetry();
    if (incoming < 0 && next >= 0 && next !== first && next !== last && scene.time.now >= retryAt) {
      incoming = next;
      read(plateUrl(level, next), receive);
    }
    state.pair = first;
    state.blend = first === last ? -1 : 0.19 + offsetTo(crossings[first], x) / 1240;
    return state;
  }
  stream.reconnect = resetRetry;
  return stream;
}
