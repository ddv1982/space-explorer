import { afterEach, beforeEach, expect, test } from 'bun:test';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkContract } from '../scripts/ci/releaseContract';
import { digest, parseManifest, type Manifest } from '../scripts/ci/releaseManifest';
import { retain, verifyManifest } from '../scripts/ci/retainAssets';

const original = globalThis.fetch;
const current = 'index-new12345.js';
const old = 'index-old12345.js';
const shared = 'D4BBSG7-.js';
const optional = ['SurfaceScene-Pk9PSMjb.css', 'resizePlate.worker-CD5WoKRZ.js'];
const html = (name: string) => '<script type="module" src="/assets/' + name + '"></script>';
const hash = (text: string) => digest(Buffer.from(text));
let root: string;
let live: Manifest;
let fault: (name: string) => Response | undefined;
const requested = new Set<string>();

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'open-game-'));
  mkdirSync(join(root, 'assets'));
  writeFileSync(join(root, 'index.html'), html(current));
  for (const file of [current, shared]) writeFileSync(join(root, 'assets', file), file);
  live = {
    schema: 1,
    entry: hash(html(old)),
    generations: [
      { version: '1.0.1', files: [old, shared] },
      { version: '1.0.0', files: optional },
    ],
    assets: Object.fromEntries([old, shared, ...optional].map((name) => [name, hash(name)])),
  };
  requested.clear();
  fault = () => undefined;
  globalThis.fetch = (async (url: string) => {
    const name = new URL(url).pathname.replace(/^\/(assets\/)?/, '');
    requested.add(name);
    const bad = fault(name);
    if (bad) return bad;
    if (name === 'release.json') return new Response(JSON.stringify(live));
    if (!name) return new Response(html(live.generations[0].files.includes(current) ? current : old));
    return new Response(name, { headers: { 'cache-control': 'public, max-age=31536000, immutable' } });
  }) as unknown as typeof fetch;
});
afterEach(() => {
  globalThis.fetch = original;
  rmSync(root, { recursive: true, force: true });
});

test('PRs check production without writes, then deploy retains whole graphs within the exact budget', async () => {
  const bytes = old.length + optional.join('').length;
  const preview = await retain(root, '1.0.2', true, bytes);
  expect(requested.has(old)).toBe(true);
  expect(requested.has(optional[0])).toBe(false);
  expect(existsSync(join(root, 'release.json'))).toBe(false);
  expect(existsSync(join(root, 'assets', old))).toBe(false);
  const result = await retain(root, '1.0.2', false, bytes);
  expect(result).toEqual(preview);
  expect(result.schema).toBe(2);
  expect(result.generations.slice(1)).toEqual(live.generations);
  expect(result.entry).toEqual(hash(html(current)));
  expect(result.contract?.['space-explorer.crossing.v1.']).toBe('storage');
  expect(result.contract?.['space-explorer.letters.v1']).toBe('storage');
  expect(parseManifest(readFileSync(join(root, 'release.json'), 'utf8'))).toEqual(result);
  for (const name of Object.keys(result.assets)) expect(readFileSync(join(root, 'assets', name), 'utf8')).toBe(name);
});

test('unavailable, altered or non-immutable mandatory assets stop publication before copying', async () => {
  for (const bad of [
    () => new Response(null, { status: 404 }),
    () => new Response(old),
    () => new Response('x'.repeat(old.length), { headers: { 'cache-control': 'immutable' } }),
    () => {
      throw Error('timeout');
    },
  ]) {
    fault = (name) => (name === old ? bad() : undefined);
    await expect(retain(root, '1.0.2', false)).rejects.toThrow();
  }
  fault = () => undefined;
  await expect(retain(root, '1.0.2', false, old.length - 1)).rejects.toThrow('budget');
  live.assets[shared] = hash('different');
  await expect(retain(root, '1.0.2', false)).rejects.toThrow('Conflicting');
  expect(readdirSync(join(root, 'assets')).sort()).toEqual([shared, current]);
  expect(existsSync(join(root, 'release.json'))).toBe(false);
});

test('a failed optional file omits its whole release and a rerun still requires the predecessor', async () => {
  fault = (name) => (name === optional[1] ? new Response(null, { status: 404 }) : undefined);
  const result = await retain(root, '1.0.2', false);
  expect(result.generations.length).toBe(2);
  expect(existsSync(join(root, 'assets', optional[0]))).toBe(false);
  rmSync(join(root, 'assets', old));
  live = result;
  fault = (name) => (name === old ? new Response(null, { status: 404 }) : undefined);
  await expect(retain(root, '1.0.2', true)).rejects.toThrow('404');
});

test('never resolve an untrusted release path or an incomplete graph', () => {
  for (const name of ['../index-old12345.js', 'a\\b-old12345.js', 'https:bad-old12345.js', 'index.html', 'sky.webp']) {
    live.generations[0].files = [old, name];
    live.assets[name] = hash(name);
    expect(() => parseManifest(JSON.stringify(live))).toThrow('Invalid immutable asset');
  }
  live.generations[0].files = [old, shared];
  expect(() => parseManifest(JSON.stringify(live))).toThrow('Incomplete manifest');
});

test('removed keys and changed artwork need explicit recovery notes', () => {
  const old = { 'sky.webp': '320x240', journal: 'storage' };
  const next = { 'sky.webp': '640x480' };
  const reasons = { 'sky.webp@320x240': 'The original frame grid is unchanged' };
  expect(() => checkContract(old, next)).toThrow('sky.webp');
  expect(() => checkContract(old, next, reasons)).toThrow('journal');
  expect(() =>
    checkContract(old, next, { ...reasons, 'journal@storage': 'Read the old key during migration' })
  ).not.toThrow();
});

test('promotion retries propagation, then checks the live page and both required graphs', async () => {
  const raw = JSON.stringify(live);
  const delays: number[] = [];
  const wait = async (ms: number) => {
    delays.push(ms);
  };
  fault = (name) => (name === 'release.json' && !delays.length ? new Response('previous') : undefined);
  await verifyManifest(raw, wait);
  expect(delays).toEqual([1500]);
  expect(requested).toEqual(new Set(['release.json', '', ...Object.keys(live.assets)]));
  for (const failed of ['release.json', '', optional[0]]) {
    delays.length = 0;
    fault = (name) => (name === failed ? new Response('stale') : undefined);
    await expect(verifyManifest(raw, wait)).rejects.toThrow();
    expect(delays).toEqual([1500, 3000, 6000]);
  }
});
