import { VERGE_FRAME, VERGE_KINDS, VERGES } from '../../src/shipyard/verge';
import { GATE_FRAME, GATE_MODELS, PART_FRAME } from '../../src/shipyard/gates';
import { CRAWLER_FRAME } from '../../src/shipyard/crawlers';
import { sprites } from '../../src/config/fleet/sprites';
/// <reference types="bun" />
import { paintGear } from './gear';
import { gearFrames } from '../../src/config/undercarriage';
import { mkdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, type Page } from '@playwright/test';
import { getShipHull, SHIP_HULL_IDS } from '../../src/config/shipHulls';
import {
  isAlternateHull,
  madeBy,
  MAKES,
  SPRITE_DENSITY,
  type ShipyardSpriteSpec,
} from '../../src/config/shipyardSprites';

/**
 * Shipyard: renders the code-built 3D models in headless Chromium into albedo + normal sprite
 * sheets, then encodes WebP for the game. three.js stays a build-time devDependency.
 *
 *   bun run art:shipyard                 render every SHIPYARD_SPRITES sheet
 *   bun run art:shipyard --only a,b      render only the named sheet files
 *   bun run art:shipyard --passage      render rear views, rays, docking ring and flight deck
 *   bun run art:shipyard --profiles     render side views for surface flight
 *   bun run art:shipyard --hangar       render one high-resolution level pose per playable hull
 *   bun run art:shipyard --probe         render the normal-convention probe and record sample pixels
 *
 * Combat runs also write `_preview.png` (or `_preview-<files>.png` with --only): the rendered albedo
 * frames at 2× on a dark backdrop.
 */

const SHIPYARD_SPRITES = sprites.flatMap((spec) => (spec.makes ? MAKES.map((make) => madeBy(spec, make)) : [spec]));
/** Scenery, rocks and small parts, where the exact slope of a plate never shows. Their surface maps are lossy. */
const SOFT_SURFACES = new Set([
  'asteroid',
  'orbital',
  'frontier',
  'transit',
  'command',
  'fittings',
  'refits',
  'mechanisms',
]);
const SOURCE_DIRECTORY = 'assets/source/shipyard';
const PUBLIC_DIRECTORY = 'public/assets/shipyard';
export const PROBE_SPEC: ShipyardSpriteSpec = {
  key: 'probe',
  file: 'probe',
  width: 36,
  height: 36,
  frames: 1,
  pose: 'bank',
  maxBankDeg: 0,
};

async function bundleRenderPage(): Promise<string> {
  const build = await Bun.build({
    entrypoints: [join(import.meta.dir, 'renderPage.ts')],
    target: 'browser',
    format: 'esm',
    minify: true,
  });
  if (!build.success) throw new Error(build.logs.map(String).join('\n'));
  return build.outputs[0]!.text();
}

async function openShipyard(page: Page): Promise<void> {
  const failures: string[] = [];
  page.on('pageerror', (error) => failures.push(error.message));
  await page.setContent('<!doctype html><html><body style="margin:0"></body></html>');
  await page.addScriptTag({ type: 'module', content: await bundleRenderPage() });
  await page
    .waitForFunction(() => window.shipyardReady === true, undefined, { timeout: 30_000 })
    .catch(() => {
      throw new Error(`Shipyard page failed to start:\n${failures.join('\n')}`);
    });
}

function decodeDataUrl(dataUrl: string): Buffer {
  return Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64');
}

function encodeWebp(input: string, output: string, lossless: boolean, quality = '90', crop?: number, width = 0): void {
  const args = lossless
    ? ['cwebp', '-quiet', '-lossless', '-m', '6', '-q', '100', '-exact', input, '-o', output]
    : ['cwebp', '-quiet', '-m', '6', '-q', quality, '-alpha_q', '100', input, '-o', output];
  if (width) args.splice(2, 0, '-resize', String(width), '0');
  if (crop !== undefined) args.splice(2, 0, '-crop', String(1536 * crop), '0', '1536', '960');
  const result = Bun.spawnSync(args);
  if (result.exitCode !== 0) throw new Error(result.stderr.toString() || `cwebp failed for ${input}`);
}

