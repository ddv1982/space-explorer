import { flightX } from '../../src/utils/flightFrame';
import { getShipHull } from '../../src/config/shipHulls';
import { getSystemResonance, type SupportSystemId } from '../../src/config/shipSystems';
import { expect, openMenu, pinQualityTier, snapshot, startNewRun, test, waitForScene, type Page } from './fixtures';

test('the deck keeps locked hulls out of launch and swaps the hero for unlocked hulls', async ({
  page,
  assertNoBrowserErrors,
}) => {
  test.setTimeout(120_000);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await openMenu(page);
  const open = page.getByRole('button', { name: 'Fleet hangar' });
  await open.press('Enter');
  const selector = page.getByRole('group', { name: 'Ship hull' });
  const active = selector.getByRole('button', { name: 'VANGUARD' });
  await expect(active).toBeFocused();
  await expect(active).toHaveCSS('text-decoration-line', 'none');
  await selector.getByRole('button', { name: /BASTION/ }).press('Enter');
  await expect(page.getByRole('dialog', { name: 'Fleet hangar' }).getByRole('status')).toContainText('Frontier Wave 8');
  await expect(page.getByRole('button', { name: 'Locked', exact: true })).toBeDisabled();
  const portrait = page.locator('.fleet__stage img');
  await expect(portrait).toHaveAttribute('src', /hangar-bastion\.webp$/);
  await expect
    .poll(() => portrait.evaluate((image: HTMLImageElement) => image.naturalHeight))
    .toBeGreaterThanOrEqual(512);
  await page.evaluate(() =>
    localStorage.setItem(
      'space-explorer.hulls.v1',
      JSON.stringify({ selected: 'vanguard', kestrel: true, bastion: true })
    )
  );
  await page.reload();
  await waitForScene(page, 'Menu');
  for (const id of ['kestrel', 'bastion'] as const) {
    const hull = getShipHull(id);
    await open.click();
    await selector.getByRole('button', { name: hull.name, exact: true }).click();
    await page.getByRole('button', { name: 'Select ship' }).click();
    await expect.poll(async () => (await snapshot(page)).objects.some((o) => o.textureKey === 'deck-' + id)).toBe(true);
    await expect(open).toContainText(hull.name);
  }
  await page.reload();
  await waitForScene(page, 'Menu');
  await expect(open).toContainText('BASTION');
  await page.getByRole('button', { name: 'NEW RUN', exact: true }).click();
  await waitForScene(page, 'Prologue');
  // The opening flies the chosen hull in its own 3D canvas, or holds a still where there is no graphics chip.
  await expect(page.locator('.film[data-playing] canvas, .film[style*="opening.webp"]')).toBeVisible();
  await page.getByRole('button', { name: 'Skip intro' }).click();
  await waitForScene(page, 'Game');
  await expect
    .poll(async () => (await snapshot(page)).objects.some((o) => o.textureKey === 'bastion-ship' && o.hasBody))
    .toBe(true);
  await page.evaluate(() => window.__SPACE_EXPLORER_BROWSER_HARNESS__!.showPlanetIntermission(1));
  await waitForScene(page, 'PlanetIntermission');
  await open.click();
  await selector.getByRole('button', { name: 'KESTREL-R', exact: true }).click();
  await page.getByRole('button', { name: 'Prepare ship' }).click();
  await expect
    .poll(async () => (await snapshot(page)).objects.some((o) => o.textureKey === 'passage-kestrel'))
    .toBe(true);
  await page.getByRole('button', { name: /Continue to/ }).click();
  await expect(page.getByText('KESTREL-R / UNDOCKING')).toBeVisible();
  await page.getByRole('button', { name: 'Skip undocking' }).click();
  await waitForScene(page, 'Game');
  expect((await snapshot(page)).objects.some((o) => o.textureKey === 'kestrel-ship' && o.hasBody)).toBe(true);
  assertNoBrowserErrors();
});

async function checkDoctrinePreviews(page: Page, support: SupportSystemId) {
  const previews = page.locator('.pick__resonance');
  await expect(previews).toHaveCount(3);
  for (const [index, late] of (['overdrive', 'bulwark', 'salvager'] as const).entries()) {
    const resonance = getSystemResonance({ support, late })!;
    await expect(previews.nth(index)).toContainText(resonance.name);
    await expect(previews.nth(index)).toContainText(resonance.description);
  }
}

/** The pause panel's SYSTEMS card for one slot, e.g. `SUPPORT SYSTEM`. */
function systemRow(page: Page, slotTitle: string) {
  return page.locator('.pause-system').filter({ hasText: slotTitle });
}

