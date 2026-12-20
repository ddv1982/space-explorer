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
export const backdrop = (scene: Phaser.Scene, first: string, last: string) => [
  first,
  'surface-flow',
  last,
  'surface-air',
  scene.textures.exists('surface-cyclones') ? 'surface-cyclones' : 'surface-air',
];

// Let the browser decode the compressed plate away from the render step.
// The callback only hands over pixels. A late response cannot touch Phaser.
type Plate = HTMLImageElement | ImageBitmap;
type PlateReader = (url: string, ready: (image: Plate | null) => void, signal: AbortSignal) => void;

async function decode(url: string, signal: AbortSignal): Promise<Plate> {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(url);
  const blob = await response.blob();
  if (typeof createImageBitmap === 'function') {
    try {
      // ImageBitmap ignores the unpack flip Phaser applies to HTML images.
      return await createImageBitmap(blob, { imageOrientation: 'flipY', premultiplyAlpha: 'premultiply' });
    } catch {
      /* Fall back to the browser's image decoder using the same bytes. */
    }
  }
  const image = new Image();
  image.src = URL.createObjectURL(blob);
  try {
    await image.decode();
    return image;
  } finally {
    URL.revokeObjectURL(image.src);
  }
}

const readPlate: PlateReader = (url, ready, signal) => {
  void decode(url, signal).then(ready, () => ready(null));
};

// WebGL needs the source until texture eviction for context restoration.
function release(image?: Plate | null) {
  if (image && 'close' in image) image.close();
}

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
  const request = new AbortController();
  const resident: (Plate | undefined)[] = [];
  let decoded: Plate | null | undefined;
  const receive = (image: Plate | null) => {
    if (request.signal.aborted) release(image);
    else decoded = image;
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
      if (decoded) {
        // Phaser accepts a WebGL image source but types addImage as HTMLImageElement.
        if (scene.textures.addImage(plates[incoming], decoded as HTMLImageElement)) resident[incoming] = decoded;
        else release(decoded);
      }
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
        sky.setTextures(backdrop(scene, plates[first], plates[last]));
        const old = (last + 1) % 3;
        if (scene.textures.exists(plates[old])) scene.textures.remove(plates[old]);
        release(resident[old]);
        resident[old] = undefined;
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
      read(plateUrl(level, next), receive, request.signal);
    }
    state.pair = first;
    state.blend = first === last ? -1 : 0.19 + offsetTo(crossings[first], x) / 1240;
    return state;
  }
  stream.reconnect = resetRetry;
  stream.destroy = () => {
    request.abort();
    release(decoded);
    resident.forEach(release);
  };
  return stream;
}
