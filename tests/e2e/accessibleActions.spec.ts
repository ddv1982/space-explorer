import { expect, openMenu, pressControl, snapshot, startNewRun, test, waitForScene, type Page } from './fixtures';

async function activateNamedAction(page: Page, name: string): Promise<void> {
  await pressControl(page.getByRole('button', { name, exact: true }));
}

test('menu and pause are native, named HTML controls with no second painted UI', async ({
  page,
  assertNoBrowserErrors,
}) => {
  test.setTimeout(120_000);
  await openMenu(page);

  await expect(page.locator('#game-root canvas')).toHaveAttribute('aria-hidden', 'true');
  await expect(page.getByRole('heading', { name: 'SPACE EXPLORER' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'NEW RUN', exact: true })).toBeEnabled();
  await expect(page.getByRole('button', { name: /Saved flights/i })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Delete SLOT 1' })).toHaveCount(0);

  await pressControl(page.getByRole('button', { name: 'SETTINGS', exact: true }));
  const sheet = page.getByRole('dialog', { name: 'SETTINGS' });
  await expect(sheet).toBeVisible();
  const difficultyLow = page.getByRole('group', { name: 'Difficulty' }).getByRole('button', { name: 'EXPLORER' });
  await pressControl(difficultyLow);
  await expect(difficultyLow).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText('Difficulty set to EXPLORER.')).toHaveAttribute('aria-live', 'polite');

  // Sliders answer both the keyboard and a pointer on their track.
  const volume = page.getByRole('slider', { name: 'MUSIC VOLUME' });
  const before = Number(await volume.inputValue());
  await pressControl(volume, 'ArrowLeft');
  await expect(volume).toHaveValue(String(before - 1));
  await expect(volume).toHaveAttribute('aria-valuetext', `${before - 1}%`);
  await page.keyboard.press('ArrowUp');
  await expect(sheet.getByRole('group', { name: 'Story' }).getByRole('button', { name: 'FULL' })).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(volume).toBeFocused();
  await expect(volume).toHaveValue(String(before - 1));
  await page.keyboard.press('d');
  await expect(sheet.getByRole('slider', { name: 'SFX VOLUME' })).toBeFocused();
  await page.keyboard.press('a');
  await expect(volume).toBeFocused();
  const track = await volume.boundingBox();
  await page.mouse.click((track?.x ?? 0) + 2, (track?.y ?? 0) + (track?.height ?? 0) / 2);
  await expect(volume).toHaveValue('0');

  // Escape reaches the game through a focused control and closes the sheet.
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();

  await pressControl(page.getByRole('button', { name: 'NEW RUN', exact: true }));
  const skip = page.getByRole('button', { name: 'Skip intro' });
  await expect(skip).toBeVisible();
  const cinema = await page
    .locator('.crossing__action:visible')
    .evaluateAll((buttons) => buttons.map((b) => [b.clientWidth, b.clientHeight]));
  expect(cinema).toHaveLength(2);
  expect(cinema[0]).toEqual(cinema[1]);
  await expect(skip.locator('kbd')).toHaveText('Enter');
  await expect(skip.locator('kbd')).toBeVisible();
  await pressControl(page.getByRole('button', { name: 'Pause', exact: true }));
  await expect(page.getByRole('button', { name: 'Resume', exact: true })).toBeFocused();
  await pressControl(skip);
  await waitForScene(page, 'Game');
  expect((await snapshot(page)).audioPauseReasons).toEqual([]);

  const mobile = test.info().project.name.includes('mobile');
  if (mobile) {
    const viewport = page.viewportSize();
    await page.touchscreen.tap((viewport?.width ?? 844) - 44, 106);
  } else {
    await page.keyboard.down('Escape');
  }
  try {
    await expect(page.getByRole('dialog', { name: 'Paused' })).toBeVisible();
  } finally {
    if (!mobile) await page.keyboard.up('Escape');
  }
  const checkpoints = page.getByRole('tab', { name: 'CHECKPOINTS' });
  const settings = page.getByRole('tab', { name: 'SETTINGS' });
  await expect(checkpoints).toHaveAttribute('aria-selected', 'true');
  if (!mobile) {
    await expect(checkpoints).toBeFocused();
    await expect(checkpoints).toHaveCSS('outline-style', 'none');
    await expect(checkpoints).toHaveCSS('background-image', /linear-gradient/);
  }
  await expect(page.getByRole('button', { name: 'Save to SLOT 1' })).toBeEnabled();
  await expect(page.getByRole('button', { name: 'Load SLOT 1' })).toHaveCount(0);

  await pressControl(settings);
  await expect(settings).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('button', { name: 'Save to SLOT 1' })).toHaveCount(0);
  await expect(
    page.getByRole('group', { name: 'Difficulty' }).getByRole('button', { name: 'EXPLORER' })
  ).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText('Quality applies after restart.')).toBeVisible();
  const pauseVolume = page.getByRole('slider', { name: 'MUSIC VOLUME' });
  await pressControl(pauseVolume, 'ArrowRight');
  await page.keyboard.press('s');
  await expect(page.getByRole('slider', { name: mobile ? 'VOICE VOLUME' : 'ENVIRONMENT' })).toBeFocused();
  await page.keyboard.press('w');
  await expect(pauseVolume).toBeFocused();
  await expect(pauseVolume).toHaveValue('1');
  expect((await snapshot(page)).physicsPaused).toBe(true);

  await pressControl(page.getByRole('button', { name: 'RESUME', exact: true }));
  await expect(page.getByRole('dialog', { name: 'Paused' })).toBeHidden();
  await expect.poll(async () => (await snapshot(page)).physicsPaused).toBe(false);

  assertNoBrowserErrors();
});

