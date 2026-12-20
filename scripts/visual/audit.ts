import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium, type Page } from '@playwright/test';
import { createServer } from 'vite';
import { getLevelConfig, getTotalLevels, isLastLevel } from '../../src/config/LevelsConfig';
import { trails } from '../../src/config/trails';
import { VISUAL_QUALITY_STORAGE_KEY } from '../../src/config/visualQuality';
import { hourForPhase } from '../../src/systems/exploration/fieldTrip';
import { crossings, offsetTo } from '../../src/systems/exploration/survey';
import { inspect, pacing } from './metrics';
import { eyeHour, ferryShots, plan, turnTimes } from './plan';

const options = plan(process.argv.slice(2));
const wants = (scope: string) => options.scopes.includes(scope);
const results: object[] = [];
const failures: string[] = [];
const seed = 18;

async function setup(page: Page, quality: string, label: string) {
  page.setDefaultTimeout(45000);
  await page.addInitScript(
    ({ key, quality, total, ferry, still }) => {
      performance.setResourceTimingBufferSize(4000);
      localStorage.setItem(key, quality === 'ultra' ? 'ultra-hd' : quality);
      localStorage.setItem('space-explorer.homecoming.v1', 'true');
      const horizons = Array(total).fill(48);
      if (ferry) horizons[0] |= 1; // The first Horizons bit records the completed wonder.
      localStorage.setItem('space-explorer.horizons.v1', JSON.stringify(horizons));
      if (still) localStorage.setItem('space-explorer.backgroundMotion.v1', '"still"');
      localStorage.setItem('space-explorer.radio.v1', '"off"');
    },
    {
      key: VISUAL_QUALITY_STORAGE_KEY,
      quality,
      total: getTotalLevels(),
      ferry: label.endsWith('-ferry'),
      still: label.endsWith('-still'),
    }
  );
}

async function capture(page: Page, id: string, state: object = {}) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
  });
  const file = id + '.png';
  const png = await page.screenshot({ path: join(options.out, file), animations: 'disabled' });
  const baseline = options.baseline ? await readFile(join(options.baseline, file), 'base64') : undefined;
  const pixels = await page.evaluate(inspect, { png: png.toString('base64'), baseline });
  const diagnostics = await page.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>('#game-root > canvas')!;
    const gl = canvas.getContext('webgl2') ?? canvas.getContext('webgl');
    const debug = gl?.getExtension('WEBGL_debug_renderer_info');
    const { runtimePerformance, canvas: size, activeScenes } = window.__SPACE_EXPLORER_BROWSER_HARNESS__!.snapshot();
    return {
      runtimePerformance,
      size,
      activeScenes,
      gl: gl?.getError(),
      gpu: debug ? gl?.getParameter(debug.UNMASKED_RENDERER_WEBGL) : null,
      plates: window.spectraSurface?.widths(),
      hd: performance
        .getEntriesByType('resource')
        .map((e) => new URL(e.name).pathname)
        .filter((path) => path.startsWith('/assets/hd/')),
    };
  });
  if (diagnostics.gl !== 0) pixels.issues.push(`WebGL error ${diagnostics.gl}`);
  if (pixels.changed !== undefined && pixels.changed > options.tolerance)
    pixels.issues.push(`changed fraction ${pixels.changed}`);
  for (const issue of pixels.issues) failures.push(`${id}: ${issue}`);
  results.push({ file, state, pixels, ...diagnostics });
  console.log(file, pixels.issues.join(', '));
}

