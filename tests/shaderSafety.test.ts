import { expect, test } from 'bun:test';
import { Glob } from 'bun';

const EDGE = String.raw`\s*((?:vec[234]\()?[-\w.*+/]+\)?)\s*,`;
const CALL = new RegExp(String.raw`smoothstep\(${EDGE}${EDGE}`, 'g');

/** The value of an edge made of numbers and the file's own constants, or NaN when it depends on more. */
function value(edge: string, constants: Map<string, string>) {
  const sum = edge.replace(/^vec[234]\((.*)\)$/, '$1');
  // A swizzle such as `edge.x` is never a constant, whatever its parts are called.
  if (/[A-Za-z_]\w*\.|\.[A-Za-z_]/.test(sum)) return NaN;
  const names = sum.match(/[A-Za-z_]\w*/g) ?? [];
  if (names.some((name) => !constants.has(name))) return NaN;
  const numbers = sum
    .replace(/[A-Za-z_]\w*/g, (name) => constants.get(name)!)
    .replace(/(\d)\.(?!\d)/g, '$1.0')
    .replace(/--/g, '+');
  return /^[-\d.*+/]+$/.test(numbers) ? Number(new Function(`return ${numbers}`)()) : NaN;
}

// GLSL leaves smoothstep undefined unless the first edge is the smaller one. Desktop drivers forgive it, phones may not.
test('no shader runs smoothstep backwards', async () => {
  const backwards: string[] = [];
  let seen = 0;
  for await (const path of new Glob('src/**/*.ts').scan('.')) {
    const text = await Bun.file(path).text();
    const constants = new Map(
      [...text.matchAll(/const (?:float )?(\w+) ?= ?(-?[\d.]+);/g)].map(([, name, number]) => [name, number])
    );
    for (const [call, from, to] of text.matchAll(CALL)) {
      const low = value(from, constants),
        high = value(to, constants);
      if (Number.isNaN(low + high)) continue;
      seen++;
      if (low >= high) backwards.push(`${path}: ${call}`);
    }
  }
  expect(seen).toBeGreaterThan(200);
  expect(backwards).toEqual([]);
});
