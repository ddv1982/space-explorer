import { describe, expect, mock, test } from 'bun:test';
import { mockPhaserModule } from './helpers/phaserMock';

mockPhaserModule();

const { OverlayPool } = await import('../src/systems/effects/ephemeralOverlayTweens');

function createScene() {
  const images: {
    setDepth: ReturnType<typeof mock>;
    setScrollFactor: ReturnType<typeof mock>;
    setPosition: ReturnType<typeof mock>;
    setAlpha: ReturnType<typeof mock>;
    setVisible: ReturnType<typeof mock>;
    destroy: ReturnType<typeof mock>;
  }[] = [];
  const makeImage = () => {
    const img = {
      setDepth: mock(() => img),
      setScrollFactor: mock(() => img),
      setPosition: mock(() => img),
      setAlpha: mock(() => img),
      setVisible: mock(() => img),
      destroy: mock(),
    };
    images.push(img);
    return img;
  };
  return {
    images,
    scene: {
      // The chevron texture is painted once; later warnings reuse it.
      textures: { exists: mock(() => true) },
      add: { image: mock((_x: number, _y: number, _key: string) => makeImage()), graphics: mock() },
      tweens: { add: mock() },
    },
  };
}

describe('spawn warning', () => {
  test('warnings share one texture, allocate no tweens, and reuse pooled sprites after expiry', () => {
    const { scene, images } = createScene();
    const pool = new OverlayPool(scene as never);

    pool.spawnWarning(120);
    pool.spawnWarning(480);

    // Vector strokes cost a draw call each: twelve chevrons at once halved the frame rate.
    expect(scene.add.graphics).not.toHaveBeenCalled();
    expect(scene.tweens.add).not.toHaveBeenCalled();
    expect(scene.add.image.mock.calls).toEqual([
      [120, 30, 'spawn-warning'],
      [480, 30, 'spawn-warning'],
    ]);
    // Warnings stay attached to their world-space lanes as the panorama widens.
    expect(images[0]?.setScrollFactor).not.toHaveBeenCalledWith(0);

    // After 600 ms the sprites hide and are reused on the next warning without allocating.
    pool.update(600);
    expect(images[0]?.setVisible).toHaveBeenCalledWith(false);
    pool.spawnWarning(300);
    expect(scene.add.image).toHaveBeenCalledTimes(2);
    expect(images[0]?.setPosition).toHaveBeenCalledWith(300, 30);
  });
});
