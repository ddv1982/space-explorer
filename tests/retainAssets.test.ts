import { expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { retainAssets } from '../scripts/ci/retainAssets';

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
