import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

// Record the interfaces that stay mutable while an older tab is still playing.
// Key prefixes include per-hull, per-slot and photo keys. The Atlas assembles
// its names at runtime, so capture the literal journal arguments as well.
export function releaseContract(root: string) {
  const keys = new Set<string>();
  for (const file of readdirSync('src', { recursive: true, encoding: 'utf8' })) {
    if (!file.endsWith('.ts')) continue;
    const source = readFileSync(join('src', file), 'utf8');
    for (const [key] of source.matchAll(/space-explorer\.[\w.-]+\.v\d+\.?/g)) keys.add(key);
    for (const [, name] of source.matchAll(/planetJournal\(['"]([\w-]+)['"]/g))
      keys.add('space-explorer.' + name + '.v1');
  }
  const art = readdirSync(root, { recursive: true, encoding: 'utf8' })
    .filter((file) => /\.(webp|svg)$/.test(file))
    .sort();
  return Object.fromEntries([
    ...[...keys].sort().map((key) => [key, 'storage']),
    ...art.map((file) => [file, dimensions(file, readFileSync(join(root, file)))]),
  ]) as Record<string, string>;
}

function dimensions(file: string, data: Buffer) {
  if (file.endsWith('.svg')) {
    const box = data.toString().match(/viewBox="([^"]+)"/);
    if (box) return box[1];
  }
  // The three WebP headers store the canvas size differently.
  switch (data.toString('ascii', 12, 16)) {
    case 'VP8 ':
      return (data.readUInt16LE(26) & 0x3fff) + 'x' + (data.readUInt16LE(28) & 0x3fff);
    case 'VP8L': {
      const bits = data.readUInt32LE(21);
      return (bits & 0x3fff) + 1 + 'x' + (((bits >>> 14) & 0x3fff) + 1);
    }
    case 'VP8X':
      return data.readUIntLE(24, 3) + 1 + 'x' + (data.readUIntLE(27, 3) + 1);
  }
  throw Error('Unknown artwork dimensions: ' + file);
}

// A deliberate migration must name the exact previous contract and explain
// how to recover. Remove the exception after that version leaves production.
const migrations: Record<string, string> = {};

export function checkContract(previous: Record<string, string>, next: Record<string, string>, reasons = migrations) {
  for (const [name, value] of Object.entries(previous)) {
    if (next[name] !== value && !reasons[name + '@' + value]?.trim())
      throw Error('Unacknowledged release change: ' + name + '@' + value);
  }
}
