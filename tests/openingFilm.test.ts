import { afterAll, expect, mock, test } from 'bun:test';

const saved = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
const image = globalThis.Image;
afterAll(() => {
  if (saved) Object.defineProperty(globalThis, 'navigator', saved);
  globalThis.Image = image;
  mock.restore();
});
const pictures: string[] = [];
globalThis.Image = class {
  set src(url: string) {
    pictures.push(url);
  }
} as unknown as typeof Image;
const connect = (saveData: boolean) =>
  Object.defineProperty(globalThis, 'navigator', { value: { connection: { saveData } }, configurable: true });

test('the menu prepares the opening once, and a failure there leaves Launch its own three attempts', async () => {
  const createOpening = () => {};
  let limit = 0;
  const request = mock(async () => {
    throw new Error('offline');
  });
  mock.module('../src/scenes/shared/moduleRequest', () => ({
    moduleRequest: (_first: unknown, most: number) => {
      limit = most;
      return request;
    },
  }));
  mock.module('../src/films/opening', () => ({ createOpening }));
  const { prepareOpening, OPENING_FIRST } = await import('../src/scenes/shared/openingFilm');
  connect(true);
  await prepareOpening();
  expect(request).not.toHaveBeenCalled();
  expect(pictures).toEqual([]);
  connect(false);
  await expect(prepareOpening()).rejects.toThrow('offline');
  // The menu starts again after every visit to the Atlas or the hangar.
  for (let i = 0; i < 5; i++) await prepareOpening();
  expect(request).toHaveBeenCalledTimes(1);
  expect(limit - request.mock.calls.length).toBe(3);
  expect(pictures).toEqual([OPENING_FIRST]);
});

test('the first frame of the opening is there to load', async () => {
  const { OPENING_FIRST } = await import('../src/scenes/shared/openingFilm');
  expect(await Bun.file('public' + OPENING_FIRST).exists()).toBe(true);
});

test('chapter artwork keeps the shader framing and transparent cutouts', async () => {
  for (const [name, width, height, cutout] of [
    ['goodnight', 1536, 1024, false],
    ['gauntlet', 768, 1152, true],
    ['lookouts', 768, 512, true],
  ] as const) {
    const file = Bun.file(`public/assets/films/${name}.webp`);
    const header = Buffer.from(await file.slice(0, 30).arrayBuffer());
    if (cutout) {
      expect(header.toString('ascii', 8, 16)).toBe('WEBPVP8X');
      expect(header[20] & 16).toBe(16);
      expect(header.readUIntLE(24, 3) + 1).toBe(width);
      expect(header.readUIntLE(27, 3) + 1).toBe(height);
    } else {
      expect(header.toString('ascii', 8, 16)).toBe('WEBPVP8 ');
      expect(header.readUInt16LE(26)).toBe(width);
      expect(header.readUInt16LE(28)).toBe(height);
    }
  }
});
