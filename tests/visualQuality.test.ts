import { describe, expect, test } from 'bun:test';

import {
  densityRange,
  dimCombat,
  getVisualQualityProfile,
  getVisualQualityTier,
  QUALITY_TIERS,
  qualityNames,
  renderScale,
  setVisualQualityTier,
  VISUAL_QUALITY_STORAGE_KEY,
} from '../src/config/visualQuality';

class MemoryStorage implements Storage {
  private values = new Map<string, string>();

  get length(): number {
    return this.values.size;
  }

  clear(): void {
    this.values.clear();
  }

  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }

  key(index: number): string | null {
    return [...this.values.keys()][index] ?? null;
  }

  removeItem(key: string): void {
    this.values.delete(key);
  }

  setItem(key: string, value: string): void {
    this.values.set(key, value);
  }
}

class ThrowingStorage extends MemoryStorage {
  override getItem(): string | null {
    throw new Error('storage unavailable');
  }

  override setItem(): void {
    throw new Error('storage unavailable');
  }
}

describe('visual quality profiles', () => {
  test('defaults to Auto, the full look', () => {
    expect(getVisualQualityTier(null)).toBe('auto');
    expect(getVisualQualityProfile(null)).toMatchObject({
      tier: 'auto',
      dynamicLights: 8,
      normalMapLighting: true,
      bloom: 'full',
    });
  });

  test('Low is the baked look with no dynamic lighting', () => {
    const storage = new MemoryStorage();
    expect(setVisualQualityTier('low', storage)).toBe(true);
    expect(getVisualQualityProfile(storage)).toMatchObject({
      tier: 'low',
      dynamicLights: 0,
      normalMapLighting: false,
      bloom: 'off',
    });
  });

  test('Ultra keeps the full visual profile and persists distinctly from Auto', () => {
    const storage = new MemoryStorage();
    expect(setVisualQualityTier('ultra', storage)).toBe(true);
    expect(getVisualQualityProfile(storage)).toMatchObject({
      tier: 'ultra',
      dynamicLights: 8,
      normalMapLighting: true,
      bloom: 'full',
    });
  });

  test('persists and restores all tiers', () => {
    const storage = new MemoryStorage();

    expect(QUALITY_TIERS).toEqual(['low', 'auto', 'ultra']);
    expect(qualityNames).toEqual({ low: 'Low', auto: 'Auto', ultra: 'Ultra' });

    for (const tier of QUALITY_TIERS) {
      expect(setVisualQualityTier(tier, storage)).toBe(true);
      expect(storage.getItem(VISUAL_QUALITY_STORAGE_KEY)).toBe(tier === 'ultra' ? 'ultra-hd' : tier);
      expect(getVisualQualityTier(storage)).toBe(tier);
      expect(getVisualQualityProfile(storage).tier).toBe(tier);
    }
  });

  test('migrates retired tiers to Auto while preserving explicit Low and Ultra', () => {
    const storage = new MemoryStorage();

    for (const value of ['standard', 'high']) {
      storage.setItem(VISUAL_QUALITY_STORAGE_KEY, value);
      expect(getVisualQualityTier(storage)).toBe('auto');
    }

    storage.setItem(VISUAL_QUALITY_STORAGE_KEY, 'low');
    expect(getVisualQualityTier(storage)).toBe('low');

    storage.setItem(VISUAL_QUALITY_STORAGE_KEY, 'ultra');
    expect(getVisualQualityTier(storage)).toBe('auto');
  });

  test('only an explicit high contrast preference carries over as combat dimming', () => {
    const storage = new MemoryStorage();
    for (const value of ['high', 'cinematic', 'balanced', 'on', 'off']) {
      storage.setItem('space-explorer.flightContrast.v1', JSON.stringify(value));
      expect(dimCombat.get(storage)).toBe(value === 'high' || value === 'on' ? 'on' : 'off');
    }
    expect(dimCombat.get(new ThrowingStorage())).toBe('off');
  });

  test('ignores malformed and unsupported stored values', () => {
    const storage = new MemoryStorage();

    for (const value of ['', 'maximum', '{"tier":"low"}', '?visualQuality=low']) {
      storage.setItem(VISUAL_QUALITY_STORAGE_KEY, value);
      expect(getVisualQualityTier(storage)).toBe('auto');
    }
  });

  test('falls back safely when storage reads or writes fail', () => {
    const storage = new ThrowingStorage();

    expect(getVisualQualityTier(storage)).toBe('auto');
    expect(setVisualQualityTier('low', storage)).toBe(false);
  });

  test('does not read visual quality from the page URL', () => {
    const previousWindow = globalThis.window;
    const storage = new MemoryStorage();
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: {
        localStorage: storage,
        location: { search: '?visualQuality=low' },
      },
    });

    try {
      expect(getVisualQualityTier()).toBe('auto');
    } finally {
      Object.defineProperty(globalThis, 'window', {
        configurable: true,
        value: previousWindow,
      });
    }
  });

  test('keeps the active profile stable while pause changes the next boot preference', () => {
    const storage = new MemoryStorage();
    let reads = 0;
    const getItem = storage.getItem.bind(storage);
    storage.getItem = (key: string) => {
      reads += 1;
      return getItem(key);
    };
    const previousWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
    Object.defineProperty(globalThis, 'window', { configurable: true, value: { localStorage: storage } });

    try {
      setVisualQualityTier('low');
      expect(getVisualQualityProfile().tier).toBe('low');
      // Effects read the tier many times per frame; only the first read may touch storage.
      expect(reads).toBe(1);

      setVisualQualityTier('auto');
      expect(getVisualQualityTier()).toBe('auto');
      expect(getVisualQualityProfile().tier).toBe('low');
      expect(reads).toBe(2);
    } finally {
      setVisualQualityTier('auto');
      if (previousWindow) Object.defineProperty(globalThis, 'window', previousWindow);
      else Reflect.deleteProperty(globalThis, 'window');
    }
  });
});

