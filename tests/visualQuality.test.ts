import { describe, expect, test } from 'bun:test';

import {
  dimCombat,
  getVisualQualityProfile,
  getVisualQualityTier,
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

  test('persists and restores all tiers', () => {
    const storage = new MemoryStorage();

    for (const tier of ['low', 'auto'] as const) {
      expect(setVisualQualityTier(tier, storage)).toBe(true);
      expect(storage.getItem(VISUAL_QUALITY_STORAGE_KEY)).toBe(tier);
      expect(getVisualQualityTier(storage)).toBe(tier);
      expect(getVisualQualityProfile(storage).tier).toBe(tier);
    }
  });

  test('migrates retired tiers to Auto so players keep the full look', () => {
    const storage = new MemoryStorage();

    for (const value of ['standard', 'high', 'ultra']) {
      storage.setItem(VISUAL_QUALITY_STORAGE_KEY, value);
      expect(getVisualQualityTier(storage)).toBe('auto');
    }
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