async function enter(page: Page, level: number, region: number, live = false) {
  const name = getLevelConfig(level).planetName;
  const click = (name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' }).click();
  await click('Planetary Atlas');
  await click(name);
  await click(`Land on ${name}`);
  await page.locator('.approach__row').nth(region).click();
  await click(/Fly to /);
  if (live) {
    await click('Skip landing');
    await page.getByRole('button', { name: 'Recall', exact: true }).waitFor();
    return;
  }
  await page.waitForFunction(
    ([level, region]) => window.spectraSurface?.level === level && window.spectraSurface.region === region,
    [level, region]
  );
}

async function settle(page: Page, regions: number[]) {
  await page.waitForFunction(
    ({ regions, hd }) => {
      const surface = window.spectraSurface!;
      surface.advance(0);
      const widths = surface.widths();
      return regions.every((r) => widths[r] > 0 && (!hd || widths[r] >= 3072));
    },
    { regions, hd: options.hd },
    { timeout: 10000 }
  );
  // Give an optional background upgrade time to decode even without a strict HD gate.
  for (let i = 0; i < 5; i++)
    await page.evaluate(async () => {
      window.spectraSurface!.advance(0);
      await window.__SPACE_EXPLORER_BROWSER_HARNESS__!.waitForRender();
    });
}

async function drive(page: Page, id: string, centre: number, regions: number[], hour: number) {
  const radius = regions.length === 1 ? 290 : 840;
  await page.evaluate(([hour, x]) => window.spectraSurface!.place(hour, x), [hour, centre - radius]);
  await settle(page, regions);
  for (const direction of [1, -1]) {
    const key = direction === 1 ? 'd' : 'a';
    await page.keyboard.down(key);
    await page.keyboard.down('Space');
    for (const [i, target] of [-0.5, 0, 0.5, 1].entries()) {
      let pose;
      for (let step = 0; step < 120; step++) {
        pose = await page.evaluate(() => window.spectraSurface!.advance(6));
        if (direction * offsetTo(centre, pose.x) >= target * radius) break;
      }
      if (!pose || !(direction * pose.speed > 0 && direction * offsetTo(centre, pose.x) >= target * radius))
        throw Error('Rover stalled');
      await capture(page, `${id}-${direction === 1 ? 'east' : 'west'}-${i}`, pose);
    }
    await page.keyboard.up('Space');
    await page.keyboard.up(key);
  }
}

async function measure(page: Page, id: string) {
  await page.keyboard.down('d');
  await page.keyboard.down('Space');
  const gaps = await page.evaluate(async (count) => {
    const times: number[] = [];
    const sample = async () => {
      for (let i = 0; i <= count; i++) {
        await window.__SPACE_EXPLORER_BROWSER_HARNESS__!.waitForRender();
        times.push(performance.now());
      }
      return times.slice(1).map((t, i) => t - times[i]);
    };
    const timeout = new Promise<never>((_, reject) => {
      setTimeout(() => reject(Error('Renderer stalled')), Math.max(30000, count * 500));
    });
    return Promise.race([sample(), timeout]);
  }, options.frames);
  await page.keyboard.up('Space');
  await page.keyboard.up('d');
  await capture(page, id, { pacing: pacing(gaps), gaps });
}

type Run = (label: string, action: (page: Page, id: string) => Promise<void>, startLevel?: number) => Promise<void>;
function expose(page: Page, hour: number, seconds: number) {
  return page.evaluate(({ hour, seconds }) => window.spectraSurface!.expose(hour, seconds), { hour, seconds });
}

async function cinematic(run: Run) {
  if (wants('ferry'))
    await run('l1-r0-ferry', async (page, id) => {
      await enter(page, 1, 0);
      await page.evaluate(() => window.spectraSurface!.pin(0, -1650));
      await settle(page, [0]);
      for (const [name, hour, seconds] of ferryShots) {
        const pose = await expose(page, hour, seconds);
        if (!pose.returning || pose.time !== seconds) throw Error('Expected a moving return visit');
        await capture(page, `${id}-${name}`, pose);
      }
    });
  if (wants('cyclone'))
    for (const motion of ['glide', 'still'])
      await run(`l2-r1-cyclone-${motion}`, async (page, id) => {
        await enter(page, 2, 1);
        const { still, storm } = await page.evaluate((hour) => window.spectraSurface!.pin(hour), eyeHour);
        if (still !== (motion === 'still')) throw Error('Unexpected motion setting');
        await settle(page, [1]);
        if (still) {
          // Exercise the real Still update, rather than forcing the sky time to zero.
          for (const frames of [0, 6])
            await capture(
              page,
              `${id}-${frames}`,
              await page.evaluate((n) => window.spectraSurface!.advance(n), frames)
            );
          return;
        }
        for (const [i, seconds] of turnTimes(storm).entries())
          await capture(page, `${id}-${String(i).padStart(2, '0')}`, await expose(page, eyeHour, seconds));
      });
  if (wants('crossing'))
    await run('l2-r0-crossing', async (page, id) => {
      await enter(page, 2, 0);
      await page.evaluate((hour) => window.spectraSurface!.pin(hour), eyeHour);
      await drive(page, id, crossings[0], [0, 1], eyeHour);
    });
}

async function routes(run: Run) {
  if (options.mode === 'cinematic') return cinematic(run);
  if (wants('menu'))
    await run('menu', async (page, id) => {
      await page.getByRole('button', { name: 'Planetary Atlas' }).waitFor();
      await capture(page, id);
    });
  if (wants('cave')) {
    const [west, east] = trails.shoal.span;
    const pier = (west + east) / 2;
    for (const phase of options.phases)
      await run(`l1-r0-cave-${phase.name}`, async (page, id) => {
        await enter(page, 1, 0);
        const hour = hourForPhase(phase.index);
        for (const offset of [-901, 901]) {
          const centre = pier + offset;
          const bank = id + (offset < 0 ? '-left' : '-right');
          for (const tide of [0, 0.5, 1]) {
            await page.evaluate(({ hour, centre, tide }) => window.spectraSurface!.place(hour, centre, tide), {
              hour,
              centre,
              tide,
            });
            await settle(page, [0]);
            await capture(page, bank + '-tide-' + tide, { hour, centre, tide });
          }
          await drive(page, bank, centre, [0], hour);
        }
      });
  }
  for (const level of options.levels) {
    if (wants('orbit'))
      await run(`l${level}-${isLastLevel(level) ? 'victory' : 'intermission'}`, async (page, id) => {
        await page.getByRole('button', { name: 'Planetary Atlas' }).waitFor();
        await page.evaluate((level) => window.__SPACE_EXPLORER_BROWSER_HARNESS__!.showPlanetIntermission(level), level);
        if (isLastLevel(level)) await page.getByRole('heading', { name: 'MISSION COMPLETE' }).waitFor();
        else await page.getByRole('region', { name: 'Planet intermission' }).waitFor();
        await capture(page, id);
      });
    if (['play', 'combat', 'orbit'].some(wants))
      await run(
        `l${level}`,
        async (page, id) => {
          await page.waitForFunction(() => window.__SPACE_EXPLORER_BROWSER_HARNESS__?.snapshot().levelProgress != null);
          for (const stage of ['play', 'combat', 'mid', 'final'] as const) {
            if (!wants(stage === 'mid' || stage === 'final' ? 'orbit' : stage)) continue;
            const state = await page.evaluate((stage) => window.spectraFlight!(stage), stage);
            if (state.level !== level || (stage === 'combat' && !state.enemies))
              throw Error(`Invalid ${stage} checkpoint`);
            await capture(page, `${id}-${stage}`, state);
          }
        },
        level
      );
    for (const region of options.regions) {
      const label = `l${level}-r${region}`;
      if (wants('perf'))
        await run(`${label}-perf`, async (page, id) => {
          await enter(page, level, region, true);
          await measure(page, id);
        });
      if (wants('surface') || wants('landing') || wants('storm'))
        await run(label, async (page, id) => {
          await enter(page, level, region);
          if (wants('landing')) {
            await page.evaluate(() => window.spectraSurface!.descent(0.48));
            await capture(page, id + '-landing');
          }
          if (wants('storm')) {
            await page.evaluate(() => window.spectraSurface!.place(12, undefined, undefined, true));
            await settle(page, [region]);
            await capture(page, id + '-storm');
          }
          if (wants('surface'))
            for (const phase of options.phases) {
              const hour = hourForPhase(phase.index);
              await page.evaluate((hour) => window.spectraSurface!.place(hour), hour);
              await settle(page, [region]);
              await capture(page, `${id}-${phase.name}`, { hour });
            }
        });
      for (const phase of options.phases) {
        const hour = hourForPhase(phase.index);
        if (wants('travel'))
          await run(`${label}-travel-${phase.name}`, async (page, id) => {
            await enter(page, level, region);
            await drive(page, id, crossings[region], [region, (region + 1) % 3], hour);
          });
      }
    }
  }
}

async function main() {
  if (options.list) {
    console.log(JSON.stringify(options, null, 2));
    return;
  }
  await mkdir(options.out, { recursive: true });
  const server = await createServer({
    server: { host: '127.0.0.1', port: 0, watch: null, hmr: false },
    logLevel: 'error',
  });
  try {
    await server.listen();
    const url = server.resolvedUrls!.local[0];
    const browser = await chromium.launch({
      args: options.metal ? ['--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'] : [],
    });
    try {
      for (const viewport of options.sizes)
        for (const quality of options.qualities) {
          await routes(async (label, action, startLevel) => {
            const scale = options.dpr === 1 ? '' : '@' + options.dpr;
            const id = `${viewport.width}x${viewport.height}${scale}-${quality}-${label}`;
            const page = await browser.newPage({
              viewport,
              deviceScaleFactor: options.dpr,
              hasTouch: viewport.width < 900,
            });
            const fail = (reason: string) => failures.push(`${id}: ${reason.slice(0, 600)}`);
            page.on('pageerror', (error) => fail(error.message));
            page.on('console', (message) => {
              if (message.type() === 'error' || /GL_INVALID|shader.*(fail|invalid|error)/i.test(message.text()))
                fail(message.text());
            });
            page.on('response', (response) => {
              if (response.status() >= 400) fail(`${response.status()} ${response.url()}`);
            });
            page.on('requestfailed', (request) => {
              if (request.failure()?.errorText !== 'net::ERR_ABORTED') fail(request.url());
            });
            try {
              await setup(page, quality, label);
              await page.goto(
                `${url}?browserHarness=1&seed=${seed}${label.endsWith('-perf') ? '' : '&spectra'}${startLevel ? `&startLevel=${startLevel}` : ''}`
              );
              await page.waitForFunction(() => !!window.__SPACE_EXPLORER_BROWSER_HARNESS__);
              await action(page, id);
            } catch (error) {
              fail(String(error));
              console.error(id, error);
            } finally {
              await page.close();
              await writeFile(
                join(options.out, 'report.json'),
                JSON.stringify({ options, seed, chromium: browser.version(), results, failures }, null, 2)
              );
            }
          });
        }
    } finally {
      await browser.close();
    }
  } finally {
    await server.close();
  }
  console.log(`${results.length} frames, ${failures.length} failures. ${options.out}`);
  if (failures.length || !results.length) process.exitCode = 1;
}
await main();
