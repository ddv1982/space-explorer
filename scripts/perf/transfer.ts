/// <reference types="bun" />

import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium, webkit } from '@playwright/test';
import { createServer } from 'vite';
import { getTotalLevels } from '../../src/config/LevelsConfig';
import { metalArgs, renderer } from './renderer';

const { values } = parseArgs({
  options: {
    level: { type: 'string', default: '3' },
    all: { type: 'boolean' },
    capture: { type: 'boolean' },
    mobile: { type: 'boolean' },
    metal: { type: 'boolean' },
    webkit: { type: 'boolean' },
    skip: { type: 'boolean' },
    repeat: { type: 'string', default: '1' },
    out: { type: 'string', default: 'output/transfer' },
  },
});
const out = resolve(values.out);
await mkdir(out, { recursive: true });
const routes = values.all
  ? Array.from({ length: getTotalLevels() - 1 }, (_, i) => i + 1)
  : (Array(Number(values.repeat)).fill(Number(values.level)) as number[]);
const server = await createServer({
  server: { host: '127.0.0.1', port: 0, watch: null, hmr: false },
  logLevel: 'error',
});
try {
  await server.listen();
  const browser = await (values.webkit ? webkit : chromium).launch({
    args: values.metal && !values.webkit ? metalArgs : [],
  });
  try {
    const page = await browser.newPage(
      values.mobile
        ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }
        : { viewport: { width: 1280, height: 720 } }
    );
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(
      `${server.resolvedUrls!.local[0]}?browserHarness=1&seed=1&startLevel=${routes[0]}&systems=magnet,overdrive`
    );
    await page.waitForFunction(() => window.__SPACE_EXPLORER_BROWSER_HARNESS__?.renderStats.combat());
    const gpu = await renderer(page);
    console.log(browser.version(), gpu);
    const runs = [];
    for (const [index, level] of routes.entries()) {
      if (index && !values.all) {
        await page.evaluate((n) => window.__SPACE_EXPLORER_BROWSER_HARNESS__!.showPlanetIntermission(n), level);
      } else {
        await page.evaluate(() => window.__SPACE_EXPLORER_BROWSER_HARNESS__!.completeSector());
        await page.locator('.crossing').waitFor();
        const skip = page.getByRole('button', { name: 'Skip scene' });
        if (await skip.isVisible()) await skip.click();
        await page.getByRole('button', { name: 'Dock & refit' }).click();
        await page.getByRole('button', { name: 'Skip', exact: true }).click();
      }
      const launch = page.locator('.refit__continue');
      await launch.waitFor();
      const offer = page.locator('.ui-sheet__done,.pick__option').first();
      while (await offer.isVisible()) await offer.click();
      const before = await page.evaluate(() => {
        const stats = window.__SPACE_EXPLORER_BROWSER_HARNESS__!.renderStats;
        const textures = stats.resources().textureKeys;
        performance.clearResourceTimings();
        stats.reset();
        return { textures, start: performance.now() };
      });
      await launch.click();
      await page.getByRole('button', { name: 'Skip undocking' }).waitFor();
      if (values.skip) await page.keyboard.press('Enter');
      else if (values.capture) {
        for (const phase of [0.12, 0.4, 0.62, 0.85, 0.93]) {
          await page.waitForFunction(
            (t) =>
              Number(
                document.querySelector<HTMLElement>('.crossing__progress')?.style.transform.match(/[\d.]+/)?.[0]
              ) >= t,
            phase
          );
          await page.screenshot({ path: resolve(out, `${level}-${phase}.jpg`), quality: 85 });
          const worlds = await page.evaluate(() =>
            window
              .__SPACE_EXPLORER_BROWSER_HARNESS__!.snapshot()
              .objects.filter((o) => o.visible && o.textureKey.startsWith('planet-portrait-'))
              .map((o) => Number(o.textureKey.slice(-2)))
          );
          const expected = phase < 0.5 ? [level] : phase < 0.75 ? [] : [level + 1];
          if (worlds.join() !== expected.join())
            throw Error(`Route ${level}, phase ${phase}: saw planets [${worlds}], expected [${expected}]`);
        }
      }
      await page.waitForFunction(
        (n) => window.__SPACE_EXPLORER_BROWSER_HARNESS__!.renderStats.combat()?.level === n,
        level + 1
      );
      const result = await page.evaluate(() => {
        const stats = window.__SPACE_EXPLORER_BROWSER_HARNESS__!.renderStats;
        const timing = stats.read();
        const end = performance.now();
        const textures = stats.resources().textureKeys;
        const bytes = performance
          .getEntriesByType('resource')
          .reduce((n, r) => n + (r as PerformanceResourceTiming).transferSize, 0);
        return { timing, end, textures, bytes };
      });
      if (errors.length) throw Error(errors.join('\n'));
      const { timing, textures, bytes } = result;
      const ms = Math.round(result.end - before.start);
      runs.push({ index, level, ms, priorTextures: before.textures, textures, bytes, timing });
      console.log({
        level,
        ms,
        textures,
        bytes,
        p50: timing.p50Ms,
        p95: timing.p95Ms,
        p99: timing.p99Ms,
        worst: timing.maxFrameMs,
        streak: timing.longestLate,
        draws: timing.maxDrawCalls,
        compiles: timing.shaderCompiles,
      });
      await writeFile(
        resolve(out, 'report.json'),
        JSON.stringify({ settings: values, browser: browser.version(), gpu, runs }, null, 2)
      );
    }
  } finally {
    await browser.close();
  }
} finally {
  await server.close();
}
