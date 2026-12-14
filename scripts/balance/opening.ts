/// <reference types="bun" />
import { chromium } from '@playwright/test';
import { createServer } from 'vite';
import type { Pilot } from '../../src/browserHarness/openingProbe';

// Only synthetic input in a fresh browser context. Output goes to stdout.
const runs = Number(process.argv[2] ?? 12);
if (!Number.isInteger(runs) || runs < 1) throw new Error('Supply a positive number of seeds');
const server = await createServer({
  server: { host: '127.0.0.1', port: 0, hmr: false, watch: null },
  logLevel: 'error',
});
try {
  await server.listen();
  const address = server.httpServer?.address();
  if (!address || typeof address === 'string') throw new Error('Missing local server port');
  const browser = await chromium.launch({ args: ['--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'] });
  try {
    const page = await browser.newPage();
    const errors: Error[] = [];
    page.on('pageerror', (error) => errors.push(error));
    await page.addInitScript(() => {
      localStorage.setItem('space-explorer.visualQuality.v1', 'low');
      localStorage.setItem('space-explorer.radio.v1', '"off"');
    });
    for (const [width, height] of [
      [1280, 720],
      [390, 844],
      [844, 390],
    ]) {
      await page.setViewportSize({ width, height });
      const pilots: Pilot[] = width === 1280 ? ['idle', 'fire', 'sweep', 'escort', 'dodge'] : ['fire'];
      for (let seed = 1; seed <= runs; seed++)
        for (const pilot of pilots) {
          await page.goto(`http://127.0.0.1:${address.port}/?browserHarness=1&startLevel=1&upgrades=0&seed=${seed}`);
          await page.waitForFunction(() => window.__SPACE_EXPLORER_BROWSER_HARNESS__?.snapshot().levelProgress != null);
          const result = await page.evaluate(
            (input) => window.__SPACE_EXPLORER_BROWSER_HARNESS__!.simulateOpening(input),
            pilot
          );
          if (errors.length) throw errors[0];
          console.log(JSON.stringify({ width, height, ...result }));
        }
    }
  } finally {
    await browser.close();
  }
} finally {
  await server.close();
}
