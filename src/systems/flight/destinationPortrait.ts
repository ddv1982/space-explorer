import type Phaser from 'phaser';
import { decodeTexture, releaseTexture, type DecodedTexture } from '../decodedTexture';
import { runtimePerformanceBudget } from '../RuntimePerformanceBudget';

// Keep the preloaded sphere in place while decoding. A restart can reuse the
// same scene object, so scene activity alone cannot identify a stale request.
export async function streamDestination(
  scene: Phaser.Scene,
  body: Phaser.GameObjects.Image,
  level: number,
  decode = decodeTexture
) {
  const key = `portrait-hd-${level}`;
  const request = new AbortController();
  let image: DecodedTexture | undefined;
  let installed = false;
  scene.events.once('shutdown', () => {
    request.abort();
    scene.events.off('preupdate', install);
    if (installed) scene.textures.remove(key);
    releaseTexture(image);
  });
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
    if (body.scene && image.width === 2048 && image.height === 2048) {
      try {
        installed = !!scene.textures.addImage(key, image as HTMLImageElement);
      } catch {
        // Optional uploads can fail even after a successful decode.
      }
    }
    if (installed) {
      // Keep the decoded source alive for WebGL restoration, even when Still never lays out again.
      const { displayWidth, displayHeight } = body;
      body.setTexture(key).setDisplaySize(displayWidth, displayHeight);
    } else {
      releaseTexture(image);
      image = undefined;
    }
  }
}
