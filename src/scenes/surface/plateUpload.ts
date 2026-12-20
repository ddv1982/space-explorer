import type Phaser from 'phaser';
import type { DecodedTexture } from '@/systems/decodedTexture';

// Phaser runs on WebGL 1, which cannot select source rows in texSubImage2D.
// Crop the already flipped bitmap, keeping at most one extra 4 MiB strip.
export function plateUpload(scene: Phaser.Scene, image: DecodedTexture) {
  const renderer = scene.renderer;
  if (!renderer || !('gl' in renderer) || !('close' in image) || typeof createImageBitmap !== 'function') return;
  const gl = renderer.gl;
  const { width, height } = image;
  // Phaser accepts a null source for empty storage, using the same wrap and
  // mipmap filters as addImage. Its declarations omit this overload.
  const target = renderer.createTextureFromSource(null!, width, height, 0);
  if (!target) return;
  let owned = true;
  let row = 0;
  let strip: ImageBitmap | null | undefined;

  async function crop() {
    try {
      const part = await createImageBitmap(image, 0, row, width, Math.min(256, height - row));
      if (owned) strip = part;
      else part.close();
    } catch {
      strip = null;
    }
  }
  void crop();
  return {
    destroy() {
      if (owned) {
        owned = false;
        strip?.close();
        renderer.deleteTexture(target);
      }
    },
    step(key: string) {
      if (row === height) {
        // Check once after the last submission, never expose a partial texture.
        if (gl.isContextLost() || gl.getError() !== gl.NO_ERROR) return false;
        target.pixels = image;
        if (!scene.textures.addGLTexture(key, target)) return false;
        owned = false;
        return true;
      }
      if (strip === undefined) return;
      if (!strip) {
        this.destroy();
        return !!scene.textures.addImage(key, image as unknown as HTMLImageElement);
      }
      renderer.glTextureUnits.bind(target, 0);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, row, gl.RGBA, gl.UNSIGNED_BYTE, strip);
      row += strip.height;
      strip.close();
      strip = undefined;
      if (row === height) target.generateMipmap();
      else void crop();
    },
  };
}
