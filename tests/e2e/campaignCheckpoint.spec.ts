import { expect, openMenu, pinQualityTier, readPersistedRun, test, waitForScene, type Page } from './fixtures';
import { SECTOR_PATHS } from '../../src/config/flightPaths';

async function resume(page: Page, stage: 'Escape' | 'Orbit' | 'Refit' | 'Game') {
  await openMenu(page);
  const launch = page.getByRole('button', { name: /^Continue AUTOSAVE/ });
  if (stage !== 'Game') await expect(launch).toHaveAccessibleName(new RegExp(stage));
  await launch.click();
  await waitForScene(page, stage === 'Game' ? 'Game' : stage === 'Refit' ? 'PlanetIntermission' : 'Passage');
}

test('orbit keeps the split convoy outcome and regional landing sites on cold Continue @desktop-only @webkit', async ({
  page,
}) => {
  await pinQualityTier(page, 'low');
  await page.addInitScript(() => {
    localStorage.setItem(
      'space-explorer.saveSlot.v2.autosave',
      JSON.stringify({
        version: 2,
        id: 'autosave',
        deleted: false,
        record: {
          version: 1,
          id: 'autosave',
          savedAt: '2026-01-01T00:00:00Z',
          playerState: { level: 6, runSeed: 7, upgrades: {}, ferry: 'searching', pattern: 'edge' },
        },
      })
    );
    localStorage.setItem('space-explorer.regional.v1', '[0,0,0,0,0,3]');
  });
  await resume(page, 'Game');
  await page.evaluate(() => window.__SPACE_EXPLORER_BROWSER_HARNESS__!.completeSector());
  await waitForScene(page, 'Passage');
  const resolved = await readPersistedRun(page);
  expect(resolved?.ferry).toBe('missing');
  await openMenu(page);
  await page.getByRole('button', { name: /Saved flights/i }).click();
  await page.getByRole('button', { name: /^AUTOSAVE,/ }).click();
  await expect.soft(page.locator('.checkpoint__detail')).not.toContainText('Restarts sector');
  const requests: string[] = [];
  page.on('request', (request) => requests.push(new URL(request.url()).pathname));
  await page.getByRole('button', { name: 'Load', exact: true }).click();
  await waitForScene(page, 'Passage');
  expect.soft(await readPersistedRun(page)).toEqual(resolved);
  expect.soft(requests).toContain(`/assets/planets/weather-${SECTOR_PATHS[5].weather.field}.webp`);
  await expect(page.locator('.crossing__beacon')).toBeVisible();
});

test('the last crossing banks the escape bonus once and retires the campaign @desktop-only @webkit', async ({
  page,
  assertNoBrowserErrors,
}) => {
  test.setTimeout(90000);
  await pinQualityTier(page, 'low');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/?browserHarness=1&startLevel=14&seed=7');
  await waitForScene(page, 'Game');
  await page.evaluate(() => window.__SPACE_EXPLORER_BROWSER_HARNESS__!.completeSector());
  await waitForScene(page, 'Passage');
  await resume(page, 'Escape');
  await expect(page.getByRole('button', { name: 'Skip escape' })).toBeVisible();
  const before = await readPersistedRun(page);
  await page.evaluate(() => window.__SPACE_EXPLORER_BROWSER_HARNESS__!.advancePassage(122));
  const banked = await readPersistedRun(page);
  // The stationary centre lane clears the middle two sails at 1280 × 720.
  expect(banked?.score).toBe(before!.score + 500);
  await resume(page, 'Orbit');
  await expect(page.getByRole('button', { name: 'Skip escape' })).toHaveCount(0);
  expect(await readPersistedRun(page)).toEqual(banked);
  await page.getByRole('button', { name: 'Finish crossing' }).click();
  await waitForScene(page, 'Epilogue');
  // The first line waits for the film.
  await expect(page.locator('.end-title h1')).not.toBeEmpty({ timeout: 30000 });
  await openMenu(page);
  await expect(page.getByRole('button', { name: /^Continue AUTOSAVE/ })).toHaveCount(0);
  assertNoBrowserErrors();
});

