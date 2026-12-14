import type Phaser from 'phaser';

export const FILM_KEY = 'passage';

/** The art is optional. Reuse the already loaded fleet in case of a failed download. */
export function filmImage(scene: Phaser.Scene, frame: number, depth: number) {
  if (frame === 4)
    return scene.add.image(0, 0, scene.textures.exists('harbour') ? 'harbour' : 'orbital').setDepth(depth);
  const key = scene.textures.exists(FILM_KEY) ? FILM_KEY : frame === 3 ? 'transit' : 'player-ship';
  return scene.add.image(0, 0, key, key === FILM_KEY ? String(frame) : undefined).setDepth(depth);
}
