import type { RenderStats } from '../../src/browserHarness';
import { expect, test, waitForScene } from './fixtures';

/**
 * Draw-call and shader-compile guardrails (see "Draw-call budget" in docs/architecture-guidelines.md).
 * Busy fights measured 29-32 draw calls per frame after v10.2.0 and v13.1.0; keeping the ceiling tight
 * at 38 locks in those gains while leaving headroom for transient boss/callout bursts, and zero
 * mid-fight shader compiles prevents 50-180 ms pipeline stalls.
 */
const MAX_DRAW_CALLS_PER_FRAME = 38;
/**
 * At least 20 s of play and 200 frames, so a slow runner still covers enough fighting. CI's software
 * WebGL renders about 4-5 frames per second, so 200 frames take about 45 s there, well inside the cap.
 */
const SAMPLE_MIN_MS = 20_000;
const SAMPLE_FRAMES = 200;
const SAMPLE_TIMEOUT_MS = 100_000;

for (const level of [5, 9]) {
  test(`sector ${level} stays within the draw-call budget and compiles no shaders in play @desktop-only`, async ({
    page,
    assertNoBrowserErrors,
  }) => {
    test.setTimeout(180_000);
    // Keyboard autofire keeps shots, hits, explosions and score popups on screen without input.
    await page.addInitScript(() =>
      window.localStorage.setItem('space-explorer.autoFire.v1', JSON.stringify({ touch: true, keyboard: true }))
    );
    await page.goto(`/?browserHarness=1&startLevel=${level}`);
    await waitForScene(page, 'Game');
    await page.evaluate(() => window.__SPACE_EXPLORER_BROWSER_HARNESS__!.renderStats.reset());
    await page.waitForTimeout(SAMPLE_MIN_MS);
    await expect
      .poll(() => page.evaluate(() => window.__SPACE_EXPLORER_BROWSER_HARNESS__!.renderStats.read().frames), {
        timeout: SAMPLE_TIMEOUT_MS,
        intervals: [1_000],
      })
      .toBeGreaterThanOrEqual(SAMPLE_FRAMES);
    const stats: RenderStats = await page.evaluate(() => window.__SPACE_EXPLORER_BROWSER_HARNESS__!.renderStats.read());
    // Recorded in the JUnit report, so CI's software-renderer frame rate stays visible over time.
    test.info().annotations.push({ type: 'render-stats', description: JSON.stringify(stats) });

    expect(stats.shaderCompiles, 'every gameplay shader must compile behind the loading screen').toBe(0);
    expect(stats.maxDrawCalls, `a frame drew ${stats.maxDrawCalls} times`).toBeLessThanOrEqual(
      MAX_DRAW_CALLS_PER_FRAME
    );
    assertNoBrowserErrors();
  });
}

test('the sector 3 low pass has its ground ready before the dive @desktop-only', async ({
  page,
  assertNoBrowserErrors,
}) => {
  await page.goto('/?browserHarness=1&spectra&startLevel=3');
  await waitForScene(page, 'Game');
  const stats: RenderStats = await page.evaluate(async () => {
    const { renderStats, waitForRender } = window.__SPACE_EXPLORER_BROWSER_HARNESS__!;
    await waitForRender();
    renderStats.reset();
    // Orbit, the ash, then open ground. Each call stops the clock there and draws one frame.
    for (const seconds of [50, 56, 62]) window.spectraFlight!(seconds);
    return renderStats.read();
  });
  expect(stats.shaderCompiles).toBe(0);
  expect(stats.maxDrawCalls).toBeLessThanOrEqual(MAX_DRAW_CALLS_PER_FRAME);
  assertNoBrowserErrors();
});
