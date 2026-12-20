import { expect, test } from 'bun:test';
import type Phaser from 'phaser';
import { getTotalLevels } from '../src/config/LevelsConfig';
import { streamDestination } from '../src/systems/flight/destinationPortrait';
import { orbitPalette } from '../src/systems/flight/orbitPalette';

test('all destinations have distinct reflected light and 2048px WebPs under 5 MiB combined', async () => {
  const count = getTotalLevels();
  expect(new Set(orbitPalette.map(([night]) => night)).size).toBe(count);
  let bytes = 0;
  for (let i = 1; i <= count; i++) {
    const file = Bun.file(new URL(`../public/assets/planets/portrait-hd-${i}.webp`, import.meta.url));
    const header = Buffer.from(await file.slice(0, 30).arrayBuffer());
    expect(header.toString('ascii', 8, 16)).toBe('WEBPVP8X');
    expect(header.readUIntLE(24, 3) + 1).toBe(2048);
    expect(header.readUIntLE(27, 3) + 1).toBe(2048);
    bytes += file.size;
  }
  expect(bytes).toBeLessThan(5 * 1024 * 1024);
});

function visit() {
  const events: string[] = [];
  let shutdown!: () => void;
  const scene = {
    events: {
      once: (name: string, fn: () => void) => {
        expect(name).toBe('shutdown');
        shutdown = fn;
      },
    },
    textures: {
      addImage(key: string) {
        events.push(`add ${key}`);
        return {};
      },
      remove(key: string) {
        events.push(`remove ${key}`);
      },
    },
  } as unknown as Phaser.Scene;
  const body = {
    scene,
    displayWidth: 832,
    displayHeight: 832,
    setTexture(key: string) {
      events.push(`show ${key}`);
      return this;
    },
    setDisplaySize(w: number, h: number) {
      events.push(`${w}x${h}`);
    },
  } as unknown as Phaser.GameObjects.Image;
  let resolve!: () => void;
  let reject!: () => void;
  const pending = new Promise<void>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  const image = { naturalWidth: 2048, naturalHeight: 2048, src: '', decode: () => pending, removeAttribute: () => {} };
  const done = streamDestination(scene, body, 9, image as unknown as HTMLImageElement);
  return { events, shutdown, image, resolve, reject, done };
}

test('only the destination streams, preserving the still pose and releasing the upload at shutdown', async () => {
  const v = visit();
  expect(v.image.src).toBe('/assets/planets/portrait-hd-9.webp');
  expect(v.events).toEqual([]);
  v.resolve();
  await v.done;
  expect(v.events).toEqual(['add portrait-hd-9', 'show portrait-hd-9', '832x832']);
  v.shutdown();
  expect(v.events.at(-1)).toBe('remove portrait-hd-9');
});

test('failed, malformed or stale decodes never replace the fallback', async () => {
  const failed = visit(),
    stale = visit(),
    malformed = visit();
  failed.reject();
  stale.shutdown();
  stale.resolve();
  malformed.image.naturalWidth = 1024;
  malformed.resolve();
  for (const v of [failed, stale, malformed]) {
    await v.done;
    expect(v.events).toEqual([]);
  }
});