async function writePreview(page: Page, albedos: string[], name: string): Promise<void> {
  const dataUrl = await page.evaluate(async (urls) => {
    const images = await Promise.all(
      urls.map(async (url) => {
        const image = new Image();
        image.src = url;
        await image.decode();
        return image;
      })
    );
    const gap = 16;
    const width = Math.max(...images.map((image) => image.width * 2)) + gap * 2;
    const height = images.reduce((sum, image) => sum + image.height * 2 + gap, gap);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#0a0f18';
    context.fillRect(0, 0, width, height);
    let y = gap;
    for (const image of images) {
      context.drawImage(image, gap, y, image.width * 2, image.height * 2);
      y += image.height * 2 + gap;
    }
    return canvas.toDataURL('image/png');
  }, albedos);
  writeFileSync(join(SOURCE_DIRECTORY, name), decodeDataUrl(dataUrl));
}

/** Buried frames lose their edges to the soil, so the bank seems to hold them. */
async function wearIn(url: string) {
  const image = new Image();
  image.src = url;
  await image.decode();
  const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height });
  const context = canvas.getContext('2d')!;
  context.drawImage(image, 0, 0);
  const side = image.height;
  const pixels = context.getImageData(0, 0, image.width, side);
  for (let y = 0; y < side; y++)
    for (let x = 0; x < image.width; x++) {
      if (Math.floor(x / side) % 5 < 3) continue;
      const u = (x % side) / side - 0.5,
        v = y / side - 0.5;
      const soil =
        Math.sin(u * 19 + 2 * Math.sin(v * 13)) * 0.5 +
        Math.sin(v * 31 + 2 * Math.sin(u * 23)) * 0.3 +
        Math.sin((u + v) * 71 + Math.sin(v * 57)) * 0.2;
      const kept = 0.36 + 0.1 * soil - Math.hypot(u, v * 1.1) - Math.max(0, v) * 0.25;
      pixels.data[(y * image.width + x) * 4 + 3]! *= Math.min(1, Math.max(0, kept * 14));
    }
  context.putImageData(pixels, 0, 0);
  return canvas.toDataURL('image/png');
}

async function renderShips(page: Page, only: Set<string> | null): Promise<void> {
  mkdirSync(PUBLIC_DIRECTORY, { recursive: true });
  const albedos: string[] = [];
  for (const spec of SHIPYARD_SPRITES) {
    if (only && !only.has(spec.file)) continue;
    const result = await page.evaluate((request) => window.renderShipSheet(request), {
      spec,
      density: SPRITE_DENSITY,
    });
    if (!result.borderClear) throw new Error(`${spec.file}: a frame touches its 2px transparent margin`);
    albedos.push(result.albedo);
    for (const [suffix, dataUrl, lossless] of [
      ['', result.albedo, false],
      ['_n', result.normal, true],
    ] as const) {
      const png = join(SOURCE_DIRECTORY, `${spec.file}${suffix}.png`);
      const webp = join(PUBLIC_DIRECTORY, `${spec.file}${suffix}.webp`);
      writeFileSync(png, decodeDataUrl(dataUrl));
      // Spend the alternate hulls' download budget on lossless normal maps.
      const alternate = isAlternateHull(spec);
      const exact = lossless && !spec.density && !SOFT_SURFACES.has(spec.file.split('-')[0]!);
      encodeWebp(png, webp, exact, alternate ? '80' : '90');
      const bytes = statSync(webp).size;
      process.stdout.write(`${webp}\t${bytes} bytes\n`);
    }
  }
  await writePreview(page, albedos, only ? `_preview-${[...only].join('-')}.png` : '_preview.png');
}

async function renderHangar(page: Page, only: Set<string> | null) {
  mkdirSync(PUBLIC_DIRECTORY, { recursive: true });
  for (const id of SHIP_HULL_IDS) {
    const file = 'hangar-' + id;
    if (only && !only.has(file)) continue;
    const hull = getShipHull(id);
    const sprite = SHIPYARD_SPRITES.find((spec) => spec.key === hull.textureKey);
    if (!sprite) throw new Error('Missing shipyard model for ' + id);
    // Keep the 36:44 framing and supply 648 × 792 pixels for the hangar close-up.
    const result = await page.evaluate((request) => window.renderShipSheet(request), {
      spec: { ...sprite, frames: 1 },
      density: 18,
    });
    if (!result.borderClear) throw new Error(file + ' touches the frame border');
    const png = join(SOURCE_DIRECTORY, file + '.png');
    writeFileSync(png, decodeDataUrl(result.albedo));
    encodeWebp(png, join(PUBLIC_DIRECTORY, file + '.webp'), false);
    // The Command Deck lights the same portrait. Half its size is plenty for a slope.
    const slopes = join(SOURCE_DIRECTORY, file + '_n.png');
    writeFileSync(slopes, decodeDataUrl(result.normal));
    encodeWebp(slopes, join(PUBLIC_DIRECTORY, file + '_n.webp'), false, '86', undefined, 432);
  }
}