test('announces intermission and terminal summaries with semantic continuation', async ({
  page,
  assertNoBrowserErrors,
}) => {
  await openMenu(page);

  await page.evaluate(async () => {
    const harness = window.__SPACE_EXPLORER_BROWSER_HARNESS__;
    if (!harness) throw new Error('Browser harness is not installed');
    await harness.showPlanetIntermission(1);
  });
  await waitForScene(page, 'PlanetIntermission');
  const intermission = page.getByRole('region', { name: 'Planet intermission' });
  await expect(intermission.getByRole('status')).toContainText('Level 1 complete');
  await expect(
    intermission.getByRole('button', { name: 'Continue to Mira Shoal Tideglass Shallows', exact: true })
  ).toBeEnabled();
  await expect(intermission.getByRole('button', { name: 'Buy HULL ARMOR', exact: true })).toBeEnabled();
  await expect(intermission.getByRole('button', { name: 'Buy FIRE RATE', exact: true })).toBeDisabled();
  // Only the controls take the pointer: a tap on the header text falls through to the canvas.
  await expect(intermission.getByRole('heading')).toHaveCSS('pointer-events', 'none');

  await page.evaluate(async () => {
    const harness = window.__SPACE_EXPLORER_BROWSER_HARNESS__;
    if (!harness) throw new Error('Browser harness is not installed');
    await harness.route('Victory');
  });
  await waitForScene(page, 'Victory');
  await expect(page.getByRole('region', { name: 'Mission complete' }).getByRole('status')).toContainText('Final score');
  await activateNamedAction(page, 'Continue to command deck');
  await waitForScene(page, 'Menu');

  await page.evaluate(async () => {
    const harness = window.__SPACE_EXPLORER_BROWSER_HARNESS__;
    if (!harness) throw new Error('Browser harness is not installed');
    await harness.route('GameOver');
  });
  await waitForScene(page, 'GameOver');
  await expect(page.getByRole('region', { name: 'Game over' }).getByRole('status')).toContainText('Reached level');
  await activateNamedAction(page, 'MENU');
  await waitForScene(page, 'Menu');

  assertNoBrowserErrors();
});

async function readPersistedRun(page: Page) {
  return page.evaluate(() => {
    const recorder = window.__SPACE_EXPLORER_BROWSER_HARNESS__?.gameFeel;
    if (!recorder) throw new Error('Missing recorder');
    const recording = recorder.start({
      scenario: 'intermission native keyboard ownership',
      source: 'automation',
      buildSha: 'test',
      deviceLabel: 'browser',
      maxFrames: 2,
    });
    recorder.stop();
    return recording?.environment?.startingPersistedPlayerState;
  });
}

async function flushKeyboardQueue(page: Page): Promise<void> {
  await page.evaluate(
    () => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
  );
}

