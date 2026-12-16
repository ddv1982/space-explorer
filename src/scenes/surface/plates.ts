import type Phaser from 'phaser';

// The central region bridges the two ends of the route. Swap the outer
// painting well inside that region, long before the transition starts.
export const front = 'surface-front';
export const west = 'surface-sky';
export const east = 'surface-refuge';
export function queueOuter(scene: Phaser.Scene, level: number, remote: boolean) {
  scene.load.image(
    remote ? east : west,
    remote ? '/assets/regions/' + level + '-2.webp' : '/assets/surfaces/' + level + '.webp'
  );
}

export function coastline(scene: Phaser.Scene, level: number, sky: Phaser.GameObjects.Shader) {
  let remote = scene.textures.exists(east);
  const bind = () =>
    sky.setTextures([remote ? front : west, 'surface-flow', front, remote ? east : front, 'surface-basalt']);
  bind();
  let loading = false,
    failed = false;
  return (x: number) => {
    if (failed || loading || (remote ? x > 7320 : x < 8270)) return remote;
    loading = true;
    queueOuter(scene, level, !remote);
    scene.load.once('complete', () => {
      loading = false;
      if (!scene.textures.exists(remote ? west : east)) {
        failed = true;
        return;
      }
      const old = remote ? east : west;
      remote = !remote;
      bind();
      scene.textures.remove(old);
    });
    scene.load.start();
    return remote;
  };
}
