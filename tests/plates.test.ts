import { expect, test } from 'bun:test';
import { detailedVehicles, coastline, plates, plateUrl, detailUrl, skyResolution } from '../src/scenes/surface/plates';
import { crossings, landings, longitude, nearestLanding } from '../src/systems/exploration/survey';

function loader(initial: number) {
  const resident = new Set([plates[initial]]);
  const queued: string[] = [];
  const signals: AbortSignal[] = [];
  const time = { now: 0 };
  let send: (image: HTMLImageElement | ImageBitmap | null) => void;
  const scene = {
    time,
    textures: {
      addImage: (key: string) => resident.add(key),
      exists: (key: string) => resident.has(key),
      remove: (key: string) => resident.delete(key),
    },
  };
  const stream = coastline(
    scene as never,
    1,
    {
      setTextures(keys: string[]) {
        expect(resident.has(keys[0]) && resident.has(keys[2])).toBe(true);
      },
    } as never,
    initial,
    (url, ready, signal) => {
      signals.push(signal);
      queued.push(plates[plates.findIndex((_, i) => plateUrl(1, i) === url)]);
      send = ready;
    }
  );
  return {
    time,
    stream,
    signals,
    queued,
    resident,
    deliver(success = true, image: HTMLImageElement | ImageBitmap = {} as HTMLImageElement) {
      queued.shift();
      send(success ? image : null);
    },
  };
}
test('landing stays on the selected painting until travelling towards a boundary', () => {
  for (const [region, x] of landings.entries())
    for (const direction of [-1, 1]) {
      const { stream, queued, deliver, resident } = loader(region);
      stream(x);
      stream(x);
      expect(queued).toHaveLength(0);
      const boundary = crossings[direction === 1 ? region : (region + 2) % 3];
      stream(longitude(boundary - direction * 960));
      expect(queued).toEqual([plates[(region + direction + 3) % 3]]);
      deliver();
      const pose = stream(longitude(boundary));
      expect(pose.pair).toBe(direction === 1 ? region : (region + 2) % 3);
      expect(pose.blend).toBeCloseTo(0.19);
      expect(resident.size).toBe(2);
    }
});
test('a reversal aborts obsolete work and closes a late bitmap instead of uploading it', () => {
  const { stream, signals, deliver, resident } = loader(0);
  let closed = 0;
  stream(0);
  stream(-1800);
  stream(0);
  expect(signals[0].aborted).toBeTrue();
  deliver(true, { close: () => closed++ } as unknown as ImageBitmap);
  stream(0);
  expect(closed).toBe(1);
  expect([...resident]).toEqual([plates[0]]);
});

test('faster crossings fetch earlier and braking does not restart the request', () => {
  const { stream, time, queued, signals } = loader(0);
  stream(2300);
  time.now += 20;
  stream(2302);
  expect(queued).toHaveLength(0);
  time.now += 20;
  stream(2314);
  expect(queued).toEqual([plates[1]]);
  time.now += 20;
  stream(2316);
  stream(2316);
  expect(signals[0].aborted).toBeFalse();
  expect(signals).toHaveLength(1);
});

test('a late westbound arrival keeps the visible shore across the wrap', () => {
  const { stream, deliver, resident } = loader(0);
  stream(4900);
  deliver();
  stream(5000);
  stream(-2700);
  deliver();
  const pose = stream(longitude(-3100));
  expect(pose.pair).toBe(2);
  expect(pose.blend).toBeCloseTo(0.19 - 28 / 1240);
  expect(resident).toEqual(new Set([plates[2], plates[0]]));
});

test('a paused skimmer keeps both textures and a failed transfer can be retried on return', () => {
  const { stream, queued, deliver, resident } = loader(0);
  stream(0);
  stream(-1800);
  deliver();
  stream(-1800);
  stream(0);
  expect(resident).toContain(plates[0]);
  stream(3300);
  deliver(false);
  stream(3400);
  expect(queued).toHaveLength(0);
  stream(0);
  stream(3450);
  deliver();
  // A paused skimmer still samples both outgoing textures until its next update.
  expect(resident).toContain(plates[2]);
  stream(3450);
  expect([...resident].sort()).toEqual([plates[0], plates[1]].sort());
});

test('a missed painting recovers without turning back and persistent failures stop retrying', () => {
  const { stream, time, deliver, queued, resident } = loader(0);
  stream(4900);
  for (const delay of [1000, 3000, 9000]) {
    deliver(false);
    stream(6100);
    time.now += delay - 1;
    stream(6100);
    expect(queued).toHaveLength(0);
    time.now++;
    stream(6100);
    expect(queued).toEqual([plates[1]]);
  }
  deliver(false);
  stream(6100);
  time.now += 60000;
  stream(6100);
  expect(queued).toHaveLength(0);
  expect(resident).toContain(plates[0]);
  stream.reconnect();
  stream(6100);
  deliver();
  expect(stream(6100).blend).toBeGreaterThan(0.72);
  expect(resident).toContain(plates[1]);
});