test('native intermission buttons purchase only their named upgrade and continue once', async ({
  page,
  assertNoBrowserErrors,
}) => {
  await openMenu(page);
  await startNewRun(page);
  await page.evaluate(async () => window.__SPACE_EXPLORER_BROWSER_HARNESS__?.showPlanetIntermission(1));
  await waitForScene(page, 'PlanetIntermission');
  expect(await readPersistedRun(page)).toMatchObject({
    level: 1,
    score: 8000,
    upgrades: { hp: 0, damage: 0, fireRate: 0 },
  });

  await activateNamedAction(page, 'Buy WEAPONS');
  await flushKeyboardQueue(page);
  expect(await readPersistedRun(page)).toMatchObject({
    level: 1,
    score: 8000,
    creditsSpent: 800,
    upgrades: { hp: 0, damage: 1, fireRate: 0 },
  });
  const armor = page.getByRole('button', { name: 'Buy HULL ARMOR', exact: true });
  await armor.focus();
  await page.keyboard.press('ArrowUp');
  await expect(page.locator('button:focus')).toHaveAccessibleName(/Flight log|Tune drive/i);
  await armor.focus();
  await page.keyboard.press('Tab');
  await expect(
    page.getByRole('button', { name: 'Continue to Mira Shoal Tideglass Shallows', exact: true })
  ).toBeFocused();
  await armor.focus();
  await page.keyboard.press('Space');
  await flushKeyboardQueue(page);
  expect(await readPersistedRun(page)).toMatchObject({
    level: 1,
    score: 8000,
    creditsSpent: 1300,
    upgrades: { hp: 1, damage: 1, fireRate: 0 },
  });

  await activateNamedAction(page, 'Continue to Mira Shoal Tideglass Shallows');
  await waitForScene(page, 'Game');
  await flushKeyboardQueue(page);
  expect(await readPersistedRun(page)).toMatchObject({
    level: 2,
    score: 8000,
    creditsSpent: 1300,
    upgrades: { hp: 1, damage: 1, fireRate: 0 },
  });
  await expect(page.getByRole('region', { name: 'Planet intermission' })).toHaveCount(0);
  assertNoBrowserErrors();
});