/** Samples the hemisphere probe so tests can pin the normal-map convention Phaser expects. */
async function renderProbe(page: Page): Promise<void> {
  const result = await page.evaluate((request) => window.renderShipSheet(request), {
    spec: PROBE_SPEC,
    density: SPRITE_DENSITY,
  });
  writeFileSync(join(SOURCE_DIRECTORY, '_probe_n.png'), decodeDataUrl(result.normal));
  const samples = await page.evaluate(async (dataUrl) => {
    const image = new Image();
    image.src = dataUrl;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext('2d')!;
    context.drawImage(image, 0, 0);
    const read = (x: number, y: number) => Array.from(context.getImageData(x, y, 1, 1).data.slice(0, 3));
    const c = image.width / 2;
    // Dome radius is 14 logical px at 4× density; sample just inside its rim.
    const rim = 14 * 4 * 0.9;
    return { centre: read(c, c), right: read(c + rim, c), top: read(c, c - rim), left: read(c - rim, c) };
  }, result.normal);
  writeFileSync(join(SOURCE_DIRECTORY, '_probe_normals.json'), `${JSON.stringify(samples, null, 2)}\n`);
  process.stdout.write(`Probe samples: ${JSON.stringify(samples)}\n`);
}

if (import.meta.main) {
  mkdirSync(SOURCE_DIRECTORY, { recursive: true });
  const browser = await chromium.launch({
    headless: true,
    ...(process.env.SHIPYARD_CHANNEL === 'chrome' && process.platform === 'darwin'
      ? { args: ['--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'] }
      : {}),
    ...(process.env.SHIPYARD_CHANNEL ? { channel: process.env.SHIPYARD_CHANNEL } : {}),
  });
  try {
    const page = await browser.newPage();
    await openShipyard(page);
    const onlyIndex = process.argv.indexOf('--only');
    const only = onlyIndex >= 0 ? new Set((process.argv[onlyIndex + 1] ?? '').split(',').filter(Boolean)) : null;
    if (process.argv.includes('--profiles')) {
      const parts = join(SOURCE_DIRECTORY, '_preview-gear.png');
      writeFileSync(parts, decodeDataUrl(await page.evaluate(paintGear, gearFrames)));
      encodeWebp(parts, 'public/assets/hd/gear.webp', false, '94');
      const result = await page.evaluate((request) => window.renderShipSheet(request), {
        spec: {
          key: 'profiles',
          file: 'profiles',
          width: 40,
          height: 25,
          frames: SHIP_HULL_IDS.length,
          pose: 'variant' as const,
          maxBankDeg: 0,
        },
        density: 38.4,
      });
      if (!result.borderClear) throw new Error('Surface flight art touches frame border');
      const png = join(SOURCE_DIRECTORY, '_preview-profiles.png');
      writeFileSync(png, decodeDataUrl(result.albedo));
      // A landing only needs the selected hull, even on a nine-ship save.
      SHIP_HULL_IDS.forEach((hull, i) => encodeWebp(png, 'public/assets/hd/profile-' + hull + '.webp', false, '91', i));
    } else if (process.argv.includes('--crawlers')) {
      for (const [file, frames, size, width] of [
        ['rovers', 2, CRAWLER_FRAME, 1600],
        ['wheel', 1, 40, 160],
      ] as const) {
        const result = await page.evaluate((request) => window.renderShipSheet(request), {
          spec: {
            key: file,
            file,
            width: size,
            height: size,
            frames,
            pose: 'variant' as const,
            maxBankDeg: 0,
            // The body has to stand out from basalt at night. The wheel spins, so its light cannot be baked.
            edge: frames > 1 ? 0.75 : undefined,
          },
          density: width / frames / size,
          precise: true,
        });
        if (!result.borderClear) throw new Error(file + ' touches the frame border');
        const png = join(SOURCE_DIRECTORY, file + '.png');
        writeFileSync(png, decodeDataUrl(result.albedo));
        if (frames > 1) encodeWebp(png, 'public/assets/hd/' + file + '.webp', false, '92');
        encodeWebp(png, 'public/assets/surfaces/' + file + '.webp', false, '90', undefined, frames > 1 ? 800 : 0);
      }
    } else if (process.argv.includes('--gates')) {
      mkdirSync('public/assets/gates', { recursive: true });
      for (const event of Object.keys(GATE_MODELS)) {
        if (only && !only.has(event)) continue;
        const { width, height } = GATE_FRAME;
        const file = 'gate-' + event;
        // Behind the road, in front of it, then the lamps of each. Phones stop at 4096 pixels.
        const result = await page.evaluate((request) => window.renderShipSheet(request), {
          spec: { key: file, file, width, height, frames: 4, pose: 'variant' as const, maxBankDeg: 0 },
          density: 32 / 3,
          precise: true,
        });
        const png = join(SOURCE_DIRECTORY, file + '.png');
        writeFileSync(png, decodeDataUrl(result.albedo));
        encodeWebp(png, `public/assets/gates/${event}.webp`, false, '86');
        const count = GATE_MODELS[event as keyof typeof GATE_MODELS]?.parts?.length;
        if (!count) continue;
        const moving = 'parts-' + event;
        const parts = await page.evaluate((request) => window.renderShipSheet(request), {
          spec: {
            key: moving,
            file: moving,
            width: PART_FRAME,
            height: PART_FRAME,
            frames: count,
            pose: 'variant' as const,
            maxBankDeg: 0,
          },
          density: 10,
          precise: true,
        });
        if (!parts.borderClear) throw new Error(moving + ' touches the frame border');
        const sheet = join(SOURCE_DIRECTORY, moving + '.png');
        writeFileSync(sheet, decodeDataUrl(parts.albedo));
        encodeWebp(sheet, `public/assets/gates/${event}-parts.webp`, false, '86');
      }
    } else if (process.argv.includes('--verge')) {
      mkdirSync('public/assets/verge', { recursive: true });
      for (const event of VERGES) {
        if (only && !only.has(event)) continue;
        const file = 'verge-' + event;
        const result = await page.evaluate((request) => window.renderShipSheet(request), {
          spec: {
            key: file,
            file,
            width: VERGE_FRAME,
            height: VERGE_FRAME,
            frames: VERGE_KINDS * 2,
            pose: 'variant' as const,
            maxBankDeg: 0,
          },
          density: 8,
          precise: true,
        });
        const png = join(SOURCE_DIRECTORY, file + '.png');
        writeFileSync(png, decodeDataUrl(await page.evaluate(wearIn, result.albedo)));
        encodeWebp(png, `public/assets/verge/${event}.webp`, false, '86');
      }
    } else if (process.argv.includes('--passage')) {
      for (const [file, size, frames] of [
        ['passage', 40, 4],
        ['passage-falcon', 40, 3],
        ['passage-spectre', 40, 3],
        ['passage-tempest', 40, 3],
        ['passage-leviathan', 40, 3],
        ['passage-eclipse', 40, 3],
        ['passage-oriole', 40, 3],

        ['passage-kestrel', 40, 3],
        ['passage-bastion', 40, 3],
        ['harbour', 32, 1],
        ['deck', 64, 1],
      ] as const) {
        if (only && !only.has(file)) continue;
        const result = await page.evaluate((request) => window.renderShipSheet(request), {
          spec: {
            key: file,
            file,
            width: size,
            height: size,
            frames,
            pose: 'variant' as const,
            maxBankDeg: 0,
          },
          density: (frames > 1 ? 512 : 1024) / size,
        });
        if (!result.borderClear) throw new Error('Passage art touches frame border');
        const png = join(SOURCE_DIRECTORY, file + '.png');
        writeFileSync(png, decodeDataUrl(result.albedo));
        encodeWebp(png, 'public/assets/planets/' + file + '.webp', false, file.startsWith('passage') ? '87' : '90');
      }
    } else if (process.argv.includes('--hangar')) await renderHangar(page, only);
    else if (process.argv.includes('--probe')) await renderProbe(page);
    else await renderShips(page, only);
  } finally {
    await browser.close();
  }
}
