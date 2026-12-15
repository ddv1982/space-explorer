import { describe, expect, mock, test } from 'bun:test';
import { mockPhaserModule } from './helpers/phaserMock';

mockPhaserModule();

const { checkLayerBoundary } = await import('../scripts/ci/checkArchitecture');
const { undock } = await import('../src/scenes/planetIntermission/undock');
const { audioManager } = await import('../src/systems/AudioManager');

const { setBackgroundMotion } = await import('../src/config/motionSettings');

describe('undock', () => {
  test('short undock fades the hull and invokes onComplete once', () => {
    setBackgroundMotion('still');

    const alphas: number[] = [];
    const onComplete = mock();
    const shade = {
      setDepth() {
        return this;
      },
      clear() {
        return this;
      },
      fillStyle() {
        return this;
      },
      fillRect() {
        return this;
      },
    };
    const scene = {
      scale: { width: 1280, height: 720 },
      add: { graphics: () => shade },
    };
    const bay = {
      level: 1,
      pilot: {
        image: {
          setAlpha: (a: number) => alphas.push(a),
        },
      },
    };

    const sequence = undock(scene as never, bay as never, onComplete);
    // Advance in 100 ms steps (undock clamps each frame delta to 100 ms; short duration is 500 ms)
    for (let i = 0; i < 6; i++) sequence.update(100);

    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(alphas.at(-1)).toBe(0);

    // Restoring gameplay audio pause on destroy is safe even when never paused
    const setPaused = mock();
    const originalSetPaused = audioManager.setPaused.bind(audioManager);
    audioManager.setPaused = setPaused;
    try {
      sequence.destroy();
      expect(setPaused).not.toHaveBeenCalled();
    } finally {
      audioManager.setPaused = originalSetPaused;
    }
  });
});

describe('storage layer boundary', () => {
  test('forbids src/storage from importing higher layers while allowing config -> storage', () => {
    expect(checkLayerBoundary('src/storage/storedPreference.ts', 'src/config/shipHulls.ts', 'static')).toContain(
      'must not import config'
    );
    expect(checkLayerBoundary('src/storage/storedPreference.ts', 'src/systems/PlayerState.ts', 'static')).toContain(
      'must not import systems'
    );
    expect(checkLayerBoundary('src/config/shipHulls.ts', 'src/storage/storedPreference.ts', 'static')).toBeNull();
  });
});
