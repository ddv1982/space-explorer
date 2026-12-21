import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  constants,
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import vercel from '../../vercel.json';

const rule = vercel.headers.find((rule) => rule.headers.some((h) => h.value.includes('immutable')))!.source;
const immutable = new RegExp('^' + rule + '$');
const budget = 12 * 1024 * 1024;

function immutableFiles(directory: string) {
  return readdirSync(directory, { withFileTypes: true })
    .filter((file) => file.isFile() && immutable.test('/assets/' + file.name))
    .map((file) => file.name)
    .sort();
}

function buildFiles(directory: string) {
  const files = immutableFiles(directory);
  for (const prefix of ['index-', 'SurfaceScene-', 'Surface-expedition-', 'destinations-']) {
    if (!files.some((name) => name.startsWith(prefix) && !name.endsWith('.css')))
      throw new Error('Missing build asset: ' + prefix);
  }
  return files;
}

function generation(root: string, directory: string) {
  const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  if (typeof version !== 'string' || !version) throw Error('Missing build version');
  return { version, files: buildFiles(directory) };
}

function digest(file: string) {
  const bytes = readFileSync(file);
  return { size: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') };
}

export function writeManifest(root: string, generations: ReturnType<typeof generation>[]) {
  const directory = join(root, 'assets');
  // Record shared bytes once, but preserve every generation's complete graph.
  const listed = new Set(generations.flatMap((build) => build.files));
  const files = immutableFiles(directory);
  if (listed.size !== files.length || files.some((file) => !listed.has(file))) throw Error('Incomplete manifest');
  const assets = Object.fromEntries(files.map((file) => [file, digest(join(directory, file))]));
  const manifest = { schema: 1, entry: digest(join(root, 'index.html')), generations, assets };
  writeFileSync(join(root, 'release.json'), JSON.stringify(manifest));
  return manifest;
}

// Keep the entire old import graph, including unnamed shared chunks and the resize worker.
// Neither HTML nor mutable artwork may replace the new build's files.
export function retainAssets(previous: string, current: string, remaining = budget, files = buildFiles(previous)) {
  const additions = files.filter((name) => {
    const target = join(current, name);
    if (!existsSync(target)) return true;
    if (!readFileSync(join(previous, name)).equals(readFileSync(target)))
      throw new Error('Conflicting immutable asset: ' + name);
    return false;
  });
  const bytes = additions.reduce((sum, file) => sum + statSync(join(previous, file)).size, 0);
  if (bytes > remaining) throw new Error('Retention budget exceeded');
  for (const name of additions) copyFileSync(join(previous, name), join(current, name), constants.COPYFILE_EXCL);
  return bytes;
}

function rebuild(revision: string, dir: string) {
  mkdirSync(dir);
  // An isolated archive cannot see the candidate's dependencies or local Vercel environment.
  execFileSync('bash', ['-eo', 'pipefail', '-c', 'git archive "$1" | tar -xf - -C "$2"', 'build', revision, dir]);
  execFileSync('bun', ['install', '--frozen-lockfile', '--ignore-scripts'], { cwd: dir, stdio: 'inherit' });
  execFileSync('bunx', ['--no-install', 'vite', 'build'], { cwd: dir, stdio: 'inherit' });
}

function retain(mode: string) {
  if (!['build', 'merge', 'check'].includes(mode)) throw new Error('Expected build, merge or check');
  const check = mode === 'check';
  const current = check ? 'dist' : '.vercel/output/static';
  if (mode !== 'build' && !statSync(join(current, 'index.html')).isFile()) throw new Error('Missing current entry');
  const assets = join(current, 'assets');
  const generations = mode === 'build' ? [] : [generation('.', assets)];
  let remaining = budget;
  for (let i = 1; i <= (check ? 1 : 4); i++) {
    const revision = 'HEAD~' + i;
    const dir = join(process.env.RUNNER_TEMP!, revision);
    try {
      if (mode !== 'merge') rebuild(revision, dir);
      if (mode !== 'build') {
        const previous = join(dir, 'dist/assets');
        const build = generation(dir, previous);
        const bytes = retainAssets(previous, assets, remaining, build.files);
        generations.push(build);
        remaining -= bytes;
        console.log('Retained', bytes, 'bytes from', revision);
      }
    } catch (error) {
      if (check) throw error;
      console.warn('::warning::Could not retain ' + revision, String(error));
    }
  }
  if (mode !== 'build') writeManifest(current, generations);
}

export async function verifyManifest(expected: string, wait: (ms: number) => Promise<void> = Bun.sleep) {
  // The production alias can still serve the previous build just after promotion.
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await fetch('https://space-explorer.net/release.json', {
        cache: 'no-store',
        signal: AbortSignal.timeout(10000),
      });
      if (!response.ok) throw Error('Production manifest HTTP ' + response.status);
      if ((await response.text()) !== expected) throw Error('Unexpected production release manifest');
      return;
    } catch (error) {
      if (attempt === 3) throw error;
      await wait(1500 * 2 ** attempt);
    }
  }
}

if (import.meta.main) {
  const mode = process.argv[2];
  if (mode === 'verify') await verifyManifest(readFileSync('.vercel/output/static/release.json', 'utf8'));
  else retain(mode);
}
