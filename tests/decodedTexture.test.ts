import { expect, test } from 'bun:test';
import { decodeTexture } from '../src/systems/decodedTexture';

test('only downsampled plates use a worker, with an identical fallback unless the visit was cancelled', async () => {
  const saved = ['window', 'Worker', 'createImageBitmap'].map(
    (key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)] as const
  );
  const inline: ImageBitmapOptions[] = [];
  const requests: ImageBitmapOptions[] = [];
  let closed = 0;
  const controller = new AbortController();
  const url = 'data:image/webp;base64,AAAA';
  class Decoder {
    onmessage?: (event: { data: unknown }) => void;
    postMessage({ options }: { options: ImageBitmapOptions }) {
      requests.push(options);
      if (requests.length === 3) controller.abort();
      else this.onmessage?.({ data: requests.length === 1 ? { width: 3072 } : null });
    }
    terminate() {
      closed++;
    }
  }
  try {
    Object.assign(globalThis, {
      window: globalThis,
      Worker: Decoder,
      createImageBitmap(_blob: Blob, options: ImageBitmapOptions) {
        inline.push(options);
        return Promise.resolve({ width: options.resizeWidth ?? 4096 });
      },
    });
    const load = (width?: number) => decodeTexture(url, controller.signal, width);
    await load();
    await load(4096);
    expect(requests).toHaveLength(0);
    expect((await load(3072)).width).toBe(3072);
    expect(inline).toHaveLength(2);
    expect((await load(3072)).width).toBe(3072);
    expect(inline[2]).toEqual(requests[0]);
    expect(inline[2]).toMatchObject({
      resizeWidth: 3072,
      resizeHeight: 1536,
      imageOrientation: 'flipY',
      premultiplyAlpha: 'premultiply',
      resizeQuality: 'high',
    });
    const aborted = await load(3072).catch((error: unknown) => error);
    expect(controller.signal.aborted).toBeTrue();
    expect(aborted).toBe(controller.signal.reason);
    expect(inline).toHaveLength(3);
    expect(closed).toBe(3);
  } finally {
    for (const [key, descriptor] of saved) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
  }
});
