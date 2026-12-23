/// <reference types="bun" />

import { brotliCompressSync, constants, gzipSync } from 'node:zlib';
import { surfaces } from '../src/config/surfaces';
import { promises as fs } from 'node:fs';
import path from 'node:path';

const DIST_DIR = path.resolve(process.cwd(), 'dist');
const DEFAULT_MAX_ASSET_KB = 3500;
// Account for destination-only assets separately from the base installation.
const BASE_KB = 50 * 1024;
const TRAVEL_KB = 9550;
const HD_KB = 50 * 1024;
const LANDSCAPE_KB = 1280;
const WILDLIFE_KB = 700;
const REPLIES_KB = 512;
const FRONTIER_KB = 960;
const DEFAULT_MAX_TOTAL_KB = Math.min(
  120 * 1024,
  BASE_KB + TRAVEL_KB + HD_KB + LANDSCAPE_KB + WILDLIFE_KB + REPLIES_KB + FRONTIER_KB
);
const DEFAULT_MAX_JS_ASSET_KB = 1500;
// Phaser and the core keep their 2,108 KiB. Films, set pieces and the living wonder of each
// of the 14 worlds add their own limits below.
const DEFAULT_MAX_TOTAL_JS_KB = 3240;
// Boss arenas, the score and the enemy make loader ship with combat. Wildlife and road systems load on landing.
const DEFAULT_MAX_APP_JS_KB = 568;
const DEFAULT_MAX_APP_JS_GZIP_KB = 210;
const SURFACE_GZIP_KB = 90;
const SURFACE_RAW_KB = 200;
// The living wonder of one world. A landing fetches only its own.
const WONDER_RAW_KB = 24;
const WONDER_GZIP_KB = 9;
const FILM_RAW_KB = 6;
const FILM_GZIP_KB = 3;
// Three.js, the ship models and the 3D films. Fetched on demand, never on the Command Deck.
const STAGE_RAW_KB = 960;
const STAGE_GZIP_KB = 260;
// The low pass and capital ships. Fetched with combat.
const SPECTACLE_RAW_KB = 110;
const SPECTACLE_GZIP_KB = 40;

interface BundleArgs {
  check: boolean;
  maxAssetKb?: number;
  maxTotalKb?: number;
  maxJsAssetKb?: number;
  maxTotalJsKb?: number;
  maxAppJsKb?: number;
  maxAppJsGzipKb?: number;
}

interface BundleItem {
  file: string;
  rawBytes: number;
  gzipBytes: number;
}

async function walkFiles(dir: string): Promise<string[]> {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const files = await Promise.all(
    entries.map(async (entry) => {
      const fullPath = path.join(dir, entry.name);

      if (entry.isDirectory()) {
        return walkFiles(fullPath);
      }

      return [fullPath];
    })
  );

  return files.flat();
}

function parseNumber(value: string | undefined, name: string): number {
  const parsed = Number(value);

  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new Error(`Invalid ${name}: ${value}`);
  }

  return parsed;
}

