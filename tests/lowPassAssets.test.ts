import { expect, mock, test } from 'bun:test';
import { mockPhaserModule } from './helpers/phaserMock';

mockPhaserModule();
const retry = mock();
mock.module('../src/ui/loadRetry', () => ({ showLoadRetry: retry }));
const { finishLowPassLoading, queueLowPass } = await import('../src/scenes/gameScene/spectacle/lowPass');

function world() {
  const held = new Set<string>();
  const registry = new Map<string, unknown>();
  let queued: string[] = [];
  const scene = {
    registry,
    textures: { exists: (key: string) => held.has(key), remove: (key: string) => held.delete(key) },
    load: { image: (key: string) => queued.push(key) },
  } as never;
  /** Loads a sector's ground, losing the named sheets on the way. */
  const enter = (level: number, ...lost: string[]) => {
    queued = [];
    queueLowPass(scene, level);
    for (const key of queued) if (!lost.includes(key)) held.add(key);
    return finishLowPassLoading(scene, level);
  };
  return { enter, held, queued: () => queued };
}

test('a lost ground sheet asks for a retry, which fetches only that sheet', () => {
  const { enter, queued } = world();
  expect(enter(3, 'lowpass-relief')).toBe(false);
  expect(retry).toHaveBeenCalledTimes(1);
  expect(enter(3)).toBe(true);
  expect(queued()).toEqual(['lowpass-relief']);
});

test('leaving the sector frees every sheet that arrived, whichever one was lost', () => {
  const { enter, held, queued } = world();
  enter(3, 'lowpass-rock');
  expect(held.size).toBe(2);
  // Sector 2 needs no third sheet, so the last one of sector 3 may not stay behind.
  expect(enter(2)).toBe(true);
  expect([...held]).toEqual(['lowpass-rock', 'lowpass-relief']);
  enter(3);
  // The names are shared, so the next ground must fetch its own copy of all three.
  expect(enter(4)).toBe(true);
  expect(queued()).toHaveLength(3);
});