test('the camera keeps the same framing anchor across a region switch', () => {
  for (const [i, x] of crossings.entries()) {
    expect(nearestLanding(longitude(x - 1))).toBe((i + 1) % 3);
    expect(nearestLanding(longitude(x + 1))).toBe((i + 1) % 3);
  }
});

test('streamed bitmaps survive while resident and close on eviction or late delivery', () => {
  const { stream, deliver } = loader(0);
  const closed: string[] = [];
  const bitmap = (id: string) => ({ close: () => closed.push(id) }) as unknown as ImageBitmap;
  stream(4900);
  deliver(true, bitmap('front'));
  stream(5100);
  stream(10600);
  deliver(true, bitmap('refuge'));
  stream(10800);
  expect(closed).toEqual([]);
  stream(17000);
  deliver(true, bitmap('coast'));
  stream(17200);
  expect(closed).toEqual(['front']);
  stream(4800);
  stream.destroy();
  deliver(true, bitmap('late'));
  expect(closed.sort()).toEqual(['coast', 'front', 'late', 'refuge']);
});

test('only capable displays allocate the detailed dome', () => {
  expect(skyResolution('low', 3840, 2160, 8192, false)).toBe(1024);
  expect(skyResolution('auto', 1280, 720, 4096, false)).toBe(1776);
  expect(skyResolution('auto', 1920, 1080, 4096, false)).toBe(2304);
  expect(skyResolution('ultra', 3840, 2160, 4096, false)).toBe(4096);
  expect(skyResolution('ultra', 3840, 2160, 2048, false)).toBe(1776);
  expect(skyResolution('ultra', 3840, 2160, 8192, true)).toBe(1776);
});

test('both exports match each of the 42 source paintings', async () => {
  const manifest = await Bun.file('assets/source/surfaces/coasts.json').json();
  for (const [dir, hash] of [
    ['hd', manifest.grotto.detail],
    ['regions', manifest.grotto.standard],
  ]) {
    expect(Bun.SHA256.hash(await Bun.file(`public/assets/${dir}/grotto.webp`).arrayBuffer(), 'hex')).toBe(hash);
  }
  for (let level = 1; level <= 14; level++)
    for (let index = 0; index < 3; index++) {
      const expected = manifest[level + '-' + index];
      for (const [url, hash] of [
        [plateUrl(level, index), expected.standard],
        [detailUrl(level, index), expected.detail],
      ]) {
        const file = Bun.file('public' + url);
        expect(Bun.SHA256.hash(await file.arrayBuffer(), 'hex')).toBe(hash);
      }
    }
});

test('a late detail upload cannot evict a new coast or delay its standard painting', () => {
  const keys = new Set([plates[0]]);
  const requests = new Map<string, (image: ImageBitmap | null) => void>();
  const closed: string[] = [];
  const bitmap = (id: string) =>
    ({ width: 4096, height: 2048, close: () => closed.push(id) }) as unknown as ImageBitmap;
  const scene = {
    time: { now: 0 },
    textures: {
      exists: (key: string) => keys.has(key),
      remove: (key: string) => keys.delete(key),
      addImage: (key: string) => keys.add(key),
      renameTexture: (from: string, to: string) => {
        expect(keys.delete(from)).toBeTrue();
        keys.add(to);
        return true;
      },
    },
  };
  const sky = {
    width: 4096,
    setTextures: ([a, , b]: string[]) => {
      expect(keys.has(a) && keys.has(b)).toBeTrue();
    },
  };
  const stream = coastline(scene as never, 1, sky as never, 0, (url, ready) => requests.set(url, ready));
  stream(0);
  stream(4900);
  requests.get(plateUrl(1, 1))!(bitmap('standard'));
  stream(6100);
  stream(10600);
  requests.get(plateUrl(1, 2))!(bitmap('next'));
  stream(11800);
  requests.get(detailUrl(1, 0))!(bitmap('obsolete'));
  stream(11800);
  expect(closed).toEqual(['obsolete']);
  requests.get(detailUrl(1, 2))!(bitmap('hd'));
  stream(11800);
  expect(closed).toEqual(['obsolete', 'next']);
  expect(keys).toEqual(new Set([plates[1], plates[2]]));
  stream.destroy();
  expect(closed.sort()).toEqual(['hd', 'next', 'obsolete', 'standard']);
});