/** Touch keys sit on the right edge: pause, and the gun-swap key under it (see `MobileControls`). */
const TOUCH_KEY_X = 390 - 22 - 22;
const TOUCH_PAUSE_Y = 84 + 22;
const TOUCH_SWAP_Y = TOUCH_PAUSE_Y + 44 + 14;

async function startSector(page: Page, level: number, systems: string): Promise<void> {
  await pinQualityTier(page, 'low');
  await page.addInitScript(() =>
    window.localStorage.setItem('space-explorer.autoFire.v1', JSON.stringify({ touch: true, keyboard: true }))
  );
  await page.goto(`/?browserHarness=1&startLevel=${level}&systems=${systems}`);
  await waitForScene(page, 'Game');
}

async function playerShots(page: Page) {
  return (await snapshot(page)).objects.filter((object) => object.active && object.textureKey === 'player-bullet');
}

async function shownTexts(page: Page): Promise<string[]> {
  return (await snapshot(page)).texts.filter((text) => text.shown).map((text) => text.text);
}

/** Wingman's drone: a body-less `helper-ship` image (couriers share the texture but have bodies). */
async function wingmanDrones(page: Page): Promise<number> {
  return (await snapshot(page)).objects.filter(
    (object) => object.active && object.textureKey === 'helper-ship' && !object.hasBody
  ).length;
}

async function openPause(page: Page, isMobile: boolean): Promise<void> {
  if (isMobile) await page.touchscreen.tap(TOUCH_KEY_X, TOUCH_PAUSE_Y);
  else await page.keyboard.down('Escape');
  await expect(page.getByRole('dialog', { name: 'Paused' })).toBeVisible();
  if (!isMobile) await page.keyboard.up('Escape');
}

/** The keyboard's first-swap hint beside the HUD charge bar in sector 3. */
const SWAP_HINT = 'Q  SPECIAL GUN';

async function gunState(page: Page) {
  return (await snapshot(page)).gun;
}

test('clearing sector 2 explains the special guns once, with nothing to pick; sector 3 points at the swap until it is used', async ({
  page,
  isMobile,
  assertNoBrowserErrors,
}) => {
  test.setTimeout(120_000);
  await pinQualityTier(page, 'low');
  await openMenu(page);
  await startNewRun(page);
  const continueButton = page.getByRole('button', { name: /Continue to/ });
  const card = page.getByRole('dialog', { name: 'SPECIAL GUNS ONLINE' });

  // Sector 1's refit bay goes straight to the upgrades.
  await page.evaluate(() => window.__SPACE_EXPLORER_BROWSER_HARNESS__!.showPlanetIntermission(1));
  await waitForScene(page, 'PlanetIntermission');
  await expect(continueButton).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // Sector 2's opens on the card: one CONTINUE, no options, the bay out of reach behind it.
  await page.evaluate(() => window.__SPACE_EXPLORER_BROWSER_HARNESS__!.showPlanetIntermission(2));
  await expect(card).toBeVisible();
  await expect(card.getByRole('button')).toHaveCount(1);
  const done = card.getByRole('button', { name: 'CONTINUE' });
  await expect(done).toBeFocused();
  // Tab switches a touch session to hybrid prompts for the rest of the run.
  if (!isMobile) {
    await page.keyboard.press('Tab');
    await expect(done).toBeFocused();
    await expect(done).toHaveCSS('outline-style', 'none');
    await expect(done).toHaveCSS('text-decoration-line', 'none');
    expect(
      await done.evaluate((button) => getComputedStyle(button, '::before').getPropertyValue('--focus-mark'))
    ).toContain('linear-gradient');
  }
  await expect(card).toContainText('LANCE');
  await expect(card).toContainText(isMobile ? 'Tap the swap key' : 'Press Q');
  await expect(card).not.toContainText(isMobile ? 'Press Q' : 'Tap the swap key');
  expect(await page.locator('.refit').evaluate((element) => (element.closest('.ui-layer') as HTMLElement).inert)).toBe(
    true
  );
  await expect(page.getByRole('group', { name: 'Ship systems' })).toHaveCount(0);
  await page.screenshot({ path: test.info().outputPath('special-gun-intro.png') });

  if (isMobile) await done.tap();
  else await page.keyboard.press('Enter');
  await expect(card).toHaveCount(0);
  await expect(continueButton).toBeVisible();
  await expect(continueButton).toBeInViewport();
  // Closing the card did not carry on to the next sector.
  expect((await snapshot(page)).activeScenes).toContain('PlanetIntermission');
  await page.screenshot({ path: test.info().outputPath('refit-after-sector-2.png') });

  // Sector 3 flies Lance with a full charge, and the swap is pointed out until the first one.
  if (isMobile) await continueButton.tap();
  else await continueButton.click();
  await waitForScene(page, 'Game');
  await expect.poll(() => gunState(page)).toEqual({ id: 'lance', charge: 1 });
  await expect.poll(() => shownTexts(page)).toContain('LANCE');
  // The keyboard gets a label by the charge bar; touch gets a pulse on the swap key instead.
  if (isMobile) expect(await shownTexts(page)).not.toContain(SWAP_HINT);
  else await expect.poll(() => shownTexts(page)).toContain(SWAP_HINT);
  await page.screenshot({ path: test.info().outputPath('sector-3-swap-hint.png') });

  if (isMobile) await page.touchscreen.tap(TOUCH_KEY_X, TOUCH_SWAP_Y);
  else await page.keyboard.press('KeyQ');
  await expect.poll(async () => (await gunState(page))?.id).toBe('scatter');
  await expect.poll(() => shownTexts(page)).not.toContain(SWAP_HINT);
  await page.screenshot({ path: test.info().outputPath('sector-3-after-swap.png') });

  // A later run that clears sector 2 again sees the card again; no other refit bay shows it.
  await page.evaluate(() => window.__SPACE_EXPLORER_BROWSER_HARNESS__!.showPlanetIntermission(2));
  await expect(card).toBeVisible();
  await card.getByRole('button', { name: 'CONTINUE' }).click();
  await expect(card).toHaveCount(0);
  await page.evaluate(() => window.__SPACE_EXPLORER_BROWSER_HARNESS__!.showPlanetIntermission(3));
  await waitForScene(page, 'PlanetIntermission');
  const supportPick = page.getByRole('dialog', { name: 'CHOOSE YOUR SUPPORT SYSTEM' });
  await expect(supportPick).toBeVisible();
  await expect(supportPick.locator('.pick__resonance')).toHaveCount(0);
  await supportPick.getByRole('button', { name: 'MAGNET' }).click();
  await expect(page.getByRole('button', { name: /Continue to/ })).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  assertNoBrowserErrors();
});

