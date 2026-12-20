import { getVisualQualityProfile, type VisualQualityTier } from '@/config/visualQuality';
import { runtimePerformanceBudget, shouldRenderRuntimeSecondaryEffects } from '@/systems/RuntimePerformanceBudget';
import type Phaser from 'phaser';
import { crossings, offsetTo, regionAt } from '@/systems/exploration/survey';

export const grotto = '/assets/regions/grotto.webp';
export const plates = ['surface-sky', 'surface-front', 'surface-refuge'];

export function skyResolution(
  tier: VisualQualityTier,
  width: number,
  height: number,
  limit: number,
  saveData: boolean,
  touch = false
) {
  if (tier === 'low') return 1024;
  if (limit < 4096 || saveData || (touch && tier === 'auto')) return 1776;
  if (touch) return 2560;
  // Bound fill on narrow screens. The dome renders a cropped view of the panorama.
  const extent = Math.max(width, Math.min(height * 2, width * 1.5));
  if (tier === 'ultra') return extent > 2560 ? 4096 : 2560;
  if (extent <= 1800) return 1776;
  return extent > 2600 ? 3072 : 2304;
}

export function skyWidth(scene: Phaser.Scene) {
  const { width, height } = scene.game.canvas;
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  return skyResolution(
    getVisualQualityProfile().tier,
    width,
    height,
    'getMaxTextureSize' in scene.renderer ? scene.renderer.getMaxTextureSize() : 0,
    !!connection?.saveData,
    window.matchMedia('(pointer: coarse)').matches
  );
}

// Match the camera's physical pixels per world unit. At 1080p the
// standard sprites already cover the rover and landing struts. Large
// 1× panels can still use the full sheets at native 4K.
export function detailedVehicles({ width, height }: { width: number; height: number }) {
  return Math.min(width / 560, height / 640) >= 2;
}

export function detailUrl(level: number, index: number) {
  return '/assets/hd/' + level + '-' + index + '.webp';
}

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
type PlateReader = (url: string, ready: (image: Plate | null) => void, signal: AbortSignal, width?: number) => void;

async function decode(url: string, signal: AbortSignal, width?: number): Promise<Plate> {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(url);
  const blob = await response.blob();
  if (typeof createImageBitmap === 'function') {
    try {
      // ImageBitmap ignores the unpack flip Phaser applies to HTML images.
      return await createImageBitmap(blob, {
        imageOrientation: 'flipY',
        premultiplyAlpha: 'premultiply',
        ...(width && width < 4096
          ? { resizeWidth: width, resizeHeight: width / 2, resizeQuality: 'high' as const }
          : {}),
      });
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

const readPlate: PlateReader = (url, ready, signal, width) => {
  void decode(url, signal, width).then(ready, () => ready(null));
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
  read: PlateReader = readPlate,
  detail = sky.width > 1776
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
  // Standard plates always have priority. A slow or missing enhancement
  // cannot delay arrival, a reversal or the next standard dissolve.
  // The decoder can size Auto's upload off-thread. The full source remains
  // available for Ultra and browsers that lack bitmap resizing.
  const detailWidth = getVisualQualityProfile().tier === 'ultra' ? 4096 : 3072;
  const attempted = new Set<number>();
  let upgrading = -1;
  let enhancement: Plate | null | undefined;
  const receiveDetail = (image: Plate | null) => {
    if (request.signal.aborted) release(image);
    else enhancement = image;
  };
  function upgrade(here: number, next: number) {
    // Never stack an optional image upload on a density transition.
    if (runtimePerformanceBudget.settling || !shouldRenderRuntimeSecondaryEffects()) return;
    if (enhancement !== undefined) {
      const key = plates[upgrading];
      const staging = 'surface-detail';
      if (
        enhancement &&
        scene.textures.exists(key) &&
        (enhancement.width === detailWidth || enhancement.width === 4096) &&
        enhancement.height * 2 === enhancement.width &&
        scene.textures.addImage(staging, enhancement as HTMLImageElement)
      ) {
        // Upload before retiring the old source. Rebind both samplers even
        // when they point to the same painting at the landing site.
        if (scene.textures.renameTexture(staging, key, true)) {
          sky.setTextures(backdrop(scene, plates[first], plates[last]));
          release(resident[upgrading]);
          resident[upgrading] = enhancement;
        } else {
          scene.textures.remove(staging);
          release(enhancement);
        }
      } else release(enhancement);
      enhancement = undefined;
      upgrading = -1;
    }
    if (upgrading >= 0) return;
    const index = attempted.has(here) ? next : here;
    if (index < 0 || attempted.has(index) || !scene.textures.exists(plates[index])) return;
    attempted.add(index);
    upgrading = index;
    read(detailUrl(level, index), receiveDetail, request.signal, detailWidth);
  }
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
        attempted.delete(old);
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
    if (detail && incoming < 0) upgrade(here, next);
    state.pair = first;
    state.blend = first === last ? -1 : 0.19 + offsetTo(crossings[first], x) / 1240;
    return state;
  }
  stream.reconnect = resetRetry;
  stream.destroy = () => {
    request.abort();
    release(decoded);
    release(enhancement);
    resident.forEach(release);
  };
  return stream;
}
