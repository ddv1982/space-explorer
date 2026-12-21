import {
  expect,
  openMenu,
  pinQualityTier,
  pressControl,
  snapshot,
  startNewRun,
  test,
  waitForScene,
  type Page,
} from './fixtures';

test.skip(({ isMobile }) => !isMobile, 'hardware keyboard behavior requires a touch device project');

async function flightKeys(page: Page) {
  return (await snapshot(page)).objects
    .filter((o) => o.textureKey === 'control-keys' && o.visible && /^(pause|swap)/.test(o.frameName ?? ''))
    .map((o) => o.frameName);
}

test('swaps to keyboard hints once a hardware keyboard is used @mobile-only', async ({
  page,
  assertNoBrowserErrors,
}) => {
  await openMenu(page);
  await startNewRun(page);

  const before = await snapshot(page);
  expect(before.texts.some((item) => item.text === 'Drag anywhere to fly')).toBe(true);
  expect(await flightKeys(page)).toEqual(['pause']);
  const signature = page.getByRole('button', { name: 'Activate Starburst' });
  await expect(signature).toHaveAttribute('aria-keyshortcuts', 'E');
  await expect(signature).toHaveAccessibleDescription('READY');
  await expect(signature.locator('strong')).toContainText('★');
  await expect(signature.locator('kbd')).toBeHidden();

  await page.keyboard.press('ArrowLeft');

  await expect
    .poll(async () => (await snapshot(page)).texts.some((item) => item.text === 'WASD / Arrows to Move'))
    .toBe(true);
  expect((await snapshot(page)).texts.some((item) => item.text === 'Drag anywhere to fly')).toBe(false);
  await expect(signature.locator('kbd')).toBeVisible();
  await page.touchscreen.tap(175, 520);
  expect(await flightKeys(page)).toEqual(['pauseEsc']);
  await expect(signature.locator('kbd')).toBeVisible();
  await page.keyboard.press('e');
  await expect(signature).toBeDisabled();

  assertNoBrowserErrors();
});

test('a first Escape consumed by Pause also reveals the refit tutorial shortcut @mobile-only', async ({
  page,
  assertNoBrowserErrors,
}) => {
  await page.goto('/?browserHarness=1&seed=1&startLevel=2');
  await waitForScene(page, 'Game');
  await expect.poll(() => flightKeys(page)).toEqual(['pause']);
  await page.touchscreen.tap(346, 106);
  const guide = page.locator('.pause__hint');
  await expect(guide).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(guide).toBeHidden();
  await expect.poll(() => flightKeys(page)).toEqual(['pauseEsc']);
  await page.evaluate(() => window.__SPACE_EXPLORER_BROWSER_HARNESS__!.showPlanetIntermission(2));
  const card = page.getByRole('dialog', { name: 'SPECIAL GUNS ONLINE' });
  await expect(card).toContainText('Press Q');
  await expect(card).not.toContainText('Tap the swap key');
  assertNoBrowserErrors();
});

test('a consumed resume key reveals shortcuts without conflating Swap with the hull signature @mobile-only', async ({
  page,
  assertNoBrowserErrors,
}) => {
  await pinQualityTier(page, 'low');
  await page.goto('/?browserHarness=1&startLevel=3&hull=spectre&seed=1');
  await waitForScene(page, 'Game');
  await expect.poll(() => flightKeys(page)).toEqual(['pause', 'swap']);
  const intro = (await snapshot(page)).texts.filter((item) => item.shown).map((item) => item.text);
  expect(intro).toContain('Tap ★ / Phase cloak');
  expect(intro).toContain('Tap ⇄ / Swap guns');
  await page.touchscreen.tap(346, 106);
  const guide = page.locator('.pause__hint');
  await expect(guide).toBeVisible();
  await expect(guide).toContainText('★ Phase cloak');
  await expect(guide.locator('kbd:visible')).toHaveCount(0);
  await page.keyboard.down('Escape');
  await expect.poll(() => flightKeys(page)).toEqual(['pauseEsc', 'swapQ']);
  await page.keyboard.down('Escape');
  await page.keyboard.up('Escape');
  const ability = page.getByRole('button', { name: 'Activate Phase cloak' });
  await page.keyboard.press('q');
  await expect.poll(async () => (await snapshot(page)).gun?.id).toBe('lance');
  await expect(ability).toHaveAccessibleDescription('READY');
  await ability.tap();
  await expect(ability).toBeDisabled();
  await expect(ability).toHaveAccessibleDescription(/^\d+s$/);
  expect((await snapshot(page)).gun?.id).toBe('lance');
  expect(await flightKeys(page)).toEqual(['pauseEsc', 'swapDrainQ']);
  assertNoBrowserErrors();
});

