import type { CDPSession, Locator, Page } from '@playwright/test';
import { getLevelConfig } from '../../src/config/LevelsConfig';
import { regions } from '../../src/config/regions';
import { surfaces } from '../../src/config/surfaces';
import { crossings } from '../../src/systems/exploration/survey';
import type { BrowserHarnessApi } from '../../src/browserHarness';

type Resources = ReturnType<BrowserHarnessApi['renderStats']['resources']>;

function state() {
  const { snapshot, renderStats } = window.__SPACE_EXPLORER_BROWSER_HARNESS__!;
  const { canvas, runtimePerformance, activeScenes } = snapshot();
  return { canvas, runtimePerformance, activeScenes, resources: renderStats.resources(), combat: renderStats.combat() };
}

async function frames(page: Page, count: number, sampling?: { resetHz?: number; everyFrame?: boolean }) {
  return page.evaluate(
    async ({ count, sampling }) => {
      const harness = window.__SPACE_EXPLORER_BROWSER_HARNESS__!;
      let timer: number;
      const stalled = new Promise<never>((_, reject) => {
        timer = window.setTimeout(() => reject(Error('Renderer stalled')), Math.max(count * 500, 30000));
      });
      try {
        // Keep both boundaries in the page so protocol latency cannot add frames.
        if (sampling?.resetHz) harness.renderStats.reset(sampling.resetHz, sampling.everyFrame);
        const sample = async () => {
          for (let i = 0; i < count; i++) await harness.waitForRender();
        };
        await Promise.race([sample(), stalled]);
        return sampling ? harness.renderStats.read() : null;
      } finally {
        window.clearTimeout(timer!);
      }
    },
    { count, sampling }
  );
}

const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: typeof name === 'string' });

async function atlas(page: Page, world: number) {
  const name = getLevelConfig(world).planetName;
  await button(page, 'Planetary Atlas').click();
  await button(page, name).click();
  return button(page, 'Land on ' + name);
}

async function fly(page: Page, entry: Locator) {
  await entry.click();
  await page.locator('.approach__row').nth(1).click();
  await button(page, /Fly to /).click();
}

async function land(page: Page, entry: Locator) {
  await fly(page, entry);
  await button(page, 'Skip landing').click();
  await button(page, 'Recall').waitFor();
}

/** Separate fixed, fully resident GPU workloads from the live streaming and reversal route. */
export async function resident(page: Page, level: number, count: number, hz: number) {
  await fly(page, await atlas(page, level));
  await page.waitForFunction((level) => window.spectraSurface?.level === level, level);
  const runs = [];
  for (const [route, offset] of [
    ['west', -840],
    ['dissolve', 0],
    ['east', 840],
  ] as const) {
    await page.evaluate((x) => window.spectraSurface!.pin(12.5, x), crossings[0] + offset);
    await page.waitForFunction(
      () => {
        const surface = window.spectraSurface!;
        surface.advance(0);
        const [west, east] = surface.widths();
        return west === 4096 && east === 4096;
      },
      null,
      { timeout: 15000 }
    );
    const pose = await page.evaluate(() => window.spectraSurface!.expose(12.5, 8));
    await frames(page, 8);
    const before = await page.evaluate(state);
    const stats = await frames(page, count + 1, { resetHz: hz, everyFrame: true });
    const after = await page.evaluate(state);
    if (!stats?.gpuSamples) throw Error(`No valid GPU timers at ${route}`);
    if (
      pose.time !== 8 ||
      pose.x !== crossings[0] + offset ||
      stats.intervals !== count ||
      !stats.totalDrawCalls ||
      stats.uploads ||
      stats.shaderCompiles ||
      stats.qualityChanges.length !== 1 ||
      stats.qualityChanges[0].pressure !== 0 ||
      stats.qualityChanges[0].width !== 3840 ||
      stats.qualityChanges[0].height !== 2160 ||
      [before, after].some(({ resources: { surface } }) =>
        ['surface-sky', 'surface-front', 'surface-sky-light'].some((key) => surface[key] !== 4096)
      )
    )
      throw Error(`Unstable 4K Ultra workload at ${route}`);
    runs.push({ route, mobile: false, level, pose, before, after, stats, crossings: [] });
  }
  return runs;
}

async function drive(page: Page, cdp: CDPSession, mobile: boolean, direction: 'left' | 'right', destination: string) {
  const key = direction === 'left' ? 'a' : 'd';
  if (mobile) {
    const touchPoints = [];
    for (const control of [new RegExp(`^(Drive|Fly) ${direction}$`), 'Boost']) {
      const box = await button(page, control).boundingBox();
      if (!box) throw Error(`Missing ${control}`);
      touchPoints.push({ x: box.x + box.width / 2, y: box.y + box.height / 2, id: touchPoints.length });
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints });
  } else {
    await page.keyboard.down(key);
    await page.keyboard.down('Space');
  }
  try {
    await page.locator('.field__identity').getByText(destination, { exact: true }).waitFor({ state: 'attached' });
  } finally {
    if (mobile) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    else {
      await page.keyboard.up('Space');
      await page.keyboard.up(key);
    }
  }
}

