/// <reference types="bun" />

/**
 * bun scripts/perf/benchmark.ts --scope combat,exploration,mobile,memory --metal --out output/perf42/after
 * bun scripts/perf/report.ts output/perf42/before/report.json output/perf42/after/report.json
 * A fresh Playwright context per route. Mobile emulates a phone viewport and touch, not phone silicon.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';
import { getTotalLevels } from '../../src/config/LevelsConfig';
import { QUALITY_TIERS, VISUAL_QUALITY_STORAGE_KEY } from '../../src/config/visualQuality';
import { memory, play, resident } from './routes';
import { printReport, type Report } from './report';

export function plan(args: string[]) {
  const { values: v } = parseArgs({
    args,
    options: {
      scope: { type: 'string' },
      level: { type: 'string' },
      world: { type: 'string' },
      seed: { type: 'string' },
      frames: { type: 'string' },
      cycles: { type: 'string' },
      hz: { type: 'string' },
      quality: { type: 'string' },
      dpr: { type: 'string' },
      throttle: { type: 'string' },
      metal: { type: 'boolean' },
      large: { type: 'boolean' },
      headed: { type: 'boolean' },
      out: { type: 'string' },
      label: { type: 'string' },
      list: { type: 'boolean' },
    },
  });
  const number = (name: keyof typeof v, fallback: number, min = 1, max = Number.MAX_SAFE_INTEGER) => {
    const n = Number(v[name] ?? fallback);
    if (!Number.isSafeInteger(n) || n < min || n > max) throw Error(`Invalid --${name}`);
    return n;
  };
  const all = ['approach', 'combat', 'exploration', 'mobile', 'memory'];
  const scopes = !v.scope || v.scope === 'all' ? all : v.scope.split(',');
  const available = [...all, 'resident'];
  if (!scopes.every((s) => available.includes(s))) throw Error(`Choose --scope ${available.join(',')} or all`);
  const quality = QUALITY_TIERS.find((q) => q === (v.quality ?? 'auto'));
  if (!quality) throw Error('Invalid --quality');
  const settings = {
    scopes: available.filter((s) => scopes.includes(s)),
    level: number('level', 9, 1, getTotalLevels()),
    world: number('world', 2, 1, getTotalLevels()),
    seed: number('seed', 18),
    frames: number('frames', 300),
    cycles: number('cycles', 3, 2),
    hz: number('hz', 60),
    throttle: number('throttle', 1),
    quality,
    metal: !!v.metal,
    headed: !!v.headed,
    desktop: {
      viewport: v.large ? { width: 1920, height: 1080 } : { width: 1280, height: 720 },
      deviceScaleFactor: number('dpr', v.large ? 2 : 1, 1, 4),
    },
    mobile: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
  };
  if (scopes.includes('resident') && (quality !== 'ultra' || !v.large || settings.desktop.deviceScaleFactor !== 2))
    throw Error('Resident comparisons require --large --quality ultra at DPR 2');
  return {
    settings,
    out: resolve(v.out ?? 'output/velocity/' + scopes.join('-')),
    label: v.label ?? 'local',
    list: !!v.list,
  };
}

async function main() {
  const { settings, out, label, list } = plan(process.argv.slice(2));
  if (list) return console.log(JSON.stringify({ settings, out, label }, null, 2));
  await mkdir(out, { recursive: true });
  const server = await createServer({
    server: { host: '127.0.0.1', port: 0, watch: null, hmr: false },
    logLevel: 'error',
  });
  try {
    await server.listen();
    const browser = await chromium.launch({
      headless: !settings.headed,
      args: settings.metal ? ['--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'] : [],
    });
    try {
      const report: Report = {
        label,
        settings,
        chromium: browser.version(),
        gpu: null,
        runs: [],
        complete: false,
      };
      const save = () => writeFile(join(out, 'report.json'), JSON.stringify(report, null, 2));
      await save();
      for (const scope of settings.scopes) {
        const mobile = scope === 'mobile';
        for (const route of mobile ? ['combat', 'exploration'] : [scope]) {
          const page = await browser.newPage(mobile ? settings.mobile : settings.desktop);
          page.setDefaultTimeout(60000);
          const errors: string[] = [];
          page.on('pageerror', (e) => errors.push(e.message));
          page.on('console', (msg) => {
            if (msg.type() === 'error' || /GL_INVALID|shader.*(fail|invalid|error)/i.test(msg.text()))
              errors.push(msg.text());
          });
          try {
            const combat = route === 'combat' || route === 'approach';
            const level = combat ? settings.level : settings.world;
            console.log(`${mobile ? 'mobile' : 'desktop'} ${route} L${level}`);
            const cdp = await page.context().newCDPSession(page);
            if (settings.throttle > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: settings.throttle });
            await page.addInitScript(
              ({ key, quality, total }) => {
                localStorage.setItem(key, quality === 'ultra' ? 'ultra-hd' : quality);
                localStorage.setItem('space-explorer.autoFire.v1', JSON.stringify({ touch: true, keyboard: true }));
                localStorage.setItem('space-explorer.homecoming.v1', 'true');
                localStorage.setItem('space-explorer.horizons.v1', JSON.stringify(Array(total).fill(48)));
                localStorage.setItem('space-explorer.radio.v1', '"off"');
              },
              { key: VISUAL_QUALITY_STORAGE_KEY, quality: settings.quality, total: getTotalLevels() }
            );
            const url = server.resolvedUrls!.local[0];
            const start = combat ? `&startLevel=${level}` : route === 'resident' ? '&spectra' : '';
            await page.goto(`${url}?browserHarness=1&seed=${settings.seed}${start}`);
            await page.waitForFunction(
              () => !!window.__SPACE_EXPLORER_BROWSER_HARNESS__ && !!document.querySelector('#game-root > canvas')
            );
            const gpu = await page.evaluate(() => {
              const canvas = document.querySelector<HTMLCanvasElement>('#game-root > canvas')!;
              const gl = canvas.getContext('webgl2') ?? canvas.getContext('webgl');
              const debug = gl?.getExtension('WEBGL_debug_renderer_info');
              return debug ? String(gl!.getParameter(debug.UNMASKED_RENDERER_WEBGL)) : null;
            });
            if (report.gpu && report.gpu !== gpu) throw Error('GPU changed between routes');
            report.gpu = gpu;
            if (route === 'memory') report.memory = await memory(page, cdp, level, settings.cycles);
            else if (route === 'resident')
              report.runs.push(...(await resident(page, level, settings.frames, settings.hz)));
            else
              report.runs.push(
                await play(
                  page,
                  cdp,
                  mobile,
                  route === 'approach' ? 'approach' : combat ? 'combat' : 'exploration',
                  level,
                  settings.frames,
                  settings.hz
                )
              );
            if (errors.length) throw Error(errors.join('\n'));
            await save();
          } finally {
            await page.close();
          }
        }
      }
      report.complete = true;
      await save();
      printReport(report);
    } finally {
      await browser.close();
    }
  } finally {
    await server.close();
  }
}

if (import.meta.main) await main();
