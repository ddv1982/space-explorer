import { expect, pinQualityTier, readPersistedRun, snapshot, test, waitForScene, type Page } from './fixtures';

async function orbit(page: Page) {
  await page.goto('/?browserHarness=1&startLevel=3&seed=1');
  await waitForScene(page, 'Game');
  await page.evaluate(() => window.__SPACE_EXPLORER_BROWSER_HARNESS__!.completeSector());
  await waitForScene(page, 'Passage');
  const skip = page.getByRole('button', { name: 'Skip scene' });
  if (await skip.isVisible()) await skip.click();
  await expect(page.getByRole('heading', { name: 'Cinderreach · In orbit' })).toBeVisible();
}

test('a press on one orbit button counts while another holds focus @webkit', async ({ page }) => {
  await orbit(page);
  await page.getByRole('button', { name: 'Pause' }).focus();
  await page.getByRole('button', { name: 'Landing sites', exact: true }).click();
  await expect(page.getByRole('button', { name: /^Fly to / })).toBeVisible();
});

function advance(page: Page, ticks: number) {
  return page.evaluate((n) => window.__SPACE_EXPLORER_BROWSER_HARNESS__!.advancePassage(n), ticks);
}

test('a faded chapter title returns on pause and gives way to the orbit heading after Skip', async ({ page }) => {
  await page.goto('/?browserHarness=1&startLevel=4&seed=1');
  await waitForScene(page, 'Game');
  await page.evaluate(() => window.__SPACE_EXPLORER_BROWSER_HARNESS__!.completeSector());
  await waitForScene(page, 'Passage');
  const heading = page.locator('.crossing header > div');
  await expect(heading).toContainText('The blockade');
  await expect(heading).toHaveCSS('opacity', '1');
  await expect(page.locator('.crossing .radio')).toBeVisible();
  await advance(page, 50);
  await expect(heading).toHaveCSS('opacity', '0');
  await page.getByRole('button', { name: 'Pause' }).click();
  await expect(heading).toHaveCSS('opacity', '1');
  await page.getByRole('button', { name: 'Resume' }).click();
  await expect(heading).toHaveCSS('opacity', '0');
  await page.getByRole('button', { name: 'Skip scene' }).click();
  await expect(heading).toContainText('In orbit');
  await expect(heading).toHaveCSS('opacity', '1');
});

test('Mira Shoal keeps the crossing playable through a failed descent and missing storm art @webkit', async ({
  page,
}) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const fly = async (from = 'Landing sites') => {
    await button(from).click();
    await button('Fly to Frozen observatory').click();
    await button('Skip approach').click();
  };
  await pinQualityTier(page, 'low');
  await page.goto('/?browserHarness=1&startLevel=2&seed=1');
  await waitForScene(page, 'Game');
  await page.evaluate(() => window.__SPACE_EXPLORER_BROWSER_HARNESS__!.completeSector());
  await waitForScene(page, 'Passage');
  if (await button('Skip scene').isVisible()) await button('Skip scene').click();
  const flow = '**/regions/flow-2.webp*';
  const orbitState = await readPersistedRun(page);
  expect(orbitState?.level).toBe(2);
  // Hold the response until the game itself aborts the request.
  await page.route(flow, () => {});
  const pending = page.waitForRequest(flow);
  await fly();
  const stalled = await pending;
  await expect(button('Return to orbit')).toBeFocused({ timeout: 20000 });
  const cancelled = page.waitForEvent('requestfailed', (request) => request === stalled);
  await button('Return to orbit').click();
  await cancelled;
  await expect(button('Landing sites')).toBeEnabled();
  expect(await readPersistedRun(page)).toEqual(orbitState);
  await page.unroute(flow);
  let attempts = 0;
  await page.route(flow, (route) => {
    attempts++;
    return route.abort();
  });
  await fly();
  await expect(button('Try again')).toBeFocused();
  await expect(page.getByRole('dialog')).toContainText('Artwork could not be loaded');
  expect(attempts).toBe(3);
  await button('Return to orbit').click();
  await waitForScene(page, 'Passage');
  expect(await readPersistedRun(page)).toEqual(orbitState);
  await page.unroute(flow);
  let clouds = 0;
  await page.route('**/regions/cyclones.webp*', (route) => {
    clouds++;
    return route.abort();
  });
  await fly();
  await button('Skip landing').click();
  expect(clouds).toBe(3);
  await expect(button('Fly right')).toBeVisible();
  await button('Recall').click();
  await button('Skip departure').click();
  await expect(button('Landing sites')).toBeEnabled();
  expect((await snapshot(page)).activeScenes).toEqual(['Passage']);
  await button('Dock & refit').click();
  await button('Skip').click();
  await button('CONTINUE').click();
  await button('Land on Mira Shoal').waitFor();
  const before = await readPersistedRun(page);
  expect(before?.level).toBe(2);
  await page.route(flow, (route) => route.abort());
  await fly('Land on Mira Shoal');
  await button('Return to bay').click();
  await expect(button('Land on Mira Shoal')).toBeEnabled();
  expect((await snapshot(page)).activeScenes).toEqual(['PlanetIntermission']);
  expect(await readPersistedRun(page)).toEqual(before);
  expect(errors).toEqual([]);
});

