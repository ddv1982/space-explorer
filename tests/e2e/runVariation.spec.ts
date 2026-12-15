import { normalizePersistedPlayerState } from '../../src/systems/PlayerState';
import { createRunVariation } from '../../src/systems/runVariation';
import { expect, loseTheRun, openMenu, pinQualityTier, startNewRun, test, waitForScene, type Page } from './fixtures';

async function readRunSeed(page: Page): Promise<number> {
  return page.evaluate(() => {
    const recorder = window.__SPACE_EXPLORER_BROWSER_HARNESS__!.gameFeel;
    const recording = recorder.start({
      scenario: 'run seed',
      source: 'automation',
      buildSha: 'test',
      deviceLabel: 'browser',
      maxFrames: 2,
    });
    recorder.stop();
    return (recording?.environment?.startingPersistedPlayerState as { runSeed: number }).runSeed;
  });
}

test('RETRY replays the same run seed and NEW RUN starts a different one', async ({ page, assertNoBrowserErrors }) => {
  test.setTimeout(240_000);
  await pinQualityTier(page, 'low');
  await openMenu(page);
  await startNewRun(page);
  const firstSeed = await readRunSeed(page);
  expect(firstSeed).toBeGreaterThan(0);

  await loseTheRun(page);
  // The button is plain RETRY: no seed or code is shown to the player.
  await expect(page.getByRole('region', { name: 'Game over' })).not.toContainText(/seed/i);
  await page.getByRole('button', { name: 'RETRY', exact: true }).click();
  await waitForScene(page, 'Game');
  expect(await readRunSeed(page)).toBe(firstSeed);

  // We already exercised the full loss above. Go straight to the other exit from Game Over.
  await page.evaluate(() => window.__SPACE_EXPLORER_BROWSER_HARNESS__!.route('GameOver'));
  await waitForScene(page, 'GameOver');
  await page.getByRole('button', { name: 'MENU', exact: true }).click();
  await waitForScene(page, 'Menu');
  await startNewRun(page);
  expect(await readRunSeed(page)).not.toBe(firstSeed);
  assertNoBrowserErrors();
});

test('the background applies the requested sector and run seed to the sky', async ({
  page,
  isMobile,
  assertNoBrowserErrors,
}) => {
  test.skip(isMobile, 'the sky does not depend on the input device');
  // The simulation covers equality across retries and variation across seeds. Check the actual image here.
  await page.goto('/?browserHarness=1&startLevel=2&seed=12');
  await waitForScene(page, 'Game');
  const sky = await page.evaluate(
    () => window.__SPACE_EXPLORER_BROWSER_HARNESS__!.getProceduralBackgroundSnapshot().background?.sky
  );
  const { mirrored, tint, starOffsets } = createRunVariation(12, 2).sky;
  expect(sky).toEqual({ mirrored, tint, starOffsets });
  await page.screenshot({ path: test.info().outputPath('sky-seed-12.png') });
  assertNoBrowserErrors();
});

test('Daily retry keeps its seed and leaves the campaign autosave intact', async ({ page, assertNoBrowserErrors }) => {
  test.setTimeout(150_000);
  await pinQualityTier(page, 'low');
  await openMenu(page);
  const checkpoint = normalizePersistedPlayerState({ level: 4, score: 4000, runSeed: 42 });
  await page.evaluate(async (state) => {
    const storagePath = '/src/systems/SaveSlotStorage.ts';
    const { createSaveSlotRecord, writeSaveSlot } = await import(storagePath);
    writeSaveSlot(createSaveSlotRecord('autosave', state, { levelReached: 4, finalScore: 4000, deathCause: null }));
  }, checkpoint);
  await page.getByRole('button', { name: 'EXPEDITIONS' }).click();
  const panel = page.getByRole('dialog', { name: 'Expeditions' });
  await expect(panel.getByRole('button', { name: 'New Game+' })).toBeDisabled();
  await panel.getByRole('button', { name: 'Daily Expedition' }).click();
  await waitForScene(page, 'Game');
  const seed = await readRunSeed(page);
  await page.evaluate(() => window.__SPACE_EXPLORER_BROWSER_HARNESS__!.route('GameOver'));
  await waitForScene(page, 'GameOver');
  await expect(page.getByRole('region', { name: 'Game over' })).toContainText('Daily Expedition');
  await page.getByRole('button', { name: 'RETRY' }).click();
  await waitForScene(page, 'Game');
  expect(await readRunSeed(page)).toBe(seed);
  await page.reload();
  await waitForScene(page, 'Menu');
  await page.getByRole('button', { name: /^Continue AUTOSAVE/ }).click();
  await waitForScene(page, 'Game');
  expect(await readRunSeed(page)).toBe(42);
  assertNoBrowserErrors();
});
