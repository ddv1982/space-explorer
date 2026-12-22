import { mkdirSync, writeFileSync } from 'node:fs';
import { test as loaderTest } from '@playwright/test';
import { shipyardFor } from '../../src/config/shipyardSprites';
import { hullScale } from '../../src/utils/flightFrame';
import { expect, pinQualityTier, snapshot, test, waitForScene } from './fixtures';

const dimensions = {
  'player-ship': [36, 44, 24, 32],
  'scout-texture': [26, 28, 26, 28],
  'fighter-texture': [36, 36, 36, 36],
  'bomber-texture': [44, 38, 44, 38],
  'boss-barrage': [88, 62, 86, 58],
} as const;

test('shipyard ships retain their logical geometry during real combat', async ({ page, assertNoBrowserErrors }) => {
  test.setTimeout(process.env.CI ? 180_000 : 60_000);
  const mobile = test.info().project.name.includes('mobile');
  await page.setViewportSize(mobile ? { width: 390, height: 844 } : { width: 1280, height: 720 });
  // Geometry and combat progression need delivered gameplay frames, not normal-map lighting.
  await pinQualityTier(page, 'low');
  await page.goto('/?browserHarness=1&startLevel=3&upgrades=0');
  await waitForScene(page, 'Game');
  await page.evaluate(() => {
    window.__SPACE_EXPLORER_BROWSER_HARNESS__?.stageShipyardEncounter();
    window.__SPACE_EXPLORER_BROWSER_HARNESS__?.stageShipyardEncounter(true);
  });
  const evidence = await page.evaluate(() => window.__SPACE_EXPLORER_BROWSER_HARNESS__!.getShipyardSnapshot());
  for (const [key, [width, height, bodyWidth, bodyHeight]] of Object.entries(dimensions)) {
    const sprite = evidence.sprites.find((candidate) => candidate.key === key && candidate.active);
    const boss = key === 'boss-barrage';
    const scale = boss ? sprite!.scaleX! : 1;
    const density = boss ? 9 : 4;
    expect(sprite, key).toMatchObject({
      width,
      height,
      displayWidth: width * scale,
      displayHeight: height * scale,
      scaleX: scale,
      scaleY: scale,
      sourceWidth: width * density,
      sourceHeight: height * density,
      // Ships draw larger than their logical size on a wide view.
      resolution: boss ? density : density / hullScale(page.viewportSize()!),
      bodyWidth: bodyWidth * scale,
      bodyHeight: bodyHeight * scale,
    });
  }
  const player = evidence.sprites.find((sprite) => sprite.key === 'player-ship');
  expect(player).toMatchObject({ offsetX: 6, offsetY: 6 });
  await page.keyboard.down('Space');
  await page.keyboard.down('ArrowLeft');
  await expect
    .poll(
      async () => (await snapshot(page)).objects.find((object) => object.textureKey === 'player-ship')?.rotation ?? 0
    )
    .not.toBe(0);
  await page.keyboard.up('ArrowLeft');
  await expect
    .poll(async () =>
      (await snapshot(page)).objects.some((object) => object.textureKey === 'player-bullet' && object.active)
    )
    .toBe(true);
  const mode = mobile ? 'portrait' : 'desktop';
  const directory = process.env.VISUAL_SCREENSHOT_DIR ?? test.info().outputDir;
  mkdirSync(directory, { recursive: true });
  await page.screenshot({ path: `${directory}/shipyard-combat-${mode}.png` });
  writeFileSync(`${directory}/shipyard-geometry-${mode}.json`, JSON.stringify(evidence, null, 2));
  const progress = (await snapshot(page)).levelProgress ?? 0;
  await expect
    .poll(async () => (await snapshot(page)).levelProgress, { timeout: process.env.CI ? 60_000 : 15_000 })
    .toBeGreaterThan(progress);
  await page.keyboard.up('Space');
  assertNoBrowserErrors();
});