test('a contact over a planet owns the tap, an out-and-back drag never lands', async ({
  page,
  assertNoBrowserErrors,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await orbit(page);
  await advance(page, 53);
  const label = page.locator('.crossing__label');
  await expect(label).toHaveText(/Ash runner/i);
  const tap = test.info().project.use.hasTouch
    ? page.touchscreen.tap.bind(page.touchscreen)
    : page.mouse.click.bind(page.mouse);
  await tap(306, 352);
  await expect(page.locator('.crossing__caption')).toHaveText(/Ash runner · Fly close to scan/i);
  await expect(page.locator('.crossing__hint')).not.toHaveText(/Fly close to scan/i);
  const box = (await label.boundingBox())!;
  await tap(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.move(300, 480);
  await page.mouse.down();
  await page.mouse.move(250, 480);
  await page.mouse.move(300, 480);
  await page.mouse.up();
  await expect(label).toBeVisible();
  await tap(300, 480);
  await waitForScene(page, 'Surface');
  await expect(page.locator('.approach__row')).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'Fly to Lava fields' })).toBeFocused();
  await page.keyboard.press('Escape');
  await waitForScene(page, 'Passage');
  await advance(page, 205);
  const portraits = (await snapshot(page)).objects.filter((o) => o.textureKey.includes('planet-portrait') && o.visible);
  expect(portraits.map((o) => o.textureKey)).toEqual(['planet-portrait-03']);
  assertNoBrowserErrors();
});

test('charted sites retain their numbers, selection and focus without claiming a survey', async ({
  page,
  assertNoBrowserErrors,
}) => {
  await page.addInitScript(() => localStorage.setItem('space-explorer.horizons.v1', '[0,0,32]'));
  await orbit(page);
  const sites = page.getByRole('button', { name: 'Landing sites', exact: true });
  await sites.focus();
  await page.keyboard.press('Escape');
  await expect(sites).toBeHidden();
  await page.keyboard.press('e');
  await expect(page.getByRole('button', { name: 'Resume' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(sites).toBeFocused();
  await page.keyboard.press('Enter');
  await waitForScene(page, 'Surface');
  const pins = page.locator('.approach__pin');
  await expect(pins).toHaveText(['01', '03']);
  await pins.last().click();
  await expect(pins.last()).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.approach__preview')).toHaveText('03 · Abandoned foundry');
  await expect(page.locator('.approach__options')).not.toContainText('✓');
  await expect(page.getByRole('button', { name: 'Fly to Abandoned foundry' })).toBeEnabled();
  await page.keyboard.press('Escape');
  await waitForScene(page, 'Passage');
  await expect(sites).toBeFocused();
  await advance(page, 350);
  const stay = page.getByRole('button', { name: 'Keep flying' });
  await expect(stay).toBeVisible();
  await stay.focus();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(stay).toBeFocused();
  await page.keyboard.press('r');
  await expect(page.getByRole('button', { name: 'Keep flying' })).toBeHidden();
  await page.keyboard.press('e');
  await expect(pins).toHaveCount(2);
  assertNoBrowserErrors();
});

test('Frontier wraps straight to Cinderreach and a third Daily leg ends without a bay', async ({
  page,
  assertNoBrowserErrors,
}) => {
  await page.goto('/?browserHarness=1&startLevel=14&seed=1');
  await waitForScene(page, 'Game');
  await page.evaluate(() =>
    window.__SPACE_EXPLORER_BROWSER_HARNESS__!.completeSector({ mode: 'frontier', seed: 1, leg: 11 })
  );
  await waitForScene(page, 'Passage');
  await expect(page.getByRole('button', { name: 'Landing sites' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Next sector' }).click();
  await expect(page.getByRole('heading', { name: 'Cinderreach' })).toBeVisible();
  await page.keyboard.press('Escape');
  await advance(page, 32);
  await expect(page.getByRole('button', { name: 'Resume' })).toBeVisible();
  await page.getByRole('button', { name: 'Skip', exact: true }).click();
  await waitForScene(page, 'Game');
  expect(await page.evaluate(() => window.__SPACE_EXPLORER_BROWSER_HARNESS__!.renderStats.combat()?.level)).toBe(3);
  await page.evaluate(() =>
    window.__SPACE_EXPLORER_BROWSER_HARNESS__!.completeSector({ mode: 'daily', seed: 1, leg: 3 })
  );
  await waitForScene(page, 'Passage');
  await page.getByRole('button', { name: 'Finish daily' }).click();
  await advance(page, 30);
  await waitForScene(page, 'Victory');
  assertNoBrowserErrors();
});
