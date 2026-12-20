import { expect, test } from 'bun:test';
import { EventEmitter } from 'node:events';
import type Phaser from 'phaser';
import { capturePhoto, photoDensity, photoResolution } from '../src/systems/photo';

function camera() {
  const events = new EventEmitter();
  const sequence: (boolean | string)[] = [];
  events.on(photoResolution, (high: boolean) => sequence.push(high));
  let encoded: BlobCallback | undefined;
  const canvas = {
    toBlob(done: BlobCallback, mime: string) {
      sequence.push(mime);
      encoded = done;
    },
  };
  const renderer = { contextLost: false };
  const game = { events, renderer, canvas } as unknown as Phaser.Game;
  const results: (Blob | null)[] = [];
  return {
    events,
    renderer,
    canvas,
    results,
    sequence,
    finish: () => encoded?.(new Blob()),
    shoot: (active = () => true) => capturePhoto(game, active, (blob) => results.push(blob)),
  };
}

test('a postcard reaches 4K, caps supersampling at 3x and respects device and native sizes', () => {
  expect(photoDensity({ width: 1280, height: 720 }, 4096)).toBe(3);
  expect(photoDensity({ width: 1920, height: 1080 }, 4096)).toBe(2);
  expect(photoDensity({ width: 390, height: 844 }, 4096)).toBe(3);
  expect(photoDensity({ width: 768, height: 1024 }, 2048)).toBe(2);
  expect(photoDensity({ width: 5120, height: 2880 }, 4096)).toBe(1);
});

test('only the rendered canvas is encoded; the next frame restores density before compression finishes', () => {
  const c = camera();
  c.shoot();
  c.events.emit('postrender');
  expect(c.sequence).toEqual([]);
  c.events.emit('prestep');
  expect(c.sequence).toEqual([true]);
  c.events.emit('postrender');
  c.events.emit('prestep');
  c.events.emit('postrender');
  expect(c.sequence).toEqual([true, 'image/png', false]);
  expect(c.results).toEqual([]);
  c.finish();
  expect(c.results[0]).toBeInstanceOf(Blob);
});

test('leaving before capture, context loss and encoder failure never save a different or blank frame', () => {
  const c = camera();
  c.shoot(() => false);
  c.events.emit('prestep');
  expect(c.sequence).toEqual([]);
  c.shoot();
  c.events.emit('prestep');
  c.renderer.contextLost = true;
  c.events.emit('postrender');
  c.renderer.contextLost = false;
  c.canvas.toBlob = () => {
    throw new Error('tainted canvas');
  };
  c.shoot();
  c.events.emit('prestep');
  c.events.emit('postrender');
  c.events.emit('prestep');
  expect(c.results).toEqual([null, null, null]);
  expect(c.sequence).toEqual([true, false, true, false]);
});
