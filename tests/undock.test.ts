import { afterEach, describe, expect, mock, spyOn, test } from 'bun:test';
import { mockPhaserModule } from './helpers/phaserMock';

mockPhaserModule();

const { checkFilmImport, checkLayerBoundary } = await import('../scripts/ci/checkArchitecture');
const { undock } = await import('../src/scenes/planetIntermission/undock');
const { audioManager } = await import('../src/systems/AudioManager');

const { setBackgroundMotion } = await import('../src/config/motionSettings');
const { radioSetting } = await import('../src/config/story/chapters');
const device = await import('../src/utils/device');

describe('undock', () => {
  afterEach(() => {
    mock.restore();
    setBackgroundMotion('glide');
  });
  for (const mode of ['still', 'radio off', 'reduced motion'])
    test(`${mode} fades in 500 ms without playing launch cues`, () => {
      setBackgroundMotion(mode === 'still' ? 'still' : 'glide');
      if (mode === 'radio off') spyOn(radioSetting, 'get').mockReturnValue('off');
      if (mode === 'reduced motion') spyOn(device, 'prefersReducedMotion').mockReturnValue(true);
      const sound = spyOn(audioManager.flight, 'play');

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
      sequence.update(30000);
      for (let i = 0; i < 3; i++) sequence.update(100);
      sequence.update(99);
      expect(onComplete).not.toHaveBeenCalled();
      sequence.update(1);
      sequence.update(100);
      expect(onComplete).toHaveBeenCalledTimes(1);
      expect(alphas.at(-1)).toBe(0);
      expect(sound).not.toHaveBeenCalled();
      const setPaused = spyOn(audioManager, 'setPaused');
      sequence.destroy();
      expect(setPaused).not.toHaveBeenCalled();
    });
});

describe('storage layer boundary', () => {
  test('forbids src/storage from importing higher layers while allowing config -> storage', () => {
    expect(checkFilmImport('src/scenes/PrologueScene.ts', 'three')).toContain('lazy film');
    expect(checkFilmImport('src/films/opening.ts', 'three')).toBeNull();
    expect(checkFilmImport('src/shipyard/kit.ts', 'three/examples/jsm/x.js')).toBeNull();
    expect(checkLayerBoundary('src/storage/storedPreference.ts', 'src/config/shipHulls.ts', 'static')).toContain(
      'must not import config'
    );
    expect(checkLayerBoundary('src/storage/storedPreference.ts', 'src/systems/PlayerState.ts', 'static')).toContain(
      'must not import systems'
    );
    expect(checkLayerBoundary('src/config/shipHulls.ts', 'src/storage/storedPreference.ts', 'static')).toBeNull();
  });
});
