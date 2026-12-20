import { decodeTexture, releaseTexture, type DecodedTexture } from '@/systems/decodedTexture';
import { plateUpload } from './plateUpload';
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

type PlateReader = (
  url: string,
  ready: (image: DecodedTexture | null) => void,
  signal: AbortSignal,
  width?: number
) => void;

const readPlate: PlateReader = (url, ready, signal, width) => {
  void decodeTexture(url, signal, width).then(ready, () => ready(null));
};

interface Transfer {
  index: number;
  hd: boolean;
  request: AbortController;
  image?: DecodedTexture | null;
  upload?: ReturnType<typeof plateUpload>;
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
  let previousTime = 0;
  let next = -1;
  let lastFrame = -1;
  let pending: Transfer | undefined;
  let destroyed = false;
  const resident: (DecodedTexture | undefined)[] = [];
  const attempted = new Set<number>();
  const detailWidth = getVisualQualityProfile().tier === 'ultra' ? 4096 : 3072;
  const renderer = scene.renderer && 'gl' in scene.renderer ? scene.renderer : undefined;
  const state = { pair: first, blend: -1 };
  let failed = -1;
  let attempts = 0;
  let retryAt = 0;

  function resetRetry() {
    failed = -1;
    attempts = 0;
    retryAt = 0;
  }

  function cancel() {
    if (!pending) return;
    pending.request.abort();
    pending.upload?.destroy();
    releaseTexture(pending.image);
    pending = undefined;
  }
  renderer?.on('losewebgl', cancel);

  function start(index: number, hd: boolean) {
    const job: Transfer = { index, hd, request: new AbortController() };
    pending = job;
    read(
      (hd ? detailUrl : plateUrl)(level, index),
      (image) => {
        if (job.request.signal.aborted) releaseTexture(image);
        else job.image = image;
      },
      job.request.signal,
      hd ? detailWidth : undefined
    );
  }

  function publish(job: Transfer, image: DecodedTexture) {
    const key = plates[job.index];
    if (!job.hd) return !!scene.textures.addImage(key, image as HTMLImageElement);
    if (
      !scene.textures.exists(key) ||
      (image.width !== detailWidth && image.width !== 4096) ||
      image.height * 2 !== image.width
    )
      return false;
    const staging = 'surface-detail';
    if (!job.upload) {
      job.upload = plateUpload(scene, image);
      if (job.upload) return;
    }
    const ready = job.upload ? job.upload.step(staging) : !!scene.textures.addImage(staging, image as HTMLImageElement);
    if (!ready) return ready;
    if (scene.textures.renameTexture(staging, key, true)) return true;
    scene.textures.remove(staging);
    return false;
  }

  function advance(job: Transfer, keep: number) {
    const { image, index, hd } = job;
    if (image === undefined) return;
    const frame = scene.game?.loop.frame ?? lastFrame + 1;
    if (frame === lastFrame || renderer?.gl.isContextLost()) return;
    lastFrame = frame;
    let ready;
    try {
      ready = image && publish(job, image);
    } catch {
      ready = false;
    }
    if (ready === undefined) return;
    if (hd) attempted.add(index);
    if (!ready || !image) {
      cancel();
      if (!hd) {
        failed = index;
        retryAt = attempts < 3 ? scene.time.now + 1000 * 3 ** attempts : Infinity;
        attempts++;
      }
      return;
    }
    pending = undefined;
    if (!hd) {
      resetRetry();
      const before = (keep + 1) % 3 === index;
      first = before ? keep : index;
      last = before ? index : keep;
    }
    sky.setTextures(backdrop(scene, plates[first], plates[last]));
    releaseTexture(resident[index]);
    resident[index] = image;
    if (!hd) {
      const old = (last + 1) % 3;
      if (scene.textures.exists(plates[old])) scene.textures.remove(plates[old]);
      releaseTexture(resident[old]);
      resident[old] = undefined;
      attempted.delete(old);
    }
  }

  function stream(x: number) {
    if (destroyed || renderer?.contextLost) return state;
    const motion = previous === undefined ? 0 : offsetTo(previous, x);
    const elapsed = Math.max(1, scene.time.now - previousTime);
    const here = regionAt(x);
    const west = (here + 2) % 3;
    const east = (here + 1) % 3;
    const ahead = offsetTo(x, crossings[here]);
    const behind = offsetTo(crossings[west], x);
    // Allow four seconds of travel before the dissolve, without fetching
    // both sides of a short region. Keep the chosen side when parked.
    const approaching = motion < 0 ? west : east;
    const lead = next === approaching ? 3000 : Math.min(3000, 950 + (4000 * Math.abs(motion)) / elapsed);
    if (motion || previous === undefined) {
      next =
        behind < 950 || (motion < 0 && behind < lead) ? west : ahead < 950 || (motion > 0 && ahead < lead) ? east : -1;
    }
    previous = x;
    previousTime = scene.time.now;
    const missing = here !== first && here !== last;
    const standard = missing ? here : next !== first && next !== last ? next : -1;
    if (failed >= 0 && standard !== failed) resetRetry();
    const urgent = standard >= 0 && scene.time.now >= retryAt;
    if (
      pending &&
      (pending.hd ? urgent || (pending.index !== here && pending.index !== next) : pending.index !== standard)
    )
      cancel();
    if (!pending && urgent) start(standard, false);

    const enhance = detail && !runtimePerformanceBudget.settling && shouldRenderRuntimeSecondaryEffects();
    if (pending && (!pending.hd || enhance)) {
      // If the decoder fell behind, keep the neighbour on the visible seam,
      // not necessarily the eastern member of the previous pair.
      const keep = !missing ? here : first === last ? first : behind < ahead ? west : east;
      advance(pending, keep);
    }
    if (!pending && enhance) {
      const index = attempted.has(here) ? next : here;
      if (index >= 0 && !attempted.has(index) && scene.textures.exists(plates[index])) start(index, true);
    }
    state.pair = first;
    state.blend = first === last ? -1 : 0.19 + offsetTo(crossings[first], x) / 1240;
    return state;
  }
  stream.reconnect = resetRetry;
  stream.destroy = () => {
    if (destroyed) return;
    destroyed = true;
    renderer?.off('losewebgl', cancel);
    cancel();
    resident.forEach(releaseTexture);
  };
  return stream;
}