test('a picked system can be kept or swapped for free at a later refit bay, and the next sector flies the swap', async ({
  page,
  isMobile,
  assertNoBrowserErrors,
}) => {
  test.setTimeout(120_000);
  await startSector(page, 6, 'magnet');
  await page.evaluate(() => window.__SPACE_EXPLORER_BROWSER_HARNESS__!.showPlanetIntermission(6));
  await waitForScene(page, 'PlanetIntermission');
  await checkDoctrinePreviews(page, 'magnet');
  await page.getByRole('button', { name: 'DREADNOUGHT' }).click();
  const systems = page.getByRole('group', { name: 'Ship systems' });
  await expect(systems.getByRole('status')).toContainText('SALVAGE PLATE');
  await expect(systems.getByRole('button', { name: /^Swap main gun/ })).toHaveCount(0);
  const support = systems.getByRole('button', { name: /^Swap support system/ });
  await expect(support).toHaveAccessibleName('Swap support system, now MAGNET');
  await expect(support).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: test.info().outputPath('refit-systems.png') });

  // Reopening shows the same three options with the current one marked and focused. Dismissing keeps it:
  // Escape on a keyboard, the current option on touch.
  const dialog = page.getByRole('dialog', { name: 'SWAP YOUR SUPPORT SYSTEM' });
  const current = dialog.getByRole('button', { name: /^MAGNET/ });
  await support.click();
  await expect(current).toHaveAttribute('aria-pressed', 'true');
  await expect(current).toBeFocused();
  await expect(dialog.getByRole('button', { name: /^WINGMAN/ })).toHaveAttribute('aria-pressed', 'false');
  expect(await page.locator('.refit').evaluate((element) => (element.closest('.ui-layer') as HTMLElement).inert)).toBe(
    true
  );
  if (isMobile) await current.tap();
  else await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(support).toHaveAccessibleName('Swap support system, now MAGNET');
  await expect(support).toBeFocused();
  // Neither opening nor closing the dialog carried on to the next sector.
  await page.waitForTimeout(600);
  expect((await snapshot(page)).activeScenes).toContain('PlanetIntermission');

  await support.click();
  await expect(dialog.getByRole('button', { name: 'WINGMAN' })).toContainText('AEGIS WING');
  await dialog.getByRole('button', { name: /^WINGMAN/ }).click();
  await expect(systems.getByRole('status')).toContainText('AEGIS WING');
  await systems.getByRole('button', { name: /^Swap combat doctrine/ }).click();
  await checkDoctrinePreviews(page, 'wingman');
  await page.keyboard.press('Escape');
  await expect(support).toHaveAccessibleName('Swap support system, now WINGMAN');
  await page.getByRole('button', { name: /Continue to/ }).click();
  await waitForScene(page, 'Game');
  await expect.poll(() => wingmanDrones(page)).toBe(1);
  await openPause(page, isMobile);
  await page.getByRole('tab', { name: 'SYSTEMS' }).click();
  await expect(systemRow(page, 'SUPPORT SYSTEM')).toContainText('WINGMAN');
  await expect(systemRow(page, 'MAIN GUN')).toHaveCount(0);
  await expect(page.locator('.pause-resonance')).toContainText('AEGIS WING');
  await systemRow(page, 'COMBAT DOCTRINE').getByRole('button').click();
  await expect(page.locator('.pause-resonance')).toContainText('GHOST WING');
  await page.screenshot({ path: test.info().outputPath('pause-systems-tab.png') });
  assertNoBrowserErrors();
});