test('a decoded detail cannot stack on a standard upload, even across repeated updates', () => {
  const loop = { frame: 1 };
  const keys = new Set([plates[0]]);
  const uploads: string[] = [];
  const scene = {
    game: { loop },
    time: { now: 0 },
    textures: {
      exists: (key: string) => keys.has(key),
      addImage(key: string) {
        uploads.push(key);
        return keys.add(key);
      },
      renameTexture: () => false,
      remove: (key: string) => keys.delete(key),
    },
  };
  let closed = 0;
  const stream = coastline(scene as never, 1, { width: 4096, setTextures() {} } as never, 0, (_, ready) =>
    ready({ width: 4096, height: 2048, close: () => closed++ } as unknown as ImageBitmap)
  );
  stream(4900);
  stream(4900);
  expect(uploads).toEqual([plates[1]]);
  loop.frame++;
  stream(4900);
  expect(uploads).toEqual([plates[1], 'surface-detail']);
  expect(keys).toEqual(new Set([plates[0], plates[1]]));
  expect(closed).toBe(1);
  stream.destroy();
  stream.destroy();
  expect(closed).toBe(3);
});

test('HD strips survive only a live context and publish atomically with a restorable source', async () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'createImageBitmap');
  const loop = { frame: 0 };
  const rows: number[] = [];
  const closed: number[] = [];
  const keys = new Set([plates[0]]);
  const target = { pixels: null as ImageBitmap | null, generateMipmap: () => rows.push(-1) };
  let deleted = 0;
  let released = 0;
  let lose: (() => void) | undefined;
  const renderer = {
    contextLost: false,
    on: (_: string, handler: () => void) => (lose = handler),
    off: () => (lose = undefined),
    gl: {
      isContextLost: () => renderer.contextLost,
      getError: () => 0,
      NO_ERROR: 0,
      texSubImage2D: (_: number, _m: number, _x: number, row: number) => rows.push(row),
    },
    glTextureUnits: { bind() {} },
    createTextureFromSource: () => target,
    deleteTexture: () => deleted++,
  };
  const scene = {
    renderer,
    time: { now: 0 },
    game: { loop },
    textures: {
      exists: (key: string) => keys.has(key),
      addGLTexture: (key: string) => keys.add(key),
      renameTexture: (key: string) => keys.delete(key),
    },
  };
  let swaps = 0;
  const sky = { width: 4096, setTextures: () => swaps++ };
  const bitmap = () => ({ width: 4096, height: 2048, close: () => released++ }) as unknown as ImageBitmap;
  let source = bitmap();
  const stream = coastline(scene as never, 1, sky as never, 0, (_, ready) => ready(source));
  Object.defineProperty(globalThis, 'createImageBitmap', {
    configurable: true,
    value: async (_: ImageBitmap, _x: number, row: number, width: number, height: number) => ({
      width,
      height,
      close: () => closed.push(row),
    }),
  });
  try {
    stream(0);
    stream(0);
    renderer.contextLost = true;
    lose!();
    await Promise.resolve();
    expect(deleted).toBe(1);
    expect(released).toBe(1);
    expect(closed).toEqual([0]);
    loop.frame++;
    stream(0);
    renderer.contextLost = false;
    source = bitmap();
    stream(0);
    stream(0);
    for (let row = 0; row < 2048; row += 256) {
      await Promise.resolve();
      loop.frame++;
      stream(0);
      await Promise.resolve();
      stream(0);
      expect(swaps).toBe(0);
      expect(keys.has('surface-detail')).toBeFalse();
    }
    expect(rows).toEqual([0, 256, 512, 768, 1024, 1280, 1536, 1792, -1]);
    expect(closed).toEqual([0, ...rows.slice(0, -1)]);
    loop.frame++;
    stream(0);
    expect(swaps).toBe(1);
    expect(target.pixels).toBe(source);
    expect(released).toBe(1);
  } finally {
    stream.destroy();
    if (original) Object.defineProperty(globalThis, 'createImageBitmap', original);
    else Reflect.deleteProperty(globalThis, 'createImageBitmap');
  }
  expect(lose).toBeUndefined();
  expect(deleted).toBe(1);
  expect(released).toBe(2);
});

test('sprite detail follows projected scale independently of the panoramic sky', () => {
  expect(detailedVehicles({ width: 1920, height: 1080 })).toBeFalse();
  expect(detailedVehicles({ width: 1680, height: 1050 })).toBeFalse();
  expect(detailedVehicles({ width: 2560, height: 1440 })).toBeTrue();
  expect(detailedVehicles({ width: 3840, height: 2160 })).toBeTrue();
  expect(skyResolution('auto', 2048, 2732, 4096, false, true)).toBe(1776);
  expect(skyResolution('ultra', 2048, 2732, 4096, false, true)).toBe(2560);
});
