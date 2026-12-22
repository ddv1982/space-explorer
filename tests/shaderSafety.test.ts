import { expect, test } from 'bun:test';
import { Glob } from 'bun';

/** Every `smoothstep(a, b,` in the source whose two edges are plain numbers. */
const EDGES = /smoothstep\(\s*(-?\d*\.?\d+\.?)\s*,\s*(-?\d*\.?\d+\.?)\s*,/g;

// GLSL leaves smoothstep undefined unless the first edge is the smaller one. Desktop drivers forgive it, phones may not.
test('no shader runs smoothstep backwards', async () => {
  const backwards: string[] = [];
  let seen = 0;
  for await (const path of new Glob('src/**/*.ts').scan('.')) {
    for (const [call, from, to] of (await Bun.file(path).text()).matchAll(EDGES)) {
      seen++;
      if (Number(from) >= Number(to)) backwards.push(`${path}: ${call}`);
    }
  }
  expect(seen).toBeGreaterThan(200);
  expect(backwards).toEqual([]);
});
