/// <reference types="bun" />

import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import durations from './browserDurations.json';

// Seconds per case on GitHub's software renderer, [desktop, mobile], from the
// Playwright JUnit reports. Estimates only affect placement, never inclusion.
const estimates: Record<string, number[]> = durations;

function discover(...args: string[]): string[] {
  const output = execFileSync('bun', ['run', 'test:e2e', '--list', '--reporter=list', ...args], {
    encoding: 'utf8',
    env: { ...process.env, FORCE_COLOR: '0' },
  });
  const lines = output
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.startsWith('['));
  if (!lines.length || lines.length !== Number(output.match(/Total: (\d+) tests?/)?.[1])) {
    throw new Error('Could not read the full Playwright test list');
  }
  return lines;
}

function seconds(line: string): number {
  const title = line
    .split(' › ')
    .pop()!
    .replace(/( @(webkit|mobile-only|desktop-only))+$/, '');
  return estimates[title]?.[line.startsWith('[chromium-mobile]') ? 1 : 0] ?? 20;
}

const [index, count, path] = process.argv.slice(2);
const shards = Array.from({ length: Number(count) }, () => ({ seconds: 0, tests: [] as string[] }));
const selected = shards[Number(index) - 1];
if (!selected || !path) throw new Error('Usage: bun scripts/ci/browserShard.ts <index> <count> <test-list>');

// Place the longest cases first so the two expensive render samples run independently.
for (const test of discover().sort((a, b) => seconds(b) - seconds(a))) {
  const shard = shards.reduce((a, b) => (a.seconds <= b.seconds ? a : b));
  shard.tests.push(test);
  shard.seconds += seconds(test);
}

writeFileSync(path, selected.tests.join('\n') + '\n');
// Fail before running if Playwright's test-list format ever stops round-tripping.
if (discover('--test-list', path).sort().join('\n') !== selected.tests.sort().join('\n')) {
  throw new Error('Playwright did not select the expected tests');
}
console.log(`Shard ${index}/${count}: ${selected.tests.length} tests, estimated ${selected.seconds}s`);