test('every ship system runs in a real sector without errors', async ({ page, isMobile, assertNoBrowserErrors }) => {
  test.skip(isMobile, 'covered once on desktop; systems do not depend on the input device');
  test.setTimeout(180_000);
  await pinQualityTier(page, 'low');
  await page.addInitScript(() =>
    window.localStorage.setItem('space-explorer.autoFire.v1', JSON.stringify({ touch: true, keyboard: true }))
  );
  // Existing save IDs select the new hulls without rewriting checkpoints.
  for (const [systems, name] of [
    ['magnet,overdrive', 'INTERCEPTOR'],
    ['surgeCore,bulwark', 'DREADNOUGHT'],
    ['wingman,salvager', 'SPECTRE'],
  ]) {
    await page.goto(`/?browserHarness=1&startLevel=9&systems=${systems}`);
    await waitForScene(page, 'Game');
    await expect
      .poll(async () => (await snapshot(page)).objects.some((o) => o.active && o.textureKey === 'player-bullet'))
      .toBe(true);
    // Fly a sweep with each gun: Lance, then both special guns.
    for (let sweep = 0; sweep < 6; sweep += 1) {
      if (sweep % 2 === 0 && sweep > 0) await page.keyboard.press('KeyQ');
      const key = sweep % 2 ? 'ArrowLeft' : 'ArrowRight';
      await page.keyboard.down(key);
      await page.waitForTimeout(900);
      await page.keyboard.up(key);
    }
    await openPause(page, false);
    await page.getByRole('tab', { name: 'SYSTEMS' }).click();
    const [support] = systems.split(',');
    const label = { surgeCore: 'SURGE CORE' }[support] ?? support.toUpperCase();
    await expect(systemRow(page, 'SUPPORT SYSTEM')).toContainText(label);
    await expect(systemRow(page, 'COMBAT DOCTRINE')).toContainText(name);
    await page.screenshot({ path: test.info().outputPath(`systems-${support}.png`) });
  }
  assertNoBrowserErrors();
});

test('in sector 3 the swap key changes guns and the charge drains across swaps', async ({
  page,
  isMobile,
  assertNoBrowserErrors,
}) => {
  test.setTimeout(120_000);
  await startSector(page, 3, '');
  const swap = async (): Promise<void> => {
    if (isMobile) await page.touchscreen.tap(TOUCH_KEY_X, TOUCH_SWAP_Y);
    else await page.keyboard.press('KeyQ');
  };

  // Lance fires long piercing bolts straight ahead, and the meter starts full.
  await expect.poll(async () => (await playerShots(page)).length).toBeGreaterThan(0);
  expect((await playerShots(page)).every((shot) => Math.abs(shot.rotation) < 0.01 && shot.frameName === 'lance')).toBe(
    true
  );
  expect(await gunState(page)).toEqual({ id: 'lance', charge: 1 });
  await expect.poll(() => shownTexts(page)).toContain('LANCE');
  await page.screenshot({ path: test.info().outputPath('lance-full-charge.png') });

  await swap();
  await expect.poll(async () => (await gunState(page))?.id).toBe('scatter');
  await expect.poll(() => shownTexts(page)).toContain('SCATTER');
  // Scatter fans its shots, and they are pellets; the charge drains while it is out.
  await expect
    .poll(async () =>
      (await playerShots(page)).some((shot) => Math.abs(shot.rotation) > 0.1 && shot.frameName === 'pellet')
    )
    .toBe(true);
  await expect.poll(async () => (await gunState(page))?.charge ?? 1).toBeLessThan(1);
  await page.screenshot({ path: test.info().outputPath('special-gun-draining.png') });

  // Check real input and HUD updates here. The frame simulation follows the meter all the way to zero.
  const beforeSwap = (await gunState(page))!.charge;
  await swap();
  await expect.poll(async () => (await gunState(page))?.id).toBe('seekers');
  await expect.poll(() => shownTexts(page)).toContain('SEEKERS');
  await expect.poll(async () => (await gunState(page))?.charge ?? 1).toBeLessThan(beforeSwap);
  assertNoBrowserErrors();
});

