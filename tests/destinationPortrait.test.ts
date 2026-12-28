import { expect, test } from 'bun:test';
import { EventEmitter } from 'node:events';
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

function visit(failUpload = false, opening?: Promise<void>, flipX = false) {
  const events: string[] = [];
  const lifecycle = new EventEmitter();
  const renderer = { contextLost: false };
  const scene = {
    events: lifecycle,
    renderer,
    textures: {
      addImage(key: string) {
        if (failUpload) throw Error('Rejected optional upload');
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
    x: 100,
    flipX,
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
  const bitmap = { width: 2048, height: 2048, close: () => events.push('close') };
  const pending = Promise.withResolvers<ImageBitmap>();
  let signal!: AbortSignal;
  let src!: string;
  const done = streamDestination(
    scene,
    body,
    9,
    (url, abort) => {
      src = url;
      signal = abort;
      return pending.promise;
    },
    { opening, horizon: !!opening }
  );
  return {
    events,
    body,
    renderer,
    get signal() {
      return signal;
    },
    get src() {
      return src;
    },
    bitmap,
    done,
    shutdown: () => lifecycle.emit('shutdown'),
    frame: () => lifecycle.emit('preupdate'),
    resolve: () => pending.resolve(bitmap as unknown as ImageBitmap),
    reject: pending.reject,
  };
}

test('the opening releases the HD hemisphere after the dissolve, keeping both mirrored limbs aligned', async () => {
  for (const flip of [true, false]) {
    const fade = Promise.withResolvers<void>();
    const v = visit(false, fade.promise, flip);
    expect(v.src).toBeUndefined();
    fade.resolve();
    await Promise.resolve();
    expect(v.src).toBe('/assets/planets/horizon-9.webp');
    Object.assign(v.bitmap, { width: 1536, height: 3072 });
    v.resolve();
    await v.done;
    v.frame();
    expect(v.body.x).toBe(flip ? 308 : -108);
    expect(v.events).toEqual(['add horizon-9', 'show horizon-9', '416x832']);
    v.shutdown();
    expect(v.events.slice(-2)).toEqual(['remove horizon-9', 'close']);
  }
});

test('leaving during the opening dissolve cancels the optional close-up before it starts', async () => {
  const fade = Promise.withResolvers<void>();
  const v = visit(false, fade.promise);
  v.shutdown();
  fade.resolve();
  await v.done;
  expect(v.src).toBeUndefined();
  expect(v.events).toEqual([]);
});

test('only the destination streams, preserving the still pose and releasing the upload at shutdown', async () => {
  const v = visit();
  expect(v.src).toBe('/assets/planets/portrait-hd-9.webp');
  expect(v.events).toEqual([]);
  v.resolve();
  await v.done;
  v.renderer.contextLost = true;
  v.frame();
  expect(v.events).toEqual([]);
  v.renderer.contextLost = false;
  v.frame();
  expect(v.events).toEqual(['add portrait-hd-9', 'show portrait-hd-9', '832x832']);
  v.shutdown();
  expect(v.events.slice(-2)).toEqual(['remove portrait-hd-9', 'close']);
});

test('failed uploads and malformed or stale decodes never replace the fallback', async () => {
  const failed = visit(),
    rejected = visit(true),
    stale = visit(),
    malformed = visit();
  failed.reject();
  rejected.resolve();
  stale.shutdown();
  stale.resolve();
  malformed.bitmap.width = 1024;
  malformed.resolve();
  for (const v of [failed, stale, malformed, rejected]) {
    await v.done;
    v.frame();
    v.shutdown();
    expect(v.events).toEqual(v === failed ? [] : ['close']);
  }
});

test('shutdown cancels the queued upload even when the scene restarts before the next frame', async () => {
  const v = visit();
  v.resolve();
  await v.done;
  v.shutdown();
  expect(v.signal.aborted).toBe(true);
  v.frame();
  expect(v.events).toEqual(['close']);
});
