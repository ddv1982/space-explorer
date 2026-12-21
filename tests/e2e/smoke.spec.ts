import { expect, openMenu, pinQualityTier, snapshot, test, waitForScene, type Page } from './fixtures';

async function expectMenuTitleLockup(page: Page): Promise<void> {
  const viewport = page.viewportSize() ?? { width: 0, height: 0 };
  const title = await page.getByRole('heading', { name: 'SPACE EXPLORER' }).boundingBox();
  const kicker = page.getByText('COMMAND DECK', { exact: true });
  const worlds = await page.locator('.star-chart li').count();
  const taglineText = page.locator('.menu__tagline');
  await expect(taglineText).toHaveText(`${worlds} WORLDS. ONE LOST SIGNAL.`);
  const tagline = await taglineText.boundingBox();

  expect(title).not.toBeNull();
  expect(tagline).not.toBeNull();
  if (!title || !tagline) return;
  expect(title.x).toBeGreaterThanOrEqual(0);
  expect(title.x + title.width).toBeLessThanOrEqual(viewport.width);
  // The title's line box is taller than its glyphs, so the lockup is checked by order and by the
  // kicker and tagline staying clear of the title's centre, not by touching edges.
  const titleY = title.y + title.height / 2;
  if (await kicker.isVisible()) {
    const box = await kicker.boundingBox();
    expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThan(titleY);
  }
  expect(tagline.y).toBeGreaterThan(titleY);
  expect(tagline.y + tagline.height).toBeLessThanOrEqual(viewport.height);
}

test('boots once, enters gameplay, and exercises real rendering and Arcade bodies @webkit', async ({
  page,
  assertNoBrowserErrors,
}) => {
  test.setTimeout(120_000);
  const portraits = new Set<string>();
  const theme = '/assets/music/far-side-of-dawn.mp3';
  let downloads = 0;
  page.on('request', (request) => {
    if (request.url().endsWith(theme)) downloads++;
    const file = request.url().match(/planet-\d+\.webp/);
    if (file) portraits.add(file[0]);
  });
  const newRun = page.getByRole('button', { name: 'NEW RUN', exact: true });
  for (const url of ['/', '/?browserHarness=0']) {
    await page.goto(url);
    await newRun.waitFor();
    await expect(page.locator('#game-root > canvas')).toHaveCount(1);
    expect(await page.evaluate(() => window.__SPACE_EXPLORER_BROWSER_HARNESS__)).toBeUndefined();
  }

  await openMenu(page);
  expect(downloads).toBe(0);
  await Promise.all([
    page.waitForEvent('requestfinished', (request) => request.url().endsWith(theme)),
    page.getByRole('button', { name: 'SETTINGS', exact: true }).click(),
  ]);
  await page.reload();
  await waitForScene(page, 'Menu');
  expect(downloads).toBe(1);
  await expect(page.locator('#game-root > canvas')).toHaveCount(1);

  await expect(newRun).toBeInViewport();
  await expectMenuTitleLockup(page);
  const evidenceDirectory = process.env.VISUAL_SCREENSHOT_DIR;
  const menuShotName = `menu-command-deck-${test.info().project.name}.png`;
  const menuShotPath = evidenceDirectory
    ? `${evidenceDirectory}/${menuShotName}`
    : test.info().outputPath(menuShotName);
  await page.screenshot({ path: menuShotPath });
  await test.info().attach(menuShotName, { path: menuShotPath, contentType: 'image/png' });
  expect([...portraits].sort()).toEqual(['planet-01.webp', 'planet-06.webp']);
  await newRun.click();
  await page.getByRole('button', { name: 'Skip intro' }).click();
  await waitForScene(page, 'Game');

  const initial = await snapshot(page);
  const player = initial.objects.find((item) => item.textureKey === 'player-ship');
  expect(player?.hasBody).toBe(true);
  expect(initial.physicsBodyCount).toBeGreaterThan(0);
  expect(initial.cameraFilterCount).toBeGreaterThan(0);
  expect(initial.particleEmitterCount).toBeGreaterThan(0);
  expect(initial.tweenCount).toBeGreaterThan(0);
  expect(initial.canvas.backingWidth).toBeGreaterThan(0);
  expect(initial.canvas.backingHeight).toBeGreaterThan(0);
  expect(initial.canvas.backingScale).toBeGreaterThanOrEqual(0.95);
  expect(initial.canvas.backingScale).toBeLessThanOrEqual(1.05);
  expect(initial.runtimePerformance).toMatchObject({ enabled: true, pressureLevel: 0 });
  expect(await page.evaluate(() => window.__SPACE_EXPLORER_BROWSER_HARNESS__?.probeArcadeOverlap())).toBe(true);

  // Live movement and firing depend on real-time frame delivery. The isolated
  // CI SwiftShader runner validates rendering, physics, overlap, and the
  // separate pause/input scenarios; hardware-backed local runs retain these
  // control assertions.
  if (!process.env.CI) {
    await page.keyboard.down('ArrowLeft');
    try {
      await expect
        .poll(async () => (await snapshot(page)).objects.find((item) => item.textureKey === 'player-ship')?.x)
        .toBeLessThan(player?.x ?? Number.POSITIVE_INFINITY);
    } finally {
      await page.keyboard.up('ArrowLeft');
    }
    const afterMovement = (await snapshot(page)).objects.find((item) => item.textureKey === 'player-ship');
    expect(afterMovement?.x).toBeGreaterThanOrEqual(0);

    const hasActiveBullet = async () =>
      (await snapshot(page)).objects.some((item) => item.textureKey === 'player-bullet' && item.active);
    if (test.info().project.name === 'chromium-mobile') {
      const viewport = page.viewportSize();
      const session = await page.context().newCDPSession(page);
      await session.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [{ x: (viewport?.width ?? 844) * 0.75, y: (viewport?.height ?? 390) * 0.5 }],
      });
      try {
        await expect.poll(hasActiveBullet).toBe(true);
      } finally {
        await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      }
    } else {
      await page.keyboard.down('Space');
      try {
        await expect.poll(hasActiveBullet).toBe(true);
      } finally {
        await page.keyboard.up('Space');
      }
    }
  }
  assertNoBrowserErrors();
});