export async function play(
  page: Page,
  cdp: CDPSession,
  mobile: boolean,
  route: 'approach' | 'combat' | 'setpiece' | 'exploration',
  level: number,
  count: number,
  hz: number,
  at = 84
) {
  const combat = route !== 'exploration';
  const [coast, front] = regions[surfaces[level - 1].event];
  if (combat) {
    await page.waitForFunction(() => !!window.__SPACE_EXPLORER_BROWSER_HARNESS__!.renderStats.combat());
    if (mobile) await page.touchscreen.tap(195, 700);
    if (route === 'setpiece')
      await page.evaluate((at) => {
        window.spectraFlight!(at);
        window.__SPACE_EXPLORER_BROWSER_HARNESS__!.wake();
      }, at);
    if (route === 'combat')
      await page.waitForFunction(
        () => (window.__SPACE_EXPLORER_BROWSER_HARNESS__!.renderStats.combat()?.enemies ?? 0) > 0
      );
  } else {
    await land(page, await atlas(page, level));
    await page.locator('.field__identity').getByText(front, { exact: true }).waitFor({ state: 'attached' });
  }
  const before = await page.evaluate(state);
  if (!combat) {
    await page.evaluate((hz) => window.__SPACE_EXPLORER_BROWSER_HARNESS__!.renderStats.reset(hz), hz);
    await drive(page, cdp, mobile, 'left', coast);
    await drive(page, cdp, mobile, 'right', front);
  }
  const stats = combat
    ? await frames(page, (route === 'approach' ? hz : count) + 1, { resetHz: hz })
    : await frames(page, 15, {});
  const after = await page.evaluate(state);
  if (!stats?.intervals || !stats.totalDrawCalls) throw Error('Empty render sample');
  if (combat) {
    if (!before.combat || after.combat?.level !== level || after.combat.seconds <= before.combat.seconds)
      throw Error('Sector stopped or changed during combat');
  } else if (!after.resources.surface['surface-front'] || !after.resources.surface['surface-sky']) {
    throw Error('Missing regional painting after crossing');
  }
  return { route, mobile, level, before, after, stats, crossings: combat ? [] : [front, coast, front] };
}

async function checkpoint(page: Page, cdp: CDPSession) {
  // The Atlas intentionally pauses Phaser. Wait for browser paints, not game frames.
  await page.evaluate(
    () => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
  );
  await cdp.send('HeapProfiler.collectGarbage');
  const { usedSize, backingStorageSize } = await cdp.send('Runtime.getHeapUsage');
  const { nodes, jsEventListeners } = await cdp.send('Memory.getDOMCounters');
  const resources = await page.evaluate(() => window.__SPACE_EXPLORER_BROWSER_HARNESS__!.renderStats.resources());
  return { heapBytes: usedSize, backingBytes: backingStorageSize, nodes, jsEventListeners, ...resources };
}

type Checkpoint = Resources & { heapBytes: number; backingBytes: number; nodes: number; jsEventListeners: number };
export function delta(before: Checkpoint, after: Checkpoint) {
  return {
    heapBytes: after.heapBytes - before.heapBytes,
    backingBytes: after.backingBytes - before.backingBytes,
    nodes: after.nodes - before.nodes,
    jsEventListeners: after.jsEventListeners - before.jsEventListeners,
    textures: after.textures - before.textures,
    buffers: after.buffers - before.buffers,
    decodedBytes: after.decodedBytes - before.decodedBytes,
    estimatedBytes: after.estimatedBytes - before.estimatedBytes,
    framebuffers: after.framebuffers - before.framebuffers,
  };
}

export async function memory(page: Page, cdp: CDPSession, world: number, cycles: number) {
  const entry = await atlas(page, world);
  await entry.waitFor();
  const baseline = await checkpoint(page, cdp);
  const visits = [];
  for (let i = 0; i < cycles; i++) {
    await land(page, entry);
    await frames(page, 30);
    const landed = await checkpoint(page, cdp);
    if (!landed.surface['surface-front']) throw Error('Landing did not load the requested region');
    await button(page, 'Recall').click();
    await button(page, 'Skip departure').click();
    await entry.waitFor();
    const returned = await checkpoint(page, cdp);
    visits.push({ landed, returned, cleanup: delta(landed, returned), retained: delta(baseline, returned) });
  }
  // Exclude the first load's module and shader caches from repeated-visit growth.
  return { baseline, visits, growth: delta(visits[0].returned, visits[visits.length - 1].returned) };
}
