import { execFileSync } from 'node:child_process';
import { constants, copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import vercel from '../../vercel.json';

const rule = vercel.headers.find((rule) => rule.headers.some((h) => h.value.includes('immutable')))!.source;
const immutable = new RegExp('^' + rule + '$');
const budget = 12 * 1024 * 1024;

// Keep the entire old import graph, including unnamed shared chunks and the resize worker.
// Neither HTML nor mutable artwork may replace the new build's files.
export function retainAssets(previous: string, current: string, remaining = budget) {
  const files = readdirSync(previous, { withFileTypes: true })
    .filter((file) => file.isFile() && immutable.test('/assets/' + file.name))
    .map((file) => file.name);
  for (const prefix of ['index-', 'SurfaceScene-', 'Surface-expedition-', 'destinations-']) {
    if (!files.some((name) => name.startsWith(prefix) && !name.endsWith('.css')))
      throw new Error('Missing previous build asset: ' + prefix);
  }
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

if (import.meta.main) {
  const mode = process.argv[2];
  if (!['build', 'merge', 'check'].includes(mode)) throw new Error('Expected build, merge or check');
  const check = mode === 'check';
  const current = check ? 'dist' : '.vercel/output/static';
  if (mode !== 'build' && !statSync(join(current, 'index.html')).isFile()) throw new Error('Missing current entry');
  let remaining = budget;
  for (let i = 1; i <= (check ? 1 : 4); i++) {
    const revision = 'HEAD~' + i;
    const dir = join(process.env.RUNNER_TEMP!, revision);
    try {
      if (mode !== 'merge') rebuild(revision, dir);
      if (mode !== 'build') {
        const bytes = retainAssets(join(dir, 'dist/assets'), join(current, 'assets'), remaining);
        remaining -= bytes;
        console.log('Retained', bytes, 'bytes from', revision);
      }
    } catch (error) {
      if (check) throw error;
      console.warn('::warning::Could not retain ' + revision, String(error));
    }
  }
}