test('sectors 1-2 have no swap: Q does nothing, no meter, and the pause panel has no SYSTEMS tab', async ({
  page,
  isMobile,
  assertNoBrowserErrors,
}) => {
  await startSector(page, 2, '');
  await expect.poll(async () => (await playerShots(page)).length).toBeGreaterThan(0);
  if (!isMobile) await page.keyboard.press('KeyQ');
  await page.waitForTimeout(300);
  expect(await shownTexts(page)).not.toContain('LANCE');
  expect(await gunState(page)).toBeNull();
  if (isMobile) await page.screenshot({ path: test.info().outputPath('no-swap-key.png') });
  await openPause(page, isMobile);
  await expect(page.getByRole('tab', { name: 'SYSTEMS' })).toBeHidden();
  assertNoBrowserErrors();
});

test('switching support to Wingman from the pause panel launches the drone; switching away removes it', async ({
  page,
  isMobile,
  assertNoBrowserErrors,
}) => {
  test.setTimeout(90_000);
  await startSector(page, 6, 'surgeCore');
  await expect.poll(async () => (await playerShots(page)).length).toBeGreaterThan(0);
  expect(await wingmanDrones(page)).toBe(0);

  const swapSupport = async (expected: string): Promise<void> => {
    await openPause(page, isMobile);
    await page.getByRole('tab', { name: 'SYSTEMS' }).click();
    const support = systemRow(page, 'SUPPORT SYSTEM');
    await support.getByRole('button', { name: /^Swap support system/ }).click();
    await expect(support).toContainText(expected);
    await page.screenshot({ path: test.info().outputPath(`pause-support-${expected.toLowerCase()}.png`) });
    await page.getByRole('button', { name: 'RESUME' }).click();
    await expect(page.getByRole('dialog', { name: 'Paused' })).toBeHidden();
  };

  await swapSupport('WINGMAN');
  await expect.poll(() => wingmanDrones(page)).toBe(1);
  await swapSupport('MAGNET');
  await expect.poll(() => wingmanDrones(page)).toBe(0);
  assertNoBrowserErrors();
});

test('leaving the refit bay autosaves the run, picks included, until the run ends', async ({
  page,
  isMobile,
  assertNoBrowserErrors,
}) => {
  test.setTimeout(120_000);
  await pinQualityTier(page, 'low');
  await openMenu(page);
  await expect(page.getByRole('button', { name: /^Continue AUTOSAVE/ })).toHaveCount(0);
  await startNewRun(page);

  await page.evaluate(() => window.__SPACE_EXPLORER_BROWSER_HARNESS__!.showPlanetIntermission(5));
  await page
    .getByRole('dialog', { name: 'CHOOSE YOUR SUPPORT SYSTEM' })
    .getByRole('button', { name: /^MAGNET/ })
    .click();
  await page.getByRole('button', { name: /Continue to/ }).click();
  await waitForScene(page, 'Game');

  // Closing the tab mid-sector keeps the run: Continue offers the autosave and the board shows its equipment.
  await page.reload();
  await waitForScene(page, 'Menu');
  const autosave = page.getByRole('button', { name: /^Continue AUTOSAVE/ });
  await expect(autosave).toBeVisible();
  await expect(autosave).toContainText('Sector 6');
  // A wide Continue spans both shortcuts. Going back down should remember the column.
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('button', { name: /Saved flights/i })).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowUp');
  await expect(autosave).toBeFocused();
  await page.keyboard.press('s');
  await expect(page.getByRole('button', { name: 'NEW RUN' })).toBeFocused();
  await page.keyboard.press('w');
  await page.keyboard.press('d');
  if (isMobile) await expect(autosave).toBeFocused();
  else await expect(page.getByRole('button', { name: 'SETTINGS' })).toBeFocused();
  const labels = await page
    .locator('.menu__tools .ui-btn, .menu-hulls__key, .menu__options .ui-btn')
    .evaluateAll((buttons) => buttons.map((button) => getComputedStyle(button).color));
  expect(new Set(labels).size).toBe(1);
  if (!isMobile) {
    const readout = await page.locator('.menu-hulls__readout').boundingBox();
    const sector = await page.locator('.menu__chart p').boundingBox();
    expect(sector!.y).toBeGreaterThan(readout!.y + readout!.height);
  }
  await page.getByRole('button', { name: /Saved flights/i }).click();
  await page.getByRole('button', { name: /^AUTOSAVE,/ }).click();
  await expect(page.getByRole('dialog', { name: 'Saved flights' })).toContainText('SYSTEMS: MAGNET');
  await page.getByRole('button', { name: /^close$/i }).click();
  await page.screenshot({ path: test.info().outputPath('menu-autosave.png') });

  await autosave.click();
  await waitForScene(page, 'Game');
  await openPause(page, isMobile);
  await page.getByRole('tab', { name: 'SYSTEMS' }).click();
  await expect(systemRow(page, 'SUPPORT SYSTEM')).toContainText('MAGNET');
  // The autosave is not one of the pause panel's checkpoints.
  await expect(page.getByRole('button', { name: /AUTOSAVE/ })).toHaveCount(0);

  // A finished run is never offered again.
  await page.evaluate(() => window.__SPACE_EXPLORER_BROWSER_HARNESS__!.route('GameOver'));
  await waitForScene(page, 'GameOver');
  await page.reload();
  await waitForScene(page, 'Menu');
  await expect(page.getByRole('button', { name: /^Continue AUTOSAVE/ })).toHaveCount(0);
  assertNoBrowserErrors();
});

