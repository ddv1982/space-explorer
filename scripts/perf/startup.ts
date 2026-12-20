/// <reference types="bun" />

import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium, webkit } from '@playwright/test';
import { preview } from 'vite';
import { checkDelivery, delivery } from './delivery';

const { values } = parseArgs({
  options: {
    dist: { type: 'string', default: 'dist' },
    out: { type: 'string', default: 'output/velocity/startup' },
    metal: { type: 'boolean' },
    webkit: { type: 'boolean' },
    check: { type: 'boolean' },
  },
});
const out = resolve(values.out);
await mkdir(out, { recursive: true });
const server = await preview({
  build: { outDir: resolve(values.dist) },
  preview: { host: '127.0.0.1', port: 0 },
  logLevel: 'error',
});
try {
  const browser = await (values.webkit ? webkit : chromium).launch({
    args: values.metal && !values.webkit ? ['--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'] : [],
  });
  try {
    for (const route of ['launch', 'landing'] as const) {
      const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('requestfailed', (r) => errors.push(r.url()));
      page.on('response', (r) => {
        if (r.status() >= 400) errors.push(r.url());
      });
      await page.addInitScript((muted) => {
        performance.setResourceTimingBufferSize(2000);
        if (muted) localStorage.setItem('space-explorer.audio.v1', '{"music":0}');
      }, route === 'landing');
      const button = (name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
      const deck = button('NEW RUN');
      await page.goto(server.resolvedUrls!.local[0]);
      await deck.waitFor();
      const visible = await delivery(page);
      // Include the idle scene warmup in the budget, not in time to first input.
      await page.waitForTimeout(2000);
      const idle = await delivery(page);
      if (route === 'launch') {
        await deck.click();
        await button('Skip intro').click();
        await page.locator('.signature').waitFor();
      } else {
        await button('Planetary Atlas').click();
        await button('Land on Lumen Gate').click();
        await button(/Fly to /).click();
        await button('Skip landing').click();
        await button('Drive right').waitFor();
      }
      const playable = await delivery(page);
      await page.waitForTimeout(1200);
      const settled = await delivery(page);
      await page.reload();
      await deck.waitFor();
      await page.waitForTimeout(2000);
      const repeat = await delivery(page);
      const samples = { visible, idle, playable, settled, repeat };
      console.log(route, 'input to play (ms)', playable.ms - idle.ms);
      console.table(Object.entries(samples).map(([step, { resources: _resources, ...stats }]) => ({ step, ...stats })));
      await writeFile(
        resolve(out, route + '.json'),
        JSON.stringify({ browser: browser.version(), route, samples, errors }, null, 2)
      );
      await page.close();
      if (errors.length) throw Error(errors.join(', '));
      if (values.check) {
        if (route === 'launch') checkDelivery(idle, playable);
        else if (
          settled.encoded - idle.encoded > 2.5 * 1048576 ||
          settled.resources.some((r) => r.path.includes('/music/'))
        )
          throw Error('Standard muted landing exceeded its budget or fetched music');
      }
    }
  } finally {
    await browser.close();
  }
} finally {
  await server.close();
}
