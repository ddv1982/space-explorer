import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { checkContract } from './releaseContract';
import { candidate, checkEntry, digest, parseManifest, type Digest, type Manifest } from './releaseManifest';

const production = 'https://space-explorer.net/';
const budget = 12 * 1024 * 1024;

async function download(path: string, expected?: Digest) {
  const response = await fetch(production + path, {
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(10000),
  });
  if (response.status !== 200) throw Error(path + ' HTTP ' + response.status);
  if (path.startsWith('assets/') && !/\bimmutable\b/i.test(response.headers.get('cache-control') ?? ''))
    throw Error('Missing immutable header: ' + path);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (expected && (bytes.length !== expected.size || digest(bytes).sha256 !== expected.sha256))
    throw Error('Unexpected bytes: ' + (path || 'index.html'));
  return bytes;
}

async function fetchFiles(manifest: Manifest, names: string[]) {
  const files = new Map<string, Buffer>();
  for (let i = 0; i < names.length; i += 6) {
    await Promise.all(
      names.slice(i, i + 6).map(async (name) => {
        files.set(name, await download('assets/' + name, manifest.assets[name]));
      })
    );
  }
  return files;
}

// A retry after promotion must still protect the release before this one.
// Identify builds by their complete immutable graph, even on a reviewed revert.
export async function retain(root: string, version: string, check: boolean, remaining = budget) {
  const next = candidate(root, version);
  const live = parseManifest((await download('release.json')).toString());
  checkEntry(await download('', live.entry), live.generations[0].files);
  if (live.schema === 2) checkContract(live.contract!, next.contract!);
  for (const [name, old] of Object.entries(live.assets)) {
    if (next.assets[name] && (next.assets[name].sha256 !== old.sha256 || next.assets[name].size !== old.size))
      throw Error('Conflicting immutable asset: ' + name);
  }
  const current = next.generations[0].files;
  const previous = live.generations.filter(
    ({ files }) => files.length !== current.length || files.some((name) => !next.assets[name])
  );
  const additions = new Map<string, Buffer>();
  for (const [index, build] of previous.entries()) {
    if (next.generations.length === 5) break;
    const missing = build.files.filter((name) => !next.assets[name]);
    const size = missing.reduce((sum, name) => sum + live.assets[name].size, 0);
    try {
      if (size > remaining) throw Error('Retention budget exceeded');
      // PRs verify the mandatory graph. Older generations are budget estimates.
      if (!check || index === 0) {
        const verified = await fetchFiles(live, index === 0 ? build.files : missing);
        for (const name of missing) additions.set(name, verified.get(name)!);
      }
    } catch (error) {
      if (index === 0) throw error;
      console.warn('::warning::Skipping release ' + build.version, String(error));
      continue;
    }
    for (const name of missing) next.assets[name] = live.assets[name];
    next.generations.push(build);
    remaining -= size;
    console.log('Retained', size, 'bytes from', build.version);
  }

  // Check before touching the build. Do not copy HTML or mutable artwork.
  const raw = JSON.stringify(next);
  parseManifest(raw);
  if (!check) {
    for (const [name, bytes] of additions) writeFileSync(join(root, 'assets', name), bytes, { flag: 'wx' });
    writeFileSync(join(root, 'release.json'), raw);
  }
  return next;
}

export async function verifyManifest(expected: string, wait: (ms: number) => Promise<void> = Bun.sleep) {
  const manifest = parseManifest(expected);
  const names = new Set(manifest.generations.slice(0, 2).flatMap((build) => build.files));
  // The production alias can still serve the previous build just after promotion.
  for (let attempt = 0; ; attempt++) {
    try {
      if ((await download('release.json')).toString() !== expected)
        throw Error('Unexpected production release manifest');
      await download('', manifest.entry);
      await fetchFiles(manifest, [...names]);
      return;
    } catch (error) {
      if (attempt === 3) throw error;
      await wait(1500 * 2 ** attempt);
    }
  }
}

if (import.meta.main) {
  const mode = process.argv[2];
  const root = '.vercel/output/static';
  if (mode === 'verify') await verifyManifest(readFileSync(join(root, 'release.json'), 'utf8'));
  else if (mode === 'merge' || mode === 'check') {
    const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
    await retain(mode === 'check' ? 'dist' : root, version, mode === 'check');
  } else throw Error('Expected check, merge or verify');
}