test('checkpoint replacement and deletion require fresh confirmation after resume', async ({
  page,
  assertNoBrowserErrors,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/?browserHarness=1&startLevel=1&seed=18');
  await waitForScene(page, 'Game');
  // Phaser registers the pause hit area on the first input update after scene creation.
  await expect.poll(async () => (await snapshot(page)).levelProgress ?? 0).toBeGreaterThan(0);
  const pause = async () => {
    await page.mouse.click(276, 106);
    await expect(page.getByRole('dialog', { name: 'Paused' })).toBeVisible();
  };
  const button = (name: RegExp) => page.getByRole('button', { name });
  const checkpoint = button(/^SLOT 1, Aurora Threshold/);
  const saved = () => page.evaluate(() => localStorage.getItem('space-explorer.saveSlot.v2.slot-1'));
  // The slot replays the sector from the beginning. Damage from the
  // abandoned attempt must not follow the player into the opening wave.
  const { beforeHp, afterHp } = await page.evaluate(() =>
    window.__SPACE_EXPLORER_BROWSER_HARNESS__!.probeAcceptedPlayerDamage(1)
  );
  expect(afterHp).toBeLessThan(beforeHp);
  await expect.poll(async () => (await snapshot(page)).physicsPaused).toBe(false);
  await pause();
  await pressControl(button(/^Save to SLOT 1/));
  const original = await saved();
  expect(JSON.parse(original!).record.playerState.currentHp).toBe(beforeHp);
  await expect(checkpoint).toBeInViewport({ ratio: 1 });
  await pressControl(checkpoint);
  await pressControl(button(/^replace$/i));
  expect(await saved()).toBe(original);
  await pressControl(button(/^cancel$/i));
  await pressControl(button(/^delete$/i));
  await pressControl(button(/^resume$/i));
  await pause();
  await pressControl(checkpoint);
  await pressControl(button(/^delete$/i));
  expect(await saved()).toBe(original);
  await pressControl(button(/^delete slot 1$/i));
  await expect(button(/^Save to SLOT 1/)).toBeEnabled();
  expect((await snapshot(page)).physicsPaused).toBe(true);
  assertNoBrowserErrors();
});

test('keyboard flight from the deck to a charted landing and back @desktop-only', async ({
  page,
  assertNoBrowserErrors,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem('space-explorer.horizons.v1', '[48]');
    localStorage.setItem('space-explorer.letters.v1', '[1]');
  });
  await openMenu(page);
  const press = (key: string) => page.keyboard.press(key);
  const button = (name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
  await expect(button('NEW RUN')).toBeFocused();
  await press('ArrowRight');
  await press('Enter');
  await expect(button('PILOT')).toBeFocused();
  await press('d');
  await expect(button('VETERAN')).toBeFocused();
  await expect(button('PILOT')).toHaveAttribute('aria-pressed', 'true');
  await press('Escape');
  await expect(button('SETTINGS')).toBeFocused();
  await press('ArrowRight');
  await press('ArrowRight');
  await press('Enter');
  await expect(button('Lumen Gate')).toBeFocused();
  await press('ArrowRight');
  await expect(button(/Mira Shoal locked/i)).toHaveAttribute('aria-pressed', 'true');
  await press('ArrowLeft');
  await press('Tab');
  await expect(button('Land on Lumen Gate')).toBeFocused();
  await press('Enter');
  await expect(button(/Fly to Waterfall coast/i)).toBeVisible();
  await expect(button(/Waterfall coast.*Calm approach/i)).toBeFocused();
  await press('ArrowDown');
  await expect(button(/Tidal fjords.*Aurora rain/i)).toBeFocused();
  await press('s');
  await press('ArrowDown');
  await expect(button(/Fly to Crystal beach/i)).toBeFocused();
  await press('d');
  await expect(button('Back')).toBeFocused();
  await press('ArrowUp');
  await expect(button(/Crystal beach.*Remote outpost/i)).toBeFocused();
  await press('w');
  await press('Tab');
  await expect(button(/Fly to Tidal fjords/i)).toBeFocused();
  await button('Select Waterfall coast').click();
  await press('d');
  await expect(button(/Tidal fjords.*Aurora rain/i)).toBeFocused();
  await press('Escape');
  await expect(button('Lumen Gate')).toBeFocused();
  await page.setViewportSize({ width: 844, height: 390 });
  await press('Tab');
  await press('Tab');
  await expect(button('Journal')).toBeFocused();
  await press('Enter');
  const book = page.getByRole('dialog', { name: 'Explorer’s Journal' });
  await expect(book.locator('.folio__stars')).toBeInViewport({ ratio: 0.99 });
  await press('Tab');
  await expect(book.getByRole('button', { name: /View sight.*tide bell/i })).toBeFocused();
  await press('Enter');
  await expect(book.getByRole('button', { name: /tide bell/i })).toBeFocused();
  await press('Tab');
  await expect(book.getByRole('button', { name: 'Back to Memories' })).toBeFocused();
  await press('Enter');
  await expect(book.getByRole('button', { name: /View sight.*tide bell/i })).toBeFocused();
  await press('Escape');
  await expect(button('Journal')).toBeFocused();
  await press('Escape');
  await expect(button('Planetary Atlas')).toBeFocused();
  assertNoBrowserErrors();
});

test('responsive previews follow the focused column across rows and resize @desktop-only', async ({
  page,
  assertNoBrowserErrors,
}) => {
  await openMenu(page);
  const press = (key: string) => page.keyboard.press(key);
  const focused = async (name: RegExp) => {
    const button = page.getByRole('button', { name });
    await expect(button).toBeFocused();
    await expect(button).toHaveAttribute('aria-pressed', 'true');
  };
  await page.getByRole('button', { name: 'Fleet hangar' }).press('Enter');
  await press('ArrowDown');
  await focused(/^Falcon/i);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect
    .poll(() =>
      page.locator('.fleet__list').evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length)
    )
    .toBe(3);
  await press('ArrowDown');
  await focused(/^Kestrel-R/i);
  await press('ArrowRight');
  await press('ArrowRight');
  await focused(/^Tempest/i);
  await expect(page.locator('.fleet__stage')).toHaveAttribute('data-hull', 'tempest');
  await press('Escape');
  await expect(page.getByRole('button', { name: 'Fleet hangar' })).toBeFocused();
  await page.getByRole('button', { name: 'Planetary Atlas' }).press('Enter');
  await focused(/^Lumen Gate/i);
  await press('s');
  await focused(/^Umbral Rook/i);
  await press('a');
  await focused(/^Umbral Rook/i);
  await press('d');
  await press('w');
  await focused(/^Mira Shoal/i);
  await expect(page.getByRole('heading', { name: 'Mira Shoal' })).toBeVisible();
  assertNoBrowserErrors();
});

test('volume navigation reaches every row above the fixed Done button @desktop-only', async ({
  page,
  assertNoBrowserErrors,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await openMenu(page);
  await page.getByRole('button', { name: 'SETTINGS', exact: true }).press('Enter');
  const sliders = page.getByRole('slider');
  await sliders.first().focus();
  for (let i = 1; i < 5; i++) {
    await page.keyboard.press('ArrowDown');
    await expect(sliders.nth(i)).toBeFocused();
    await expect(sliders.nth(i)).toBeInViewport();
  }
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('button', { name: 'DONE' })).toBeFocused();
  assertNoBrowserErrors();
});
