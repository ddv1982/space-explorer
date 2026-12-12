import { writeFileSync } from 'node:fs';
import { expect, openMenu, snapshot, startNewRun, test } from './fixtures';

declare global {
  interface Window {
    __PLAYER_BULLET_PAINT_COUNT__?: number;
  }
}

test('paints the player bullet once before firing and reuses it', async ({ page, isMobile, assertNoBrowserErrors }) => {
  await page.addInitScript(() => {
    // Every gun's look is painted into one 4x-density strip of four 26x64 frames (416x256 physical).
    // Each paint of that strip draws gradients, so their count only moves when the strip is painted.
    window.__PLAYER_BULLET_PAINT_COUNT__ = 0;
    const original = CanvasRenderingContext2D.prototype.createLinearGradient;
    CanvasRenderingContext2D.prototype.createLinearGradient = function (
      this: CanvasRenderingContext2D,
      ...args: Parameters<typeof original>
    ) {
      if (this.canvas.width === 416 && this.canvas.height === 256) {
        window.__PLAYER_BULLET_PAINT_COUNT__ = (window.__PLAYER_BULLET_PAINT_COUNT__ ?? 0) + 1;
      }
      return original.apply(this, args);
    };
  });

  await openMenu(page);
  await startNewRun(page);
  const beforeFire = await page.evaluate(() => window.__PLAYER_BULLET_PAINT_COUNT__);
  const beforePath = test.info().outputPath('before-fire-paints.json');
  writeFileSync(beforePath, JSON.stringify({ beforeFire }));
  await test.info().attach('before-fire-paints.json', { path: beforePath, contentType: 'application/json' });
  expect(beforeFire, 'player bullet texture must be ready before the first firing update').toBeGreaterThan(0);

  const touch = isMobile ? await page.context().newCDPSession(page) : null;
  try {
    if (touch) {
      const viewport = page.viewportSize();
      if (!viewport) throw new Error('Missing touch viewport');
      await touch.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [{ x: viewport.width * 0.75, y: viewport.height * 0.5 }],
      });
    } else {
      await page.keyboard.down('Space');
    }
    await expect
      .poll(async () =>
        (await snapshot(page)).objects.some((object) => object.active && object.textureKey === 'player-bullet')
      )
      .toBe(true);
    const afterFire = await page.evaluate(() => window.__PLAYER_BULLET_PAINT_COUNT__);
    expect(afterFire, 'firing must reuse the prepared player bullet texture').toBe(beforeFire);
    const resultPath = test.info().outputPath('first-shot-paints.json');
    writeFileSync(resultPath, JSON.stringify({ beforeFire, afterFire, input: isMobile ? 'touch' : 'keyboard' }));
    await test.info().attach('first-shot-paints.json', { path: resultPath, contentType: 'application/json' });
    const screenshotPath = test.info().outputPath('first-shot.png');
    await page.screenshot({ path: screenshotPath });
    await test.info().attach('first-shot.png', { path: screenshotPath, contentType: 'image/png' });
  } finally {
    if (touch) {
      await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await touch.detach();
    } else {
      await page.keyboard.up('Space');
    }
  }
  assertNoBrowserErrors();
});

test('prepares one dormant Arcade bullet and preserves reuse and capacity', async ({ page, assertNoBrowserErrors }) => {
  await page.route('**/bullet-pool-probe', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<html></html>' })
  );
  await page.goto('/bullet-pool-probe');
  const result = await page.evaluate(async () => {
    const modulePath = '/tests/e2e/playerBulletPoolProbe.ts';
    const probe: typeof import('./playerBulletPoolProbe') = await import(modulePath);
    return probe.inspectPreparedBulletPool();
  });
  expect(result).toEqual({
    aimedRotation: -Math.PI / 2,
    recycledShot: { frame: 'shard', rotation: 0, vx: 0, vy: 300, width: 8, height: 8 },
    initialCount: 1,
    initiallyDormant: true,
    reusedFirst: true,
    firedState: true,
    reusedAfterKill: true,
    capacity: 100,
    activeAtCapacity: 100,
    rejectsOverflow: true,
  });
  assertNoBrowserErrors();
});