test('command deck menu stays readable across responsive profiles @webkit', async ({ page, assertNoBrowserErrors }) => {
  test.setTimeout(120_000);
  // Layout check only: Low keeps CI's software WebGL fast while the menu restarts at each size.
  await pinQualityTier(page, 'low');
  const viewports = [
    { width: 1366, height: 768 },
    { width: 984, height: 768 },
    { width: 768, height: 1024 },
    { width: 390, height: 844 },
    { width: 360, height: 600 },
    { width: 844, height: 390 },
    { width: 480, height: 320 },
  ];
  for (const [index, viewport] of viewports.entries()) {
    await page.setViewportSize(viewport);
    if (index === 0) {
      await openMenu(page);
    } else {
      await expect
        .poll(async () => {
          const title = await page.getByRole('heading', { name: 'SPACE EXPLORER' }).boundingBox();
          return viewport.width >= 900 && viewport.height >= 560
            ? Math.round(title?.x ?? 0)
            : Math.round((title?.x ?? 0) + (title?.width ?? 0) / 2);
        })
        .toBe(Math.round(viewport.width * (viewport.width >= 900 && viewport.height >= 560 ? 0.07 : 0.5)));
    }
    await expect(page.getByRole('button', { name: 'NEW RUN', exact: true })).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole('button', { name: 'SETTINGS', exact: true })).toBeInViewport({ ratio: 1 });
    // The menu restarts at each size, so a measurement taken mid-restart retries until it settles.
    await expect(() => expectMenuTitleLockup(page)).toPass();
    const evidenceDirectory = process.env.VISUAL_SCREENSHOT_DIR;
    if (evidenceDirectory) {
      await page.screenshot({
        path: `${evidenceDirectory}/menu-command-deck-${viewport.width}x${viewport.height}.png`,
      });
    }
  }
  assertNoBrowserErrors();
});

test('preload feedback remains visible until startup font loading completes @webkit', async ({
  page,
  assertNoBrowserErrors,
}) => {
  let releaseFonts = (): void => {};
  let markRequestStarted = (): void => {};
  const fontRelease = new Promise<void>((resolve) => {
    releaseFonts = resolve;
  });
  const requestStarted = new Promise<void>((resolve) => {
    markRequestStarted = resolve;
  });
  await page.route('**/fonts/*.woff2', async (route) => {
    markRequestStarted();
    await fontRelease;
    await route.continue();
  });

  await page.goto('/?browserHarness=1', { waitUntil: 'domcontentloaded' });
  await requestStarted;
  await expect.poll(async () => page.evaluate(() => Boolean(window.__SPACE_EXPLORER_BROWSER_HARNESS__))).toBe(true);

  const loadingSnapshot = await snapshot(page);
  expect(loadingSnapshot.preload?.texts[0] ?? '').toContain('LOADING...');
  expect(loadingSnapshot.activeScenes).not.toContain('Menu');

  releaseFonts();
  await waitForScene(page, 'Menu');
  assertNoBrowserErrors();
});

test('shows a clear unsupported state when WebGL is unavailable @webkit', async ({ page, assertNoBrowserErrors }) => {
  if (test.info().project.name === 'chromium-mobile') {
    await page.setViewportSize({ width: 390, height: 844 });
  }

  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, contextId, options) {
      if (contextId === 'webgl' || contextId === 'webgl2' || contextId === 'experimental-webgl') {
        return null;
      }
      return getContext.call(this, contextId, options);
    } as typeof HTMLCanvasElement.prototype.getContext;
  });

  await page.goto('/');
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'WebGL Required' })).toBeVisible();
  await expect(page.locator('#game-root > canvas')).toHaveCount(0);
  assertNoBrowserErrors();
});

test('teardown cancels queued viewport recovery callbacks @webkit', async ({ page, assertNoBrowserErrors }) => {
  await openMenu(page);
  await page.evaluate(() => {
    window.dispatchEvent(new Event('resize'));
    window.dispatchEvent(new Event('focus'));
    window.__SPACE_EXPLORER_BROWSER_HARNESS__?.destroyGame();
  });
  await page.waitForTimeout(100);
  await expect(page.locator('#game-root > canvas')).toHaveCount(0);
  assertNoBrowserErrors();
});

test('initial hidden state establishes the visibility audio pause reason @webkit', async ({
  page,
  assertNoBrowserErrors,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
  });
  await page.goto('/?browserHarness=1');
  await expect.poll(async () => page.evaluate(() => Boolean(window.__SPACE_EXPLORER_BROWSER_HARNESS__))).toBe(true);
  await waitForScene(page, 'Menu');
  expect((await snapshot(page)).audioPauseReasons).toContain('visibility');
  await expect.poll(async () => (await snapshot(page)).audioContextState).toBe('suspended');
  assertNoBrowserErrors();
});
