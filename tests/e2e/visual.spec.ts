import { expect, openMenu, pinQualityTier, startNewRun, test } from './fixtures';

test('menu, pause and refit overlays retain their layout @desktop-only', async ({ page, assertNoBrowserErrors }) => {
  await pinQualityTier(page, 'low');
  await openMenu(page);
  // Hide only the game canvas. A Playwright mask would also paint over the controls above it.
  await page.addStyleTag({ content: '#game-root > canvas { visibility: hidden !important; }' });
  await expect(page.locator('#game-root > canvas')).toBeHidden();
  await page.evaluate(() => document.fonts.ready);
  const snapshot = (name: string) =>
    expect(page).toHaveScreenshot(`${name}.png`, {
      animations: 'disabled',
      maxDiffPixelRatio: 0.01,
    });

  await expect(page.getByRole('button', { name: 'NEW RUN' })).toBeVisible();
  await snapshot('menu');
  await startNewRun(page);
  await page.keyboard.press('Escape');
  const pause = page.getByRole('dialog', { name: 'Paused' });
  await expect(pause).toBeVisible();
  await snapshot('pause');
  await page.keyboard.press('Escape');
  await expect(pause).toBeHidden();

  const refit = (level: number) =>
    page.evaluate((n) => window.__SPACE_EXPLORER_BROWSER_HARNESS__!.showPlanetIntermission(n), level);
  await refit(2);
  const card = page.getByRole('dialog', { name: 'SPECIAL GUNS ONLINE' });
  await expect(card).toBeVisible();
  await snapshot('special-guns');
  await card.getByRole('button', { name: 'CONTINUE' }).click();
  await refit(3);
  await expect(page.getByRole('dialog', { name: 'CHOOSE YOUR SUPPORT SYSTEM' })).toBeVisible();
  await snapshot('system-pick');
  assertNoBrowserErrors();
});