test('a lost landing resumes in Mira orbit, then in refit and finally the next fight @webkit', async ({ page }) => {
  test.setTimeout(120000);
  await pinQualityTier(page, 'low');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await page.goto('/?browserHarness=1&startLevel=2&seed=1');
  await waitForScene(page, 'Game');
  await page.evaluate(() => window.__SPACE_EXPLORER_BROWSER_HARNESS__!.completeSector());
  await waitForScene(page, 'Passage');
  if (await button('Skip scene').isVisible()) await button('Skip scene').click();
  const before = await readPersistedRun(page);
  const flow = '**/regions/flow-2.webp*';
  await page.route(flow, (request) => request.abort());
  await button('Landing sites').click();
  await button('Fly to Frozen observatory').click();
  await button('Try again').waitFor();
  await page.unroute(flow);
  await resume(page, 'Orbit');
  expect(await readPersistedRun(page)).toEqual(before);
  await button('Landing sites').click();
  await button('Fly to Frozen observatory').click();
  await button('Recall').click();
  await button('Landing sites').waitFor();
  const returned = await readPersistedRun(page);
  await resume(page, 'Orbit');
  expect(await readPersistedRun(page)).toEqual(returned);
  await button('Dock & refit').click();
  await button('CONTINUE').waitFor();
  await resume(page, 'Refit');
  await button('CONTINUE').click();
  await button('Land on Mira Shoal').click();
  await button('Back').click();
  await button('Land on Mira Shoal').waitFor();
  await resume(page, 'Refit');
  expect(await readPersistedRun(page)).toEqual(returned);
  await button('CONTINUE').click();
  await page.getByRole('button', { name: /^Continue to / }).click();
  await waitForScene(page, 'Game');
  await resume(page, 'Game');
  expect((await readPersistedRun(page))?.level).toBe(3);
  expect(errors).toEqual([]);
});

test('refit purchases survive reload, rejected writes and stale tabs @desktop-only @webkit', async ({
  page,
  context,
  assertNoBrowserErrors,
}) => {
  test.setTimeout(120000);
  await pinQualityTier(page, 'low');
  await page.goto('/?browserHarness=1&startLevel=1&seed=7');
  await waitForScene(page, 'Game');
  await page.evaluate(() => window.__SPACE_EXPLORER_BROWSER_HARNESS__!.showPlanetIntermission(1));
  await page.getByRole('button', { name: 'Buy WEAPONS' }).click();
  const purchased = await readPersistedRun(page);
  expect(purchased).toMatchObject({ score: 8000, creditsSpent: 800, upgrades: { damage: 1 } });
  await page.evaluate(() => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key.startsWith('space-explorer.crossing.')) throw new DOMException('Full', 'QuotaExceededError');
      write.call(this, key, value);
    };
  });
  await page.getByRole('button', { name: 'Buy HULL ARMOR' }).click();
  await expect(page.getByRole('alert')).toContainText('Autosave failed');
  expect((await readPersistedRun(page))?.creditsSpent).toBe(1300);
  await resume(page, 'Refit');
  expect(await readPersistedRun(page)).toEqual(purchased);
  const peer = await context.newPage();
  await resume(peer, 'Refit');
  await peer.getByRole('button', { name: 'Buy HULL ARMOR' }).click();
  await page.getByRole('button', { name: 'Tune drive' }).click();
  await page.getByRole('button', { name: 'HOT LAUNCH' }).click();
  await expect(page.getByRole('alert')).toContainText('another tab');
  await peer.close();
  await resume(page, 'Refit');
  expect(await readPersistedRun(page)).toMatchObject({
    score: 8000,
    creditsSpent: 1300,
    upgrades: { damage: 1, hp: 1 },
  });
  await page.getByRole('button', { name: 'Tune drive' }).click();
  await expect(page.getByRole('button', { name: 'STANDARD' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'HOT LAUNCH' }).click();
  await resume(page, 'Refit');
  await page.getByRole('button', { name: 'Hot launch', pressed: true }).click();
  await expect(page.getByRole('button', { name: 'HOT LAUNCH', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'STANDARD' }).click();
  await page.getByRole('button', { name: /^Land on / }).click();
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await page.getByRole('button', { name: /^Continue to / }).click();
  await waitForScene(page, 'Game');
  expect((await readPersistedRun(page))?.hotLaunch).toBeFalsy();
  assertNoBrowserErrors();
});
