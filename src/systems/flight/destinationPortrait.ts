import type Phaser from 'phaser';

// Keep the preloaded sphere in place while decoding. A restart can reuse the
// same scene object, so scene activity alone cannot identify a stale request.
export async function streamDestination(
  scene: Phaser.Scene,
  body: Phaser.GameObjects.Image,
  level: number,
  image = new Image()
) {
  const key = `portrait-hd-${level}`;
  let cancelled = false;
  let installed = false;
  scene.events.once('shutdown', () => {
    cancelled = true;
    if (installed) scene.textures.remove(key);
    else image.removeAttribute('src');
  });
  image.decoding = 'async';
  image.src = `/assets/planets/${key}.webp`;
  try {
    await image.decode();
  } catch {
    return;
  }
  if (cancelled || !body.scene || image.naturalWidth !== 2048 || image.naturalHeight !== 2048) return;
  const { displayWidth, displayHeight } = body;
  if (!scene.textures.addImage(key, image)) return;
  installed = true;
  // Still mode may never issue another layout.
  body.setTexture(key).setDisplaySize(displayWidth, displayHeight);
}