function parseArgs(argv: string[]): BundleArgs {
  const result: BundleArgs = {
    check: false,
    maxAssetKb: undefined,
    maxTotalKb: undefined,
    maxJsAssetKb: undefined,
    maxTotalJsKb: undefined,
    maxAppJsKb: undefined,
    maxAppJsGzipKb: undefined,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];

    if (arg === '--check') {
      result.check = true;
      continue;
    }

    if (arg.startsWith('--max-asset-kb=')) {
      result.maxAssetKb = parseNumber(arg.split('=')[1], '--max-asset-kb');
      continue;
    }

    if (arg === '--max-asset-kb') {
      const value = argv[i + 1];
      result.maxAssetKb = parseNumber(value, '--max-asset-kb');
      i += 1;
      continue;
    }

    if (arg.startsWith('--max-total-kb=')) {
      result.maxTotalKb = parseNumber(arg.split('=')[1], '--max-total-kb');
      continue;
    }

    if (arg === '--max-total-kb') {
      const value = argv[i + 1];
      result.maxTotalKb = parseNumber(value, '--max-total-kb');
      i += 1;
      continue;
    }

    if (arg.startsWith('--max-js-asset-kb=')) {
      result.maxJsAssetKb = parseNumber(arg.split('=')[1], '--max-js-asset-kb');
      continue;
    }

    if (arg === '--max-js-asset-kb') {
      const value = argv[i + 1];
      result.maxJsAssetKb = parseNumber(value, '--max-js-asset-kb');
      i += 1;
      continue;
    }

    if (arg.startsWith('--max-total-js-kb=')) {
      result.maxTotalJsKb = parseNumber(arg.split('=')[1], '--max-total-js-kb');
      continue;
    }

    if (arg === '--max-total-js-kb') {
      const value = argv[i + 1];
      result.maxTotalJsKb = parseNumber(value, '--max-total-js-kb');
      i += 1;
      continue;
    }

    if (arg.startsWith('--max-app-js-kb=')) {
      result.maxAppJsKb = parseNumber(arg.split('=')[1], '--max-app-js-kb');
      continue;
    }

    if (arg === '--max-app-js-kb') {
      result.maxAppJsKb = parseNumber(argv[i + 1], '--max-app-js-kb');
      i += 1;
      continue;
    }

    if (arg.startsWith('--max-app-js-gzip-kb=')) {
      result.maxAppJsGzipKb = parseNumber(arg.split('=')[1], '--max-app-js-gzip-kb');
      continue;
    }

    if (arg === '--max-app-js-gzip-kb') {
      result.maxAppJsGzipKb = parseNumber(argv[i + 1], '--max-app-js-gzip-kb');
      i += 1;
      continue;
    }

    throw new Error(`Unknown argument: ${arg}`);
  }

  return result;
}