describe('densityRange and renderScale', () => {
  test('gives HiDPI desktops higher starting density and reaches 8.3MP native 4K', () => {
    // 4K desktop at 200% scaling: starts at 1.5x (2880x1620, 4.67MP) and adapts up to 2.0x (3840x2160, 8.29MP).
    expect(densityRange({ width: 1920, height: 1080 }, 2, 4096)).toEqual({ base: 6, steps: 2 });
    // 4K desktop at 150% scaling: starts at 1.0x (2560x1440) and adapts up to 1.5x (3840x2160, 8.29MP).
    expect(densityRange({ width: 2560, height: 1440 }, 1.5, 4096)).toEqual({ base: 4, steps: 2 });
    // 5K desktop at 200% scaling: capped cleanly at 3840x2160 by the 8.3MP and 4096-edge limits.
    expect(densityRange({ width: 2560, height: 1440 }, 2, 4096)).toEqual({ base: 4, steps: 2 });
    // Retina laptops start crisp immediately and reach native 2x.
    expect(densityRange({ width: 1440, height: 810 }, 2, 4096)).toEqual({ base: 8, steps: 0 });
    expect(densityRange({ width: 1280, height: 720 }, 2, 4096)).toEqual({ base: 8, steps: 0 });
    expect(densityRange({ width: 1512, height: 982 }, 2, 4096)).toEqual({ base: 7, steps: 1 });
    // Phones keep their 2x start and 3x ceiling.
    expect(densityRange({ width: 390, height: 844 }, 3, 4096)).toEqual({ base: 8, steps: 4 });
  });

  test('respects DPR, WebGL edge limits, and never shrinks a 1x viewport', () => {
    expect(densityRange({ width: 1920, height: 1080 }, 1, 4096)).toEqual({ base: 4, steps: 0 });
    expect(densityRange({ width: 3840, height: 2160 }, 1, 4096)).toEqual({ base: 4, steps: 0 });
    expect(densityRange({ width: 1920, height: 1080 }, 1.5, 4096)).toEqual({ base: 6, steps: 0 });
    expect(densityRange({ width: 1920, height: 1080 }, 2, 2048)).toEqual({ base: 4, steps: 0 });
    expect(densityRange({ width: 1920, height: 1080 }, 2, 3072)).toEqual({ base: 6, steps: 0 });
    expect(densityRange({ width: 0, height: 720 }, 2, 4096)).toEqual({ base: 4, steps: 0 });
  });

  test('renderScale preserves resolution at pressure 1, reduces at pressure 2, and floors at 1x on pressure 3', () => {
    expect(renderScale(6, { pressureLevel: 0, densitySteps: 2 })).toBe(2);
    expect(renderScale(6, { pressureLevel: 1, densitySteps: 2 })).toBe(2);
    expect(renderScale(6, { pressureLevel: 2, densitySteps: 0 })).toBe(1.25);
    expect(renderScale(6, { pressureLevel: 3, densitySteps: 0 })).toBe(1);
    expect(renderScale(8, { pressureLevel: 2, densitySteps: 0 })).toBe(1.5);
    expect(renderScale(4, { pressureLevel: 2, densitySteps: 0 })).toBe(1);
  });
});
