import { chromium } from '@playwright/test';
import { createServer } from 'vite';

/**
 * Can a pilot spot it? Draws one instant twice, with and without the targets, and
 * compares every hull, shot, pickup and rock with the scenery directly around it.
 *
 *   bun scripts/visual/legibility.ts --level 3 --at 20,33.6,62 [--size 1280x720] [--out DIR] [--root DIR]
 */
const option = (name: string, fallback: string) => {
  const at = process.argv.indexOf('--' + name);
  return at < 0 ? fallback : process.argv[at + 1];
};
const level = option('level', '3');
const times = option('at', '20,40,60').split(',').map(Number);
const [width, height] = option('size', '1280x720').split('x').map(Number);
const out = option('out', '');
const root = option('root', process.cwd());

/**
 * The light ratio survives grayscale. Colour distance is OKLab, where 0.1 is plainly visible.
 * A strong colour difference may stand in for some of the light, never for all of it.
 */
const floor: Record<string, number> = { hostile: 3, shot: 3, pickup: 3, player: 3, rock: 1.6 };
const legible = (kind: string, light: number, colour: number) =>
  light >= floor[kind] || (light >= floor[kind] * 0.65 && colour >= 0.25);

const server = await createServer({
  root,
  configFile: root + '/vite.config.ts',
  server: { host: '127.0.0.1', port: 0, watch: null, hmr: false },
  logLevel: 'error',
});
await server.listen();
const browser = await chromium.launch({ args: ['--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'] });

async function sample(at: number) {
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: width < 900 });
  await page.addInitScript(() => localStorage.setItem('space-explorer.homecoming.v1', 'true'));
  await page.goto(`${server.resolvedUrls!.local[0]}?browserHarness=1&seed=18&spectra&startLevel=${level}`);
  await page.waitForFunction(
    () => window.__SPACE_EXPLORER_BROWSER_HARNESS__?.snapshot().levelProgress != null,
    undefined,
    { timeout: 60000 }
  );
  await page.evaluate((t) => window.spectraFlight!(t), at);
  const canvas = page.locator('canvas').first();
  await page.addStyleTag({ content: 'body > *:not(:has(canvas)):not(canvas) { visibility: hidden !important }' });
  const targets = await page.evaluate(() => window.spectraTargets!(true));
  const shown = await canvas.screenshot({ path: out ? `${out}/legible-${level}-${at}.png` : undefined });
  await page.evaluate(() => window.spectraTargets!(false));
  const bare = await canvas.screenshot();
  const result = await page.evaluate(measure, {
    targets,
    shown: shown.toString('base64'),
    bare: bare.toString('base64'),
  });
  await page.close();
  return result.map((entry) => ({ at, ...entry }));
}

interface Input {
  targets: { kind: string; name: string; x: number; y: number; w: number; h: number }[];
  shown: string;
  bare: string;
}

// Runs in the page.
async function measure({ targets, shown, bare }: Input) {
  const decode = async (png: string) => {
    const image = new Image();
    image.src = 'data:image/png;base64,' + png;
    await image.decode();
    const canvas = new OffscreenCanvas(image.width, image.height);
    const context = canvas.getContext('2d')!;
    context.drawImage(image, 0, 0);
    return context.getImageData(0, 0, image.width, image.height);
  };
  const [front, back] = await Promise.all([decode(shown), decode(bare)]);
  const linear = (v: number) => (v > 10.3 ? ((v / 255 + 0.055) / 1.055) ** 2.4 : v / 3294.6);
  const read = (data: Uint8ClampedArray, i: number) => {
    const r = linear(data[i]),
      g = linear(data[i + 1]),
      b = linear(data[i + 2]);
    const l = Math.cbrt(0.4122 * r + 0.5363 * g + 0.0815 * b),
      m = Math.cbrt(0.2119 * r + 0.6807 * g + 0.1074 * b),
      s = Math.cbrt(0.0883 * r + 0.2817 * g + 0.63 * b);
    return [
      0.2126 * r + 0.7152 * g + 0.0722 * b,
      0.2105 * l + 0.7936 * m - 0.0041 * s,
      1.978 * l - 2.4286 * m + 0.4506 * s,
      0.0259 * l + 0.7828 * m - 0.8087 * s,
    ];
  };
  const at = (sorted: number[], p: number) => sorted[Math.floor((sorted.length - 1) * p)];
  return targets.flatMap(({ kind, name, ...box }) => {
    if (box.x < 0 || box.y < 0 || box.x + box.w > 1 || box.y + box.h > 1) return [];
    const x = box.x * front.width,
      y = box.y * front.height,
      w = box.w * front.width,
      h = box.h * front.height;
    const inside: number[][] = [],
      around: number[][] = [];
    const pad = 10;
    for (let v = Math.max(0, y - pad) | 0; v < Math.min(front.height, y + h + pad); v++)
      for (let u = Math.max(0, x - pad) | 0; u < Math.min(front.width, x + w + pad); u++) {
        const i = (v * front.width + u) * 4;
        const change = Math.max(...[0, 1, 2].map((c) => Math.abs(front.data[i + c] - back.data[i + c])));
        if (change > 14) inside.push(read(front.data, i));
        else around.push(read(back.data, i));
      }
    // Nothing drawn, or a second target covers it.
    if (inside.length < 12 || around.length < 12) return [];
    const mean = [0, 1, 2, 3].map((c) => around.reduce((sum, p) => sum + p[c], 0) / around.length);
    const ratio = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    const light = inside.map((p) => p[0]).sort((a, b) => a - b);
    const colour = inside.map((p) => Math.hypot(p[1] - mean[1], p[2] - mean[2], p[3] - mean[3])).sort((a, b) => a - b);
    return [
      {
        kind,
        name,
        x: Math.round(x + w / 2),
        y: Math.round(y + h / 2),
        light: Math.max(ratio(at(light, 0.85), mean[0]), ratio(at(light, 0.15), mean[0])),
        colour: at(colour, 0.85),
      },
    ];
  });
}

const rows = (await Promise.all(times.map(sample))).flat();
await browser.close();
await server.close();
let weak = 0;
for (const kind of Object.keys(floor)) {
  const group = rows.filter((row) => row.kind === kind);
  if (!group.length) continue;
  const low = group.filter((row) => !legible(kind, row.light, row.colour));
  weak += low.length;
  const middle = (key: 'light' | 'colour') => group.map((row) => row[key]).sort((a, b) => a - b)[group.length >> 1];
  console.log(
    `${kind}: ${group.length} seen, median ${middle('light').toFixed(1)}:1, colour ${middle('colour').toFixed(2)}, weak ${low.length}`
  );
  for (const row of low.sort((a, b) => a.light - b.light).slice(0, 8))
    console.log(
      `  ${row.name} at ${row.at}s (${row.x}, ${row.y}) ${row.light.toFixed(1)}:1, colour ${row.colour.toFixed(2)}`
    );
}
process.exitCode = weak ? 1 : 0;