test('shipyard frames survive pooling, boss phases, respawn, resize, and level handoff', async ({
  page,
  assertNoBrowserErrors,
}) => {
  test.setTimeout(process.env.CI ? 180_000 : 90_000);
  // Exercise the real respawn timer without paying for lighting unrelated to sprite lifecycle.
  await pinQualityTier(page, 'low');
  await page.goto('/?browserHarness=1&startLevel=3&upgrades=0');
  await waitForScene(page, 'Game');
  const reuse = await page.evaluate(() => {
    const harness = window.__SPACE_EXPLORER_BROWSER_HARNESS__!;
    harness.stageShipyardEncounter();
    harness.stageShipyardEncounter(true);
    return harness.exerciseShipyardReuse();
  });
  expect(reuse.reused).toBe(true);
  expect(reuse.hp).toBeLessThan(reuse.maxHp * 0.5);
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          window
            .__SPACE_EXPLORER_BROWSER_HARNESS__!.getShipyardSnapshot()
            .sprites.find((sprite) => sprite.key === 'boss-barrage')?.phase
      )
    )
    .toBeGreaterThan(1);
  await page.evaluate(() => window.__SPACE_EXPLORER_BROWSER_HARNESS__!.probeAcceptedPlayerDamage(999));
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          window
            .__SPACE_EXPLORER_BROWSER_HARNESS__!.getShipyardSnapshot()
            .sprites.find((sprite) => sprite.key === 'player-ship')?.alive
      )
    )
    .toBe(false);
  await expect
    .poll(
      () =>
        page.evaluate(
          () =>
            window
              .__SPACE_EXPLORER_BROWSER_HARNESS__!.getShipyardSnapshot()
              .sprites.find((sprite) => sprite.key === 'player-ship')?.alive
        ),
      { timeout: process.env.CI ? 60_000 : 20_000 }
    )
    .toBe(true);
  await page.setViewportSize({ width: 844, height: 390 });
  const restored = await page.evaluate(() => window.__SPACE_EXPLORER_BROWSER_HARNESS__!.getShipyardSnapshot());
  expect(restored.sprites.find((sprite) => sprite.key === 'player-ship')).toMatchObject({
    scaleX: 1,
    scaleY: 1,
    displayWidth: 36,
    displayHeight: 44,
    bodyWidth: 24,
    bodyHeight: 32,
  });
  await page.evaluate(() => window.__SPACE_EXPLORER_BROWSER_HARNESS__!.showPlanetIntermission(1));
  await waitForScene(page, 'PlanetIntermission');
  await page.getByRole('button', { name: 'Continue to Mira Shoal Tideglass Shallows', exact: true }).focus();
  await page.keyboard.press('Enter');
  await waitForScene(page, 'Game');
  expect(
    (await page.evaluate(() => window.__SPACE_EXPLORER_BROWSER_HARNESS__!.getProceduralBackgroundSnapshot())).background
      ?.world
  ).toBe('tideglass');
  const retained = await page.evaluate(() => window.__SPACE_EXPLORER_BROWSER_HARNESS__!.getShipyardSnapshot());
  expect(retained.textures.every((texture) => texture.exists)).toBe(true);
  expect(retained.textures).toHaveLength(shipyardFor().length);
  expect(retained.textures).toContainEqual(expect.objectContaining({ key: 'orbital', exists: true }));
  assertNoBrowserErrors();
});

test('a new maker replaces every hostile when the pilot crosses into its space', async ({
  page,
  assertNoBrowserErrors,
}) => {
  const sheets: string[] = [];
  page.on('request', (request) => {
    const name = /shipyard\/(fighter[a-z-]*)\.webp/.exec(request.url())?.[1];
    if (name) sheets.push(name);
  });
  await page.goto('/?browserHarness=1&startLevel=9');
  await waitForScene(page, 'Game');
  expect(sheets).toEqual(['fighter-blockade']);
  await page.evaluate(() => window.__SPACE_EXPLORER_BROWSER_HARNESS__!.showPlanetIntermission(9));
  await waitForScene(page, 'PlanetIntermission');
  // A late start owes system picks before the bay opens.
  const onward = page.locator('.refit__continue');
  await expect(async () => {
    const pick = page.locator('.pick__options button').first();
    if (await pick.isVisible()) await pick.click();
    await onward.click({ timeout: 300 });
  }).toPass({ timeout: 15_000 });
  await waitForScene(page, 'Game');
  expect(sheets).toEqual(['fighter-blockade', 'fighter-veil']);
  const { textures } = await page.evaluate(() => window.__SPACE_EXPLORER_BROWSER_HARNESS__!.getShipyardSnapshot());
  expect(textures.every((texture) => texture.exists)).toBe(true);
  await page.evaluate(() => window.__SPACE_EXPLORER_BROWSER_HARNESS__!.stageShipyardEncounter());
  await page.screenshot({ path: test.info().outputPath('veil.png') });
  assertNoBrowserErrors();
});

