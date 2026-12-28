import type Phaser from 'phaser';
import { decodeTexture, releaseTexture, type DecodedTexture } from '../decodedTexture';
import { runtimePerformanceBudget } from '../RuntimePerformanceBudget';
import { HORIZON_DIAMETER, horizonKey } from './passage';

export interface OpeningHandoff {
  opening?: Promise<void>;
  horizon?: boolean;
}

// Keep the preloaded sphere in place while decoding. A restart can reuse the
// same scene object, so scene activity alone cannot identify a stale request.
export async function streamDestination(
  scene: Phaser.Scene,
  body: Phaser.GameObjects.Image,
  level: number,
  decode = decodeTexture,
  { opening, horizon }: OpeningHandoff = {}
) {
  const key = horizon ? horizonKey(level) : `portrait-hd-${level}`;
  const request = new AbortController();
  let image: DecodedTexture | undefined;
  let installed = false;
  scene.events.once('shutdown', () => {
    request.abort();
    scene.events.off('preupdate', install);
    if (installed) scene.textures.remove(key);
    releaseTexture(image);
  });
  if (opening) {
    await opening;
    if (request.signal.aborted) return;
  }
  try {
    image = await decode(`/assets/planets/${key}.webp`, request.signal);
  } catch {
    return;
  }
  if (request.signal.aborted) return releaseTexture(image);
  scene.events.once('preupdate', install);

  function install() {
    if (!image || request.signal.aborted) return;
    if (runtimePerformanceBudget.settling || ('contextLost' in scene.renderer && scene.renderer.contextLost)) {
      scene.events.once('preupdate', install);
      return;
    }
    const diameter = horizon ? HORIZON_DIAMETER : 2048;
    if (body.scene && image.width === (horizon ? diameter / 2 : diameter) && image.height === diameter) {
      try {
        installed = !!scene.textures.addImage(key, image as HTMLImageElement);
      } catch {
        // Optional uploads can fail even after a successful decode.
      }
    }
    if (installed) {
      // Keep the decoded source alive for WebGL restoration.
      const { displayWidth, displayHeight } = body;
      // Still may never lay out again. Keep the visible hemisphere on the same centre as the sphere.
      if (horizon) body.x += (body.flipX ? 1 : -1) * displayWidth * 0.25;
      body.setTexture(key).setDisplaySize(horizon ? displayWidth * 0.5 : displayWidth, displayHeight);
    } else {
      releaseTexture(image);
      image = undefined;
    }
  }
}