test('on-screen pause and unlocked gun swap work without a keyboard', async ({
  page,
  isMobile,
  assertNoBrowserErrors,
}) => {
  await pinQualityTier(page, 'low');
  await page.addInitScript(() =>
    window.localStorage.setItem('space-explorer.autoFire.v1', JSON.stringify({ touch: false, keyboard: false }))
  );
  const viewport = page.viewportSize()!;
  const x = flightX(viewport, 1) - 44;
  const tap = async (y: number) => {
    if (isMobile) await page.touchscreen.tap(x, y);
    else await page.mouse.click(x, y);
  };
  await page.goto('/?browserHarness=1&startLevel=2');
  await waitForScene(page, 'Game');
  await tap(TOUCH_SWAP_Y);
  expect(await gunState(page)).toBeNull();
  await page.goto('/?browserHarness=1&startLevel=3');
  await waitForScene(page, 'Game');
  await expect.poll(async () => (await gunState(page))?.id).toBe('lance');
  await tap(TOUCH_SWAP_Y);
  await expect.poll(async () => (await gunState(page))?.id).toBe('scatter');
  await page.screenshot({ path: test.info().outputPath('pointer-swap.png') });
  // A held mouse button over swap changes once and never doubles as a fire press.
  if (!isMobile) {
    await page.mouse.move(x, TOUCH_SWAP_Y);
    await page.mouse.down();
    await expect.poll(async () => (await gunState(page))?.id).toBe('seekers');
    await page.waitForTimeout(300);
    expect((await gunState(page))?.id).toBe('seekers');
    expect(await playerShots(page)).toHaveLength(0);
    await page.mouse.up();
  }
  const gunBeforePause = (await gunState(page))!.id;
  await tap(TOUCH_PAUSE_Y);
  await expect(page.getByRole('dialog', { name: 'Paused' })).toBeVisible();
  await expect(page.locator('.signature')).toBeHidden();
  await page.keyboard.press('q');
  await page.getByRole('button', { name: 'RESUME', exact: true }).click();
  await expect(page.locator('.signature')).toBeVisible();
  expect((await gunState(page))!.id).toBe(gunBeforePause);
  assertNoBrowserErrors();
});

test('landing uses the campaign hull and returns to the same refit before advancing', async ({
  page,
  assertNoBrowserErrors,
}) => {
  test.setTimeout(120000);
  await pinQualityTier(page, 'low');
  await page.goto('/?browserHarness=1&startLevel=7&systems=magnet,overdrive&hull=spectre');
  await waitForScene(page, 'Game');
  await page.evaluate(() => window.__SPACE_EXPLORER_BROWSER_HARNESS__!.showPlanetIntermission(7));
  const land = page.getByRole('button', { name: 'Land on Vesper Nine' });
  await land.click();
  await waitForScene(page, 'Surface');
  const fly = page.getByRole('button', { name: /Fly to / });
  await expect(fly).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('button', { name: 'Back', exact: true })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(land).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(fly).toBeFocused();
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Skip landing' }).waitFor();
  await page.getByRole('button', { name: 'Pause', exact: true }).click();
  await page.getByRole('button', { name: 'Resume', exact: true }).click();
  // Pointer focus must not turn Enter into a second Pause.
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Recall', exact: true })).toBeVisible();
  expect((await snapshot(page)).objects.some((o) => o.textureKey === 'passage-spectre')).toBe(true);
  // A campaign landing inherits Phaser's Escape capture from combat.
  await page.keyboard.press('j');
  const journal = page.getByRole('dialog', { name: 'Explorer’s Journal' });
  await expect(journal).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(journal.getByRole('button', { name: /Wildlife.*View clue/ })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(journal).toBeHidden();
  await page.getByRole('button', { name: 'Recall', exact: true }).click();
  await page.getByRole('button', { name: 'Skip departure' }).click();
  await expect(land).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('space-explorer.saveSlot.v2.autosave'))).toBeNull();
  await page.getByRole('button', { name: /Continue to/ }).click();
  await waitForScene(page, 'Game');
  const next = await page.evaluate(
    () => JSON.parse(localStorage.getItem('space-explorer.saveSlot.v2.autosave')!).record.playerState
  );
  expect(next).toMatchObject({ level: 8, hull: 'spectre', systems: { support: 'magnet', late: 'overdrive' } });
  assertNoBrowserErrors();
});

