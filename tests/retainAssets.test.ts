import { expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { retainAssets, verifyManifest, writeManifest } from '../scripts/ci/retainAssets';

test('promotion tolerates a late edge but never accepts a stale or missing release', async () => {
  const original = globalThis.fetch;
  const delays: number[] = [];
  const wait = async (ms: number) => {
    delays.push(ms);
  };
  let requests = 0;
  try {
    globalThis.fetch = (async () => {
      requests++;
      if (requests === 1) return new Response('old');
      if (requests === 2) throw Error('offline');
      if (requests === 3) return new Response('current', { status: 404 });
      return new Response('current');
    }) as unknown as typeof fetch;
    await verifyManifest('current', wait);
    expect(requests).toBe(4);
    expect(delays).toEqual([1500, 3000, 6000]);
    await verifyManifest('current', wait);
    expect(requests).toBe(5);
    await expect(verifyManifest('next', wait)).rejects.toThrow('Unexpected production release manifest');
    expect(requests).toBe(9);
  } finally {
    globalThis.fetch = original;
  }
});

test('release manifest records exact bytes and complete newest-first graphs without mutable assets', () => {
  const root = mkdtempSync(join(tmpdir(), 'manifest-'));
  try {
    const assets = join(root, 'assets');
    mkdirSync(assets);
    writeFileSync(join(root, 'index.html'), 'current');
    const shared = 'D4BBSG7-.js';
    const generations = [
      { version: '2.0.0', files: ['index-new12345.js', shared] },
      { version: '1.0.0', files: ['index-old12345.js', shared] },
    ];
    for (const name of [...generations.flatMap((build) => build.files), 'sky.webp'])
      writeFileSync(join(assets, name), 'abc');
    expect(() => writeManifest(root, generations.slice(0, 1))).toThrow('Incomplete manifest');
    const manifest = writeManifest(root, generations);
    expect(JSON.parse(readFileSync(join(root, 'release.json'), 'utf8'))).toEqual(manifest);
    expect(manifest.entry.size).toBe(7);
    expect(manifest.generations).toEqual(generations);
    expect(Object.keys(manifest.assets)).toEqual([shared, 'index-new12345.js', 'index-old12345.js']);
    expect(manifest.assets[shared]).toEqual({
      size: 3,
      sha256: 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('open sessions keep immutable imports, never stale documents or conflicting bytes', () => {
  const root = mkdtempSync(join(tmpdir(), 'landing-'));
  try {
    const previous = join(root, 'old');
    const current = join(root, 'new');
    mkdirSync(previous);
    mkdirSync(current);
    const graph = [
      'index-DHnaIy4K.js',
      'SurfaceScene-B61D8ESg.js',
      'SurfaceScene-Pk9PSMjb.css',
      'Surface-expedition-MHHx7XES.js',
      'destinations-3XdUTe6S.json',
      'D4BBSG7-.js',
      'resizePlate.worker-CD5WoKRZ.js',
    ];
    for (const name of [...graph, 'index.html', 'main.js', 'data.json', 'sky.webp', 'index-DHnaIy4K.js.map'])
      writeFileSync(join(previous, name), name);
    writeFileSync(join(current, 'index-new12345.js'), 'current');
    expect(() => retainAssets(previous, current, 1)).toThrow('Retention budget');
    expect(readdirSync(current)).toEqual(['index-new12345.js']);
    expect(retainAssets(previous, current)).toBeGreaterThan(0);
    expect(retainAssets(previous, current)).toBe(0);
    expect(readdirSync(current).sort()).toEqual([...graph, 'index-new12345.js'].sort());
    for (const name of graph) expect(readFileSync(join(current, name), 'utf8')).toBe(name);
    const collision = join(current, graph[0]);
    writeFileSync(collision, 'different');
    expect(() => retainAssets(previous, current)).toThrow('Conflicting immutable asset');
    expect(readFileSync(collision, 'utf8')).toBe('different');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
