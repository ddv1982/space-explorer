import { describe, expect, test } from 'bun:test';
import type Phaser from 'phaser';

import { SECTOR_PATHS } from '../src/config/flightPaths';
import { getTotalLevels } from '../src/config/LevelsConfig';
import {
  getPlanetPortraitKey,
  getPlanetPortraitUrl,
  hasPlanetPortrait,
  queueFlightPortraits,
  queuePlanetPortrait,
} from '../src/scenes/planetIntermission/planetPortraits';

interface QueuedImage {
  key: string;
  url: string;
}

function createSceneHarness(cachedKeys: readonly string[] = []) {
  const queuedImages: QueuedImage[] = [];
  const removed: string[] = [];
  const list = new Set<{ key: string; type: string }>();
  const inflight = new Set<{ key: string; type: string }>();
  const queue = new Set<{ key: string; type: string }>();
  const scene = {
    textures: {
      exists: (key: string) => cachedKeys.includes(key),
      remove: (key: string) => removed.push(key),
    },
    load: {
      image: (key: string, url: string) => {
        queuedImages.push({ key, url });
        list.add({ key, type: 'image' });
      },
      list,
      inflight,
      queue,
    },
  } as unknown as Phaser.Scene;

  return { scene, queuedImages, removed, list, inflight, queue };
}

describe('planet portrait assets', () => {
  test('maps every campaign level to a distinct authored portrait file', () => {
    const keys = new Set<string>();
    const urls = new Set<string>();

    for (let level = 1; level <= getTotalLevels(); level += 1) {
      keys.add(getPlanetPortraitKey(level));
      urls.add(getPlanetPortraitUrl(level));
    }

    expect(keys.size).toBe(getTotalLevels());
    expect(urls.size).toBe(getTotalLevels());
  });

  test('uses zero-padded texture keys and committed WebP urls', () => {
    expect(getPlanetPortraitKey(1)).toBe('planet-portrait-01');
    expect(getPlanetPortraitKey(10)).toBe('planet-portrait-10');
    expect(getPlanetPortraitUrl(1)).toBe('/assets/planets/planet-01.webp');
    expect(getPlanetPortraitUrl(10)).toBe('/assets/planets/planet-10.webp');
  });

  test('queues the portrait load only when the texture is not cached', () => {
    const { scene, queuedImages } = createSceneHarness();

    expect(queuePlanetPortrait(scene, 4)).toBe(true);
    expect(queuedImages).toEqual([{ key: 'planet-portrait-04', url: '/assets/planets/planet-04.webp' }]);

    const cached = createSceneHarness(['planet-portrait-04']);
    expect(queuePlanetPortrait(cached.scene, 4)).toBe(false);
    expect(cached.queuedImages).toEqual([]);
  });

  test('does not queue a portrait already pending or in flight', () => {
    const pending = createSceneHarness();
    expect(queuePlanetPortrait(pending.scene, 5)).toBe(true);
    expect(queuePlanetPortrait(pending.scene, 5)).toBe(false);
    expect(pending.queuedImages).toHaveLength(1);

    const inflight = createSceneHarness();
    inflight.inflight.add({ key: 'planet-portrait-05', type: 'image' });
    expect(queuePlanetPortrait(inflight.scene, 5)).toBe(false);

    const processing = createSceneHarness();
    processing.queue.add({ key: 'planet-portrait-05', type: 'image' });
    expect(queuePlanetPortrait(processing.scene, 5)).toBe(false);
  });

  test('does not requeue a cached portrait after loader state resets', () => {
    const harness = createSceneHarness(['planet-portrait-05']);
    harness.list.clear();
    harness.inflight.clear();
    harness.queue.clear();

    expect(queuePlanetPortrait(harness.scene, 5)).toBe(false);
    expect(harness.queuedImages).toEqual([]);
  });

  test('allows retry after a failed or aborted loader entry is removed', () => {
    const harness = createSceneHarness();
    expect(queuePlanetPortrait(harness.scene, 5)).toBe(true);
    harness.list.clear();

    expect(queuePlanetPortrait(harness.scene, 5)).toBe(true);
    expect(harness.queuedImages).toHaveLength(2);
  });

  test('refuses to queue portraits for levels outside the campaign', () => {
    const { scene, queuedImages } = createSceneHarness();

    for (const level of [0, -1, getTotalLevels() + 1, 2.5, Number.NaN]) {
      expect(queuePlanetPortrait(scene, level)).toBe(false);
    }

    expect(queuedImages).toEqual([]);
  });

  test('reports cache presence only for authored portrait levels', () => {
    const { scene } = createSceneHarness(['planet-portrait-02']);

    expect(hasPlanetPortrait(scene, 2)).toBe(true);
    expect(hasPlanetPortrait(scene, 3)).toBe(false);
    expect(hasPlanetPortrait(scene, 0)).toBe(false);
    expect(hasPlanetPortrait(scene, getTotalLevels() + 1)).toBe(false);
  });

  test('a direct start loads the departure and destination and releases unrelated portraits', () => {
    const { scene, queuedImages, removed } = createSceneHarness([1, 3, 6].map(getPlanetPortraitKey));
    queueFlightPortraits(scene, 10, SECTOR_PATHS[9].paths[0]);
    expect(queuedImages.map(({ key }) => key)).toEqual([9, 10].map(getPlanetPortraitKey));
    expect(removed).toEqual([3, 6].map(getPlanetPortraitKey));
  });

  test('Distant moons also needs the ice world, even when resuming at sector seven', () => {
    const { scene, queuedImages } = createSceneHarness([1, 6].map(getPlanetPortraitKey));
    queueFlightPortraits(scene, 7, SECTOR_PATHS[6].paths[2]);
    expect(queuedImages.map(({ key }) => key)).toEqual([2, 7].map(getPlanetPortraitKey));
  });
});
