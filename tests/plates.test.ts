import { expect, test } from 'bun:test';
import { coastline, plates, plateUrl } from '../src/scenes/surface/plates';
import { crossings, landings, longitude, nearestLanding } from '../src/systems/exploration/survey';

function loader(initial: number) {
  const resident = new Set([plates[initial]]);
  const queued: string[] = [];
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
    (url, ready) => {
      queued.push(plates[plates.findIndex((_, i) => plateUrl(1, i) === url)]);
      send = ready;
    }
  );
  return {
    time,
    stream,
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
test('a late response keeps the current shore and a failed transfer can be retried on return', () => {
  const { stream, queued, deliver, resident } = loader(0);
  stream(0);
  stream(-1800);
  stream(0);
  deliver();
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
