import type Phaser from 'phaser';
import { extent, offsetTo } from '@/systems/exploration/survey';

export const west = 'surface-sky';
export const front = 'surface-front';
export const east = 'surface-refuge';
const plates = [west, front, east];
const crossings = [5100, 10800, extent];

export function queuePlate(scene: Phaser.Scene, level: number, index: number) {
  const file = index === 0 ? 'surfaces/' + level : 'regions/' + level + '-' + index;
  scene.load.image(plates[index], '/assets/' + file + '.webp');
}

// Swap the far painting while the shared one fills the screen. The current
// pair remains usable during a slow download or a reversal at a boundary.
export function coastline(scene: Phaser.Scene, level: number, sky: Phaser.GameObjects.Shader) {
  let pair = scene.textures.exists(east) ? 1 : 0;
  let loading = false;
  const failed = new Set<number>();
  const bind = () => sky.setTextures([plates[pair], 'surface-flow', plates[(pair + 1) % 3], 'surface-basalt']);
  bind();
  const state = { pair, blend: 0 };
  return (x: number) => {
    const dx = offsetTo(crossings[pair], x);
    const next = (pair + (dx > 0 ? 1 : 2)) % 3;
    if (!loading && !failed.has(next) && Math.abs(dx) > Math.abs(offsetTo(crossings[next], x)) + 600) {
      loading = true;
      const incoming = (pair + 2) % 3;
      queuePlate(scene, level, incoming);
      scene.load.once('complete', () => {
        loading = false;
        if (!scene.textures.exists(plates[incoming])) {
          failed.add(next);
          return;
        }
        pair = next;
        bind();
        scene.textures.remove(plates[(next + 2) % 3]);
      });
      scene.load.start();
    }
    state.pair = pair;
    state.blend = 0.19 + dx / 1240;
    return state;
  };
}