test('Atlas replays only a met creature and returns to its world without survey progress', async ({
  page,
  isMobile,
  assertNoBrowserErrors,
}) => {
  if (isMobile) await page.setViewportSize({ width: 320, height: 568 });
  await pinQualityTier(page, 'low');
  await page.addInitScript(() => {
    localStorage.setItem('space-explorer.homecoming.v1', 'true');
    localStorage.setItem('space-explorer.visitors.v1', '[3,0,0,0,7]');
    localStorage.setItem('space-explorer.bonds.v1', '[0,0,0,0,1]');
  });
  await openMenu(page);
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const progress = () =>
    page.evaluate(() =>
      Object.fromEntries(
        Object.entries(localStorage).filter(([key]) =>
          /^space-explorer\.(visitors|bonds|routes|atlas|horizons|letters|saveSlot)\./.test(key)
        )
      )
    );
  await button('Planetary Atlas').click();
  const replay = button('Replay creature');
  await expect(button('Land on Lumen Gate')).toBeVisible();
  await expect(replay).toHaveCount(0);
  const planet = button('Korra Vale');
  await planet.click();
  await expect(page.getByText(/Lantern medusa remembers you/)).toBeVisible();
  const before = await progress();
  await replay.click();
  await expect(button('Return to Atlas')).toBeInViewport({ ratio: 1 });
  await page.keyboard.press('Escape');
  await expect(button('Resume')).toBeVisible();
  await button('Return to Atlas').click();
  await expect(planet).toBeFocused();
  await expect(replay).toBeVisible();
  expect(await progress()).toEqual(before);
  assertNoBrowserErrors();
});