function formatKb(bytes: number): string {
  return `${(bytes / 1024).toFixed(2)} KiB`;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const maxAssetKb =
    args.maxAssetKb ??
    (process.env.BUNDLE_MAX_ASSET_KB
      ? parseNumber(process.env.BUNDLE_MAX_ASSET_KB, 'BUNDLE_MAX_ASSET_KB')
      : DEFAULT_MAX_ASSET_KB);
  const maxTotalKb =
    args.maxTotalKb ??
    (process.env.BUNDLE_MAX_TOTAL_KB
      ? parseNumber(process.env.BUNDLE_MAX_TOTAL_KB, 'BUNDLE_MAX_TOTAL_KB')
      : DEFAULT_MAX_TOTAL_KB);
  const maxJsAssetKb =
    args.maxJsAssetKb ??
    (process.env.BUNDLE_MAX_JS_ASSET_KB
      ? parseNumber(process.env.BUNDLE_MAX_JS_ASSET_KB, 'BUNDLE_MAX_JS_ASSET_KB')
      : DEFAULT_MAX_JS_ASSET_KB);
  const maxTotalJsKb =
    args.maxTotalJsKb ??
    (process.env.BUNDLE_MAX_TOTAL_JS_KB
      ? parseNumber(process.env.BUNDLE_MAX_TOTAL_JS_KB, 'BUNDLE_MAX_TOTAL_JS_KB')
      : DEFAULT_MAX_TOTAL_JS_KB);
  const maxAppJsKb =
    args.maxAppJsKb ??
    (process.env.BUNDLE_MAX_APP_JS_KB
      ? parseNumber(process.env.BUNDLE_MAX_APP_JS_KB, 'BUNDLE_MAX_APP_JS_KB')
      : DEFAULT_MAX_APP_JS_KB);
  const maxAppJsGzipKb =
    args.maxAppJsGzipKb ??
    (process.env.BUNDLE_MAX_APP_JS_GZIP_KB
      ? parseNumber(process.env.BUNDLE_MAX_APP_JS_GZIP_KB, 'BUNDLE_MAX_APP_JS_GZIP_KB')
      : DEFAULT_MAX_APP_JS_GZIP_KB);

  let files: string[] = [];

  try {
    files = await walkFiles(DIST_DIR);
  } catch {
    console.error('No dist directory found. Run "bun run build" first.');
    process.exit(1);
  }

  const relevantFiles = files.filter((filePath) => !filePath.endsWith('.map')).sort((a, b) => a.localeCompare(b));

  if (relevantFiles.length === 0) {
    console.error('No build files found in dist. Run "bun run build" first.');
    process.exit(1);
  }

  const report: BundleItem[] = await Promise.all(
    relevantFiles.map(async (filePath) => {
      const content = await fs.readFile(filePath);

      return {
        file: path.relative(process.cwd(), filePath),
        rawBytes: content.byteLength,
        gzipBytes: gzipSync(content).byteLength,
      };
    })
  );

  report.sort((a, b) => b.rawBytes - a.rawBytes);

  const totalRawBytes = report.reduce((sum, item) => sum + item.rawBytes, 0);
  const hd = report.filter((item) => /assets\/(hd\/|planets\/portrait-hd-)/.test(item.file));
  const hdBytes = hd.reduce((sum, item) => sum + item.rawBytes, 0);
  console.log('Optional HD art', formatKb(hdBytes), hd.length, 'textures');
  const travel = report.filter((item) =>
    /assets\/(?:(regions|flight|materials)\/|surfaces\/gear\.webp|voice\/trail|shipyard\/(hangar-)?oriole|planets\/passage-oriole)/.test(
      item.file
    )
  );
  const frontier = report.filter((item) => /assets\/voice\/far[A-Z]\w+\.mp3$/.test(item.file));
  const frontierBytes = frontier.reduce((n, item) => n + item.rawBytes, 0);
  const replies = report.filter((item) => /assets\/voice\/reply\d+\.mp3$/.test(item.file));
  const replyBytes = replies.reduce((n, item) => n + item.rawBytes, 0);
  const landscape = report.filter((item) => item.file.includes('assets/landscape/'));
  const landscapeBytes = landscape.reduce((sum, item) => sum + item.rawBytes, 0);
  console.log('On-demand environment audio', formatKb(landscapeBytes), landscape.length, 'clips');
  const wildlife = report.filter((item) => item.file.includes('assets/wildlife/'));
  const wildlifeBytes = wildlife.reduce((n, item) => n + item.rawBytes, 0);
  const travelBytes = travel.reduce((n, item) => n + item.rawBytes, 0);
  const totalGzipBytes = report.reduce((sum, item) => sum + item.gzipBytes, 0);
  const jsReport = report.filter((item) => item.file.endsWith('.js'));
  const totalJsRawBytes = jsReport.reduce((sum, item) => sum + item.rawBytes, 0);
  const appJsReport = jsReport.filter((item) => !/\/phaser-[^/]+\.js$/.test(item.file));
  const totalAppJsRawBytes = appJsReport.reduce((sum, item) => sum + item.rawBytes, 0);
  const appGzipBytes = appJsReport.reduce((sum, item) => sum + item.gzipBytes, 0);
  const brotli = await Promise.all(
    appJsReport.map(
      async ({ file }) =>
        brotliCompressSync(await fs.readFile(file), { params: { [constants.BROTLI_PARAM_QUALITY]: 6 } }).byteLength
    )
  );
  console.log('Application JavaScript, estimated Brotli q6:', formatKb(brotli.reduce((a, b) => a + b, 0)));
  const surface = appJsReport.filter((item) => /\/Surface(?:Scene)?-[^/]+\.js$/.test(item.file));
  const wonders = appJsReport.filter((item) => item.file.includes('/Wonder-'));
  const wonderRaw = wonders.reduce((size, item) => size + item.rawBytes, 0);
  const wonderGzip = wonders.reduce((size, item) => size + item.gzipBytes, 0);
  for (const item of wonders)
    console.log(`Living wonder: ${item.file} ${formatKb(item.rawBytes)} raw / ${formatKb(item.gzipBytes)} gzip`);
  const film = surface.filter((item) => item.file.includes('/Surface-atlasFilm-'));
  const landing = surface.filter((item) => !film.includes(item));
  const filmRaw = film.reduce((size, item) => size + item.rawBytes, 0);
  const filmGzip = film.reduce((size, item) => size + item.gzipBytes, 0);
  const surfaceRaw = landing.reduce((size, item) => size + item.rawBytes, 0);
  const surfaceGzip = landing.reduce((size, item) => size + item.gzipBytes, 0);
  const chunk = (name: string) => {
    const items = appJsReport.filter((item) => item.file.includes(`/${name}-`));
    return {
      raw: items.reduce((size, item) => size + item.rawBytes, 0),
      gzip: items.reduce((size, item) => size + item.gzipBytes, 0),
    };
  };
  const stage = chunk('Film');
  const spectacle = chunk('Spectacle');
  const coreRaw = totalAppJsRawBytes - surfaceRaw - filmRaw - stage.raw - spectacle.raw - wonderRaw;
  const coreGzip = appGzipBytes - surfaceGzip - filmGzip - stage.gzip - spectacle.gzip - wonderGzip;
  console.log(
    `Optional 3D films: ${formatKb(stage.raw)} raw / ${formatKb(stage.gzip)} gzip (limit ${STAGE_RAW_KB} / ${STAGE_GZIP_KB} KiB)`
  );
  console.log(
    `Set pieces: ${formatKb(spectacle.raw)} raw / ${formatKb(spectacle.gzip)} gzip (limit ${SPECTACLE_RAW_KB} / ${SPECTACLE_GZIP_KB} KiB)`
  );
  console.log(`Optional film entry: ${formatKb(filmRaw)} raw / ${formatKb(filmGzip)} gzip`);
  const remaining = maxAppJsKb * 1024 - coreRaw;
  const remainingGzip = maxAppJsGzipKb * 1024 - coreGzip;
  const largestJs = jsReport[0];

  console.log(`Bundle report (${report.length} files in dist)`);
  console.log(`Total: ${formatKb(totalRawBytes)} raw / ${formatKb(totalGzipBytes)} gzip`);
  console.log(`Optional replies: ${formatKb(replyBytes)} across ${replies.length} voices`);
  console.log(`Optional wildlife: ${formatKb(wildlifeBytes)} across ${wildlife.length} sheets`);
  console.log(`JavaScript total: ${formatKb(totalJsRawBytes)} raw`);
  console.log(
    `Application JavaScript: ${formatKb(totalAppJsRawBytes)} raw / ${formatKb(appGzipBytes)} gzip (Phaser excluded)`
  );
  console.log(
    `Optional surface JS: ${formatKb(surfaceRaw)} raw / ${formatKb(surfaceGzip)} gzip (limit ${SURFACE_RAW_KB} / ${SURFACE_GZIP_KB} KiB)`
  );
  console.log(
    `Core JS budget: ${formatKb(Math.abs(remaining))} raw ${remaining < 0 ? 'over limit' : 'remaining'}, ` +
      `${formatKb(Math.abs(remainingGzip))} gzip ${remainingGzip < 0 ? 'over limit' : 'remaining'}`
  );

  for (const item of report.slice(0, 8)) {
    console.log(`- ${item.file}: ${formatKb(item.rawBytes)} raw / ${formatKb(item.gzipBytes)} gzip`);
  }

  if (!args.check) {
    return;
  }

  const violations: string[] = [];
  if (wildlifeBytes > WILDLIFE_KB * 1024 || wildlife.some((item) => item.rawBytes > 70 * 1024))
    violations.push('Wildlife sheets exceed their download budget');
  if (replyBytes > REPLIES_KB * 1024 || replies.some((item) => item.rawBytes > 48 * 1024))
    violations.push('Surface replies exceed the voice budget');
  if (frontierBytes > FRONTIER_KB * 1024 || frontier.some((item) => item.rawBytes > 48 * 1024))
    violations.push('Frontier dialogue exceeds the voice budget');
  console.log('Frontier dialogue', formatKb(frontierBytes), frontier.length, 'voices');
  if (landscapeBytes > LANDSCAPE_KB * 1024 || landscape.some((item) => item.rawBytes > 80 * 1024))
    violations.push('Landscape audio exceeds its download budget');
  if (
    totalRawBytes - hdBytes - travelBytes - landscapeBytes - wildlifeBytes - replyBytes - frontierBytes >
    BASE_KB * 1024
  )
    violations.push('Base game exceeds its distribution limit');
  if (travelBytes > TRAVEL_KB * 1024) violations.push('Travel assets exceed their download budget');
  if (hdBytes > HD_KB * 1024) violations.push('HD assets exceed their download budget');
  const sizes = new Map(hd.map(({ file, rawBytes }) => [path.relative('dist/assets', file), rawBytes]));
  const destinations = surfaces.map(({ event, vehicle }, i) => {
    const level = i + 1;
    const files = [0, 1, 2].map((region) => `hd/${level}-${region}`);
    files.push(`planets/portrait-hd-${level}`, `hd/terrain/${event}`);
    if (vehicle !== 'Skimming')
      files.push(`hd/terrain/${event}-normal`, `hd/ground/${event}`, `hd/ground/${event}-normal`);
    if (event === 'shoal') files.push('hd/grotto');
    const bytes = files.reduce((sum, name) => {
      const size = sizes.get(name + '.webp');
      if (!size) violations.push('Missing HD asset: ' + name);
      return sum + (size ?? 0);
    }, 0);
    if (bytes > 4 * 1024 * 1024) violations.push(`World ${level} exceeds 4 MiB destination-specific HD art`);
    return bytes;
  });
  console.log('Largest HD destination, excluding shared vehicle sheets:', formatKb(Math.max(...destinations)));
  for (const item of travel) if (item.rawBytes > 300 * 1024) violations.push(item.file + ' exceeds 300 KiB');
  for (const item of hd) if (item.rawBytes > 1536 * 1024) violations.push(item.file + ' exceeds 1.5 MiB');
  for (const item of appJsReport) {
    const source = await fs.readFile(path.resolve(item.file), 'utf8');
    const marker = '__SPACE_EXPLORER_BROWSER_HARNESS__';
    for (const name of [marker, 'spectraSurface', 'spectraFlight'])
      if (source.includes(name)) violations.push(`Development-only code ${name} found in ${item.file}`);
  }
  const largest = report[0];

  if ((largest?.rawBytes ?? 0) > maxAssetKb * 1024) {
    violations.push(
      `Largest asset ${largest.file} is ${formatKb(largest.rawBytes)} (max ${maxAssetKb.toFixed(2)} KiB)`
    );
  }

  if (totalRawBytes > maxTotalKb * 1024) {
    violations.push(`Total dist size is ${formatKb(totalRawBytes)} (max ${maxTotalKb.toFixed(2)} KiB)`);
  }

  if ((largestJs?.rawBytes ?? 0) > maxJsAssetKb * 1024) {
    violations.push(
      `Largest JS asset ${largestJs.file} is ${formatKb(largestJs.rawBytes)} (max ${maxJsAssetKb.toFixed(2)} KiB)`
    );
  }

  if (totalJsRawBytes > maxTotalJsKb * 1024) {
    violations.push(`Total JS size is ${formatKb(totalJsRawBytes)} (max ${maxTotalJsKb.toFixed(2)} KiB)`);
  }

  if (!landing.some((item) => item.file.includes('/Surface-expedition-')) || !film.length)
    violations.push('Missing production surface bundles');
  if (filmRaw > FILM_RAW_KB * 1024 || filmGzip > FILM_GZIP_KB * 1024)
    violations.push('Optional Atlas film code exceeds its lazy JS budget');
  if (surfaceRaw > SURFACE_RAW_KB * 1024 || surfaceGzip > SURFACE_GZIP_KB * 1024)
    violations.push('Surface scene exceeds its lazy JS budget');
  if (!wonders.length) violations.push('Missing the living wonders');
  for (const item of wonders)
    if (item.rawBytes > WONDER_RAW_KB * 1024 || item.gzipBytes > WONDER_GZIP_KB * 1024)
      violations.push(item.file + ' exceeds the budget of one living wonder');
  if (!stage.raw || !spectacle.raw) violations.push('Missing production film or set piece bundle');
  if (stage.raw > STAGE_RAW_KB * 1024 || stage.gzip > STAGE_GZIP_KB * 1024)
    violations.push('3D film code exceeds its lazy JS budget');
  if (spectacle.raw > SPECTACLE_RAW_KB * 1024 || spectacle.gzip > SPECTACLE_GZIP_KB * 1024)
    violations.push('Set piece code exceeds its JS budget');
  if (coreRaw > maxAppJsKb * 1024) {
    violations.push(`Core JS size is ${formatKb(coreRaw)} (max ${maxAppJsKb.toFixed(2)} KiB)`);
  }

  if (coreGzip > maxAppJsGzipKb * 1024) {
    violations.push(`Core JS gzip size is ${formatKb(coreGzip)} (max ${maxAppJsGzipKb.toFixed(2)} KiB)`);
  }

  if (violations.length === 0) {
    console.log(
      `CHECK PASSED (largest <= ${maxAssetKb.toFixed(2)} KiB, total <= ${maxTotalKb.toFixed(2)} KiB, largest JS <= ${maxJsAssetKb.toFixed(2)} KiB, total JS <= ${maxTotalJsKb.toFixed(2)} KiB, core JS <= ${maxAppJsKb.toFixed(2)} KiB raw / ${maxAppJsGzipKb.toFixed(2)} KiB gzip)`
    );
    return;
  }

  console.error('CHECK FAILED');

  for (const violation of violations) {
    console.error(`- ${violation}`);
  }

  process.exit(1);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
