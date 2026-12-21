import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import vercel from '../../vercel.json';
import { releaseContract } from './releaseContract';

const rule = vercel.headers.find((rule) => rule.headers.some((h) => h.value.includes('immutable')))!.source;
const immutable = new RegExp('^' + rule + '$');

export interface Generation {
  version: string;
  files: string[];
}

export function digest(bytes: Buffer) {
  return { size: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') };
}

export type Digest = ReturnType<typeof digest>;
export interface Manifest {
  schema: 1 | 2;
  entry: Digest;
  generations: Generation[];
  assets: Record<string, Digest>;
  contract?: Record<string, string>;
}

function validDigest(value: Digest) {
  return Number.isSafeInteger(value?.size) && value.size > 0 && /^[a-f0-9]{64}$/.test(value.sha256);
}

// Validate the whole index before any file name becomes a path or URL.
export function parseManifest(raw: string): Manifest {
  const data: Manifest = JSON.parse(raw);
  if (
    (data.schema !== 1 && data.schema !== 2) ||
    !validDigest(data.entry) ||
    !Array.isArray(data.generations) ||
    !data.generations.length ||
    data.generations.length > 5
  )
    throw Error('Invalid release manifest');
  if (
    data.schema === 2 &&
    (!data.contract ||
      typeof data.contract !== 'object' ||
      Array.isArray(data.contract) ||
      !Object.keys(data.contract).length ||
      !Object.values(data.contract).every((value) => typeof value === 'string' && value.length))
  )
    throw Error('Invalid release contract');
  const listed = new Set<string>();
  for (const { version, files } of data.generations) {
    if (
      !/^\d+\.\d+\.\d+$/.test(version) ||
      !Array.isArray(files) ||
      !files.every((name) => typeof name === 'string') ||
      new Set(files).size !== files.length ||
      !files.some((name) => name.endsWith('.js'))
    )
      throw Error('Invalid release generation');
    for (const name of files) {
      if (!/^[\w.-]+$/.test(name) || !immutable.test('/assets/' + name) || !validDigest(data.assets[name]))
        throw Error('Invalid immutable asset: ' + name);
      listed.add(name);
    }
  }
  if (listed.size !== Object.keys(data.assets).length) throw Error('Incomplete manifest');
  return data;
}

export function checkEntry(html: Buffer, files: string[]) {
  const entry = html.toString().match(/src="\/assets\/([^"]+\.js)"/)?.[1];
  if (!entry || !files.includes(entry)) throw Error('Missing build entry');
}

export function candidate(root: string, version: string): Manifest {
  const directory = join(root, 'assets');
  const files = readdirSync(directory, { withFileTypes: true })
    .filter((file) => file.isFile() && immutable.test('/assets/' + file.name))
    .map((file) => file.name)
    .sort();
  const assets = Object.fromEntries(files.map((file) => [file, digest(readFileSync(join(directory, file)))]));
  const html = readFileSync(join(root, 'index.html'));
  checkEntry(html, files);
  return { schema: 2, entry: digest(html), generations: [{ version, files }], assets, contract: releaseContract(root) };
}