test('surface shortcuts stay inside their actions across idle, rotation, Photo and recall @mobile-only', async ({
  page,
  assertNoBrowserErrors,
}) => {
  test.setTimeout(120_000);
  await pinQualityTier(page, 'low');
  await page.addInitScript(() => localStorage.setItem('space-explorer.homecoming.v1', 'true'));
  await page.goto('/?browserHarness=1&spectra=1');
  await waitForScene(page, 'Menu');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await button('Planetary Atlas').tap();
  await button('Lumen Gate').tap();
  await button('Land on Lumen Gate').tap();
  await page.getByRole('button', { name: /Fly to / }).tap();
  await button('Skip approach').tap();
  await button('Skip landing').tap();
  const toolbar = page.locator('.field__actions');
  await expect(toolbar).toBeVisible();
  await expect(toolbar.locator('kbd:visible')).toHaveCount(0);
  const boxes = () =>
    toolbar.locator('button').evaluateAll((buttons) => buttons.map((el) => el.getBoundingClientRect().toJSON()));
  const before = await boxes();
  await page.keyboard.press('Shift');
  expect(await boxes()).toEqual(before);
  for (const [name, code] of [
    ['Change local time', 'T'],
    ['Photo', 'P'],
    ['Pause', 'Escape'],
    ['Recall', 'R'],
  ]) {
    await expect(button(name)).toHaveAttribute('aria-keyshortcuts', code);
    await expect(button(name).locator('kbd')).toHaveAttribute('aria-hidden', 'true');
  }
  for (const [width, height] of [
    [320, 568],
    [480, 320],
    [568, 320],
    [844, 390],
    [840, 680],
    [841, 680],
    [999, 680],
    [1000, 680],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height });
    await expect(toolbar.locator('kbd:visible')).toHaveText(['T', 'P', 'Esc', 'R']);
    const errors = await toolbar.evaluate((bar) => {
      const failures: string[] = [];
      for (const hour of [6, 12, 18, 0]) {
        window.spectraSurface!.place(hour);
        for (const el of bar.querySelectorAll('button')) {
          const b = el.getBoundingClientRect();
          const k = el.querySelector('kbd')!.getBoundingClientRect();
          const hit = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
          if (
            !el.contains(hit) ||
            b.width < 44 ||
            b.height < 44 ||
            el.scrollWidth > el.clientWidth ||
            k.left < b.left ||
            k.right > b.right ||
            k.top < b.top ||
            k.bottom > b.bottom
          )
            failures.push(el.textContent ?? '');
        }
      }
      return failures;
    });
    expect(errors, `${width} x ${height}`).toEqual([]);
  }
  await page.evaluate(() => window.spectraSurface!.advance(245));
  await expect(page.locator('.field__hud')).toHaveAttribute('data-idle', '');
  await page.keyboard.press('p');
  const photo = page.getByRole('dialog', { name: 'Photo mode' });
  await expect(photo).toBeVisible();
  await expect(button('Back')).toHaveAttribute('aria-keyshortcuts', 'Escape');
  await page.keyboard.press('Escape');
  await expect(photo).toBeHidden();
  await pressControl(button('Photo'), 'Space');
  await expect(photo).toBeVisible();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(button('Resume')).toBeVisible();
  await button('Resume').tap();
  await expect(toolbar.locator('kbd:visible')).toHaveCount(4);
  await page.keyboard.press('r');
  await expect(button('Skip departure')).toBeVisible();
  await page.keyboard.press('p');
  await expect(button('Resume').locator('kbd')).toHaveText('Esc');
  await expect(photo).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(button('Pause').locator('kbd')).toHaveText('Esc');
  assertNoBrowserErrors();
});