test('Atlas flight keeps the selected hull after descent and switches back to wheels on land', async ({
  page,
  isMobile,
  assertNoBrowserErrors,
}) => {
  // Both approaches run in full. A single descent can take over 30 s on CI's software renderer.
  test.setTimeout(120_000);
  // Flight adds a sixth control. Both ends of the row must still fit a narrow phone.
  if (isMobile) await page.setViewportSize({ width: 320, height: 568 });
  await pinQualityTier(page, 'low');
  await page.addInitScript(() => {
    localStorage.setItem('space-explorer.homecoming.v1', 'true');
    localStorage.setItem('space-explorer.hulls.v1', JSON.stringify({ selected: 'tempest', tempest: true }));
    // A legacy secret on Aurelia also charted the remote landing.
    localStorage.setItem('space-explorer.regional.v1', JSON.stringify([...Array(10).fill(0), 2]));
  });
  await openMenu(page);
  const click = (name: string) => page.getByRole('button', { name, exact: true }).click();
  const paintings: string[] = [];
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    if (/^\/assets\/(surfaces|regions)\/\d+(-\d+)?\.webp$/.test(path)) paintings.push(path);
  });
  await click('Planetary Atlas');
  for (const planet of ['Aurelia', 'Lumen Gate']) {
    await click(planet);
    await click('Land on ' + planet);
    if (planet === 'Aurelia')
      await expect(page.getByRole('button', { name: /Flooded sanctuary.*Remote outpost/ })).toBeVisible();
    await page.getByRole('button', { name: /Fly to / }).click();
    if (planet === 'Lumen Gate') {
      await page.getByRole('button', { name: 'Skip landing' }).waitFor();
      await click('Pause');
      await expect(page.getByRole('button', { name: 'Resume', exact: true })).toBeVisible();
    }
    await click('Skip landing');
    // The DOM skip can finish between frames, before Phaser positions the parked hull.
    await expect
      .poll(async () => (await snapshot(page)).objects.some((o) => o.textureKey === 'profile-tempest' && o.visible))
      .toBe(true);
    const { objects } = await snapshot(page);
    if (planet === 'Lumen Gate')
      expect(objects.some((o) => o.textureKey === 'surface-vehicle' && o.visible)).toBe(true);
    // The Atlas and approach may preview the two visited worlds. No other region is needed at rest.
    expect(new Set(paintings)).toEqual(new Set(['/assets/surfaces/1.webp', '/assets/surfaces/11.webp']));
    // Both pads are outside the habitat. Newly pooled sprites must not flash at the canvas origin.
    expect(objects.some((o) => o.textureKey === 'surface-species' && o.visible)).toBe(false);
    const controls = page.locator('.field__drive button');
    await expect(controls.first()).toBeInViewport({ ratio: 1 });
    await expect(controls.last()).toBeInViewport({ ratio: 1 });
    if (planet === 'Lumen Gate') {
      const book = page.getByRole('dialog', { name: 'Explorer’s Journal' });
      await click('Explorer’s Journal');
      await expect(book).toBeVisible();
      await page.keyboard.press('Escape');
      await page.keyboard.press('Space');
      await expect(book).toBeHidden();
      await page.keyboard.press('j');
      await book.getByRole('button', { name: 'Landscapes', exact: true }).click();
      await book.getByRole('button', { name: 'Sights', exact: true }).click();
      const map = book.locator('canvas');
      const width = await map.evaluate((c) => c.clientWidth);
      await map.click({ position: { x: width * 0.59, y: 30 } });
      await expect(book.getByRole('heading', { name: 'The sluice' })).toBeVisible();
      await book.getByRole('button', { name: 'Journey', exact: true }).click();
      await book.getByRole('button', { name: /Homecoming/ }).click();
      await expect(book).toContainText('Recall skips this achievement');
      await book.getByRole('button', { name: 'Immersive HUD' }).click();
      await book.getByRole('button', { name: 'Set bearing' }).click();
      await expect(page.locator('.field__bearing')).toBeVisible();
      await expect(page.locator('.field__bearing')).toContainText('return to board');
      await page.keyboard.down('e');
      await expect(page.locator('.field__note')).toContainText('Survey sweep');
      await page.keyboard.up('e');
      await expect(page.locator('.field__note')).toContainText('Survey sweep');
      await page.keyboard.press('e');
      await expect(page.locator('.field__note')).toContainText('Bearing');
      if (!isMobile) {
        await page.keyboard.press('Escape');
        const resume = page.getByRole('button', { name: 'Resume', exact: true });
        await expect(resume).toBeFocused();
        // Keyboard focus must not paint a rectangular inset over the cut corners.
        expect(await resume.evaluate((button) => getComputedStyle(button, '::before').boxShadow)).toBe('none');
        const guide = page.locator('.field__guide');
        await guide.locator('summary').click();
        await expect(guide.locator('p').first()).toBeVisible();
        await resume.focus();
        // A stopped rover alone cannot prove that the GPU has gone idle.
        const pausedFrames = await page.evaluate(async () => {
          const stats = window.__SPACE_EXPLORER_BROWSER_HARNESS__!.renderStats;
          stats.reset();
          await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
          return stats.read().frames;
        });
        expect(pausedFrames).toBe(0);
        await page.keyboard.press('Enter');
        await expect(resume).toBeHidden();
      }
      const clock = page.getByRole('button', { name: 'Change local time' });
      await expect(clock).toHaveAttribute('aria-keyshortcuts', 'T');
      await clock.click();
      await expect(clock).toHaveAccessibleDescription(/^Dusk/);
      await page.keyboard.press('Space');
      await expect(clock).not.toBeFocused();
      await expect(clock).toHaveText(/^Dusk/);
      await clock.press('Space');
      await expect(clock).toHaveAccessibleDescription(/^Night/);
      await expect(clock.locator('kbd')).toHaveText('T');
      await click('Pause');
      await click('Clear bearing');
      await expect(controls.last()).toContainText('Ride echo');
      if (isMobile) await controls.last().click();
      else await page.keyboard.press('e');
      await expect(page.locator('.field__bearing')).toContainText('1/2');
      await controls.last().click();
      await expect(page.locator('.field__bearing')).toBeHidden();
      const right = page.getByRole('button', { name: 'Drive right' });
      const boost = page.getByRole('button', { name: 'Boost', exact: true });
      await page.keyboard.down('d');
      await page.keyboard.down('ArrowRight');
      await page.keyboard.down('Space');
      await expect(boost).toHaveAttribute('data-held', '');
      await page.keyboard.up('d');
      await expect(right).toHaveAttribute('data-held', '');
      await page.keyboard.up('ArrowRight');
      await page.keyboard.up('Space');
      await expect(page.locator('.field__drive [data-held]')).toHaveCount(0);
    }
    await click('Recall');
    await click('Skip departure');
  }
  assertNoBrowserErrors();
});