test('shipyard sheet alpha and later-level entry remain valid', async ({ page, assertNoBrowserErrors }) => {
  await page.goto('/?browserHarness=1&startLevel=9');
  await waitForScene(page, 'Game');
  const alpha = await page.evaluate(async () => {
    return Promise.all(
      [
        'assets/shipyard/player.webp',
        'assets/shipyard/scout.webp',
        'assets/shipyard/fighter.webp',
        'assets/shipyard/bomber.webp',
        'assets/shipyard/boss-pursuit.webp',
        'assets/shipyard/asteroid.webp',
      ].map(async (file) => {
        const image = new Image();
        image.src = file;
        await image.decode();
        const canvas = document.createElement('canvas');
        canvas.width = image.width;
        canvas.height = image.height;
        const context = canvas.getContext('2d');
        if (!context) throw new Error('Alpha inspection requires a canvas');
        context.drawImage(image, 0, 0);
        const pixels = context.getImageData(0, 0, image.width, image.height).data;
        let transparent = 0;
        let opaque = 0;
        for (let offset = 3; offset < pixels.length; offset += 4) {
          if (pixels[offset] === 0) transparent += 1;
          if (pixels[offset] >= 240) opaque += 1;
        }
        return { file, transparent: transparent / (pixels.length / 4), opaque: opaque / (pixels.length / 4) };
      })
    );
  });
  for (const asset of alpha) {
    expect(asset.transparent, asset.file).toBeGreaterThan(0.1);
    expect(asset.opaque, asset.file).toBeGreaterThan(0.12);
  }
  expect(
    (await page.evaluate(() => window.__SPACE_EXPLORER_BROWSER_HARNESS__!.getProceduralBackgroundSnapshot())).background
      ?.world
  ).toBe('hive');
  assertNoBrowserErrors();
});

loaderTest('missing shipyard artwork blocks gameplay and retries successfully', async ({ page }) => {
  await page.route('**/assets/shipyard/player.webp', (route) => route.abort());
  // Phaser retries for about three seconds. Measure the error screen from
  // the failed request so startup and shader compilation don't consume that window.
  await Promise.all([
    page.waitForEvent('requestfailed', (request) => request.url().endsWith('/assets/shipyard/player.webp')),
    page.goto('/?browserHarness=1&startLevel=1'),
  ]);
  await expect(page.getByRole('region', { name: 'Artwork loading' })).toBeVisible();
  await expect(page.getByText('Artwork could not be loaded.')).toHaveAttribute('aria-live', 'assertive');
  // The harness installs through a dynamic import that can land after the artwork error appears.
  await expect.poll(() => page.evaluate(() => Boolean(window.__SPACE_EXPLORER_BROWSER_HARNESS__))).toBe(true);
  expect((await snapshot(page)).activeScenes).not.toContain('Game');
  await page.unroute('**/assets/shipyard/player.webp');
  await expect(page.getByRole('button', { name: 'Retry artwork', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: 'Retry artwork', exact: true }).focus();
  await page.keyboard.press('Enter');
  await waitForScene(page, 'Game');
  await expect(page.getByRole('region', { name: 'Artwork loading' })).toHaveCount(0);
  expect(
    await page.evaluate(() => window.__SPACE_EXPLORER_BROWSER_HARNESS__!.getShipyardSnapshot().sprites[0]?.resolution)
  ).toBe(4 / hullScale(page.viewportSize()!));
});

loaderTest('invalid hull dimensions require a successful retry', async ({ page }) => {
  await page.route('**/assets/shipyard/scout.webp', (route) =>
    route.fulfill({ path: 'public/assets/shipyard/bomber.webp', contentType: 'image/webp' })
  );
  await page.goto('/?browserHarness=1&startLevel=1');
  await expect(page.getByRole('region', { name: 'Artwork loading' })).toBeVisible();
  await expect(page.getByText('Artwork could not be loaded.')).toHaveAttribute('aria-live', 'assertive');
  // The harness installs through a dynamic import that can land after the artwork error appears.
  await expect.poll(() => page.evaluate(() => Boolean(window.__SPACE_EXPLORER_BROWSER_HARNESS__))).toBe(true);
  expect((await snapshot(page)).activeScenes).not.toContain('Game');
  await page.unroute('**/assets/shipyard/scout.webp');
  await page.keyboard.press('Enter');
  await waitForScene(page, 'Game');
});
