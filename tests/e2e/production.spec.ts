import { destinations } from '../../src/config/destinations';
import { fleetCatalog } from '../../src/config/fleetCatalog';
import { PLANET_INTERMISSION_PROFILES } from '../../src/config/planetProfiles';
import { shaders } from '../../src/config/shaders';
import { SFX } from '../../src/systems/audio/sfx/recipes';
import { EXPEDITION } from '../../src/config/expedition';
import { CROSSINGS } from '../../src/config/crossings';
import { test, expect } from '@playwright/test';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { build, preview } from 'vite';
import { story } from '../../src/config/story/catalog';
import { LEVELS } from '../../src/config/levels/registry';
import { SECTOR_PATHS } from '../../src/config/flightPaths';
import { dailyStart, utcDay } from '../../src/systems/expedition/modes';
import { horizonKey } from '../../src/systems/flight/passage';
import { checkDelivery, delivery } from '../../scripts/perf/delivery';
import { seedHash } from '../../src/utils/seededRandom';

// Exercise the full Auto renderer at a smaller 16:9 size. Software WebGL
// must deliver frames for Playwright to verify button stability between retries.
test.use({ viewport: { width: 800, height: 450 } });

// Only this shard builds the release app. Never reuse dist or inject the development harness.
test('release campaign recovers from a lost download and boots every expedition @desktop-only @webkit', async ({
  context,
  browserName,
}, info) => {
  test.setTimeout(180_000);
  context.setDefaultTimeout(25000);
  const outDir = info.outputPath('site');
  await build({ build: { outDir }, logLevel: 'error' });
  const assets = join(outDir, 'assets');
  const files = await readdir(assets);
  for (const name of files.filter((file) => file.endsWith('.js'))) {
    expect(await readFile(join(assets, name), 'utf8'), name).not.toMatch(
      /__SPACE_EXPLORER_BROWSER_HARNESS__|spectraSurface|spectraFlight/
    );
  }
  const campaigns = files.filter((name) => /^campaign-.*\.json$/.test(name));
  expect(campaigns).toHaveLength(1);
  expect(JSON.parse(await readFile(join(assets, campaigns[0]), 'utf8'))).toEqual(
    JSON.parse(
      JSON.stringify({
        levels: LEVELS,
        fleetCatalog,
        story,
        paths: SECTOR_PATHS,
        sites: EXPEDITION,
        crossings: CROSSINGS,
        shaders,
        sounds: SFX,
        planets: PLANET_INTERMISSION_PROFILES,
      })
    )
  );
  const charts = files.filter((name) => /^destinations-.*\.json$/.test(name));
  expect(charts).toHaveLength(1);
  expect(JSON.parse(await readFile(join(assets, charts[0]), 'utf8'))).toEqual(JSON.parse(JSON.stringify(destinations)));
  const images = new Set(await readdir(join(assets, 'planets')));
  for (const [i, { paths, weather }] of SECTOR_PATHS.entries()) {
    const level = i + 1;
    const keys = [`planet-${String(level).padStart(2, '0')}`, `weather-${weather.field}`];
    if (level > 1) keys.push(`nebula-${level}`);
    if (paths.some((p) => p.track === 'horizon')) keys.push(horizonKey(level));
    for (const name of keys) expect(images.has(name + '.webp'), `Missing ${name} in sector ${level}`).toBe(true);
  }
  const server = await preview({ build: { outDir }, preview: { host: '127.0.0.1', port: 0 }, logLevel: 'error' });
  try {
    const address = server.httpServer.address();
    if (!address || typeof address === 'string') throw new Error('Preview has no port');
    const url = `http://127.0.0.1:${address.port}/`;
    const errors: string[] = [];
    const lazy = new Set<string>();
    const interrupted = new Set<string>();
    context.on('request', (request) => {
      const path = new URL(request.url()).pathname;
      if (/Surface-(expedition|atlasFilm)-/.test(path)) lazy.add(path);
    });
    context.on('weberror', (event) => errors.push(event.error().message));
    context.on('response', (response) => {
      if (response.status() === 404 && interrupted.has(response.url())) return;
      if (response.status() >= 400) errors.push(response.status() + ' ' + response.url());
    });
    await test.step('Cold deck and immediate launch fit their delivery budgets', async () => {
      const cold = await context.newPage();
      const requests: string[] = [];
      cold.on('request', (request) => requests.push(new URL(request.url()).pathname));
      await cold.goto(url);
      const launch = cold.getByRole('button', { name: 'NEW RUN' });
      await launch.waitFor();
      const deck = await delivery(cold);
      expect(requests.some((url) => /\/(?:music\/|shipyard\/scout|planets\/ice-plane)/.test(url))).toBe(false);
      await launch.click();
      await cold.getByRole('button', { name: 'Skip intro' }).click();
      await cold.locator('.signature').waitFor();
      checkDelivery(deck, await delivery(cold));
      expect(requests).toContain('/assets/shipyard/scout.webp');
      await cold.close();
    });
    const page = await context.newPage();
    await page.route('**/campaign-*.json', (route) => route.abort());
    await page.goto(url);
    await page.getByRole('button', { name: 'Retry campaign' }).waitFor();
    await page.unroute('**/campaign-*.json');
    // A valid but stale catalogue must also fail before a single table is installed.
    await page.route('**/campaign-*.json', async (route) => {
      const response = await route.fetch();
      const data = await response.json();
      data.sites[0].log = 'stale';
      await route.fulfill({ response, json: data });
    });
    const first = await page.getByRole('button', { name: 'Retry campaign' }).elementHandle();
    await first.click();
    await first.waitForElementState('hidden');
    await page.getByRole('button', { name: 'Retry campaign' }).waitFor();
    await page.unroute('**/campaign-*.json');
    await page.getByRole('button', { name: 'Retry campaign' }).click();
    await expect(page.getByRole('button', { name: 'NEW RUN' })).toBeVisible();
    expect(
      await page.evaluate(() =>
        performance
          .getEntriesByType('resource')
          .some((entry) => /\/(?:SurfaceScene-|destinations-|surfaces\/|regions\/|flight\/)/.test(entry.name))
      )
    ).toBe(false);
    await test.step('Atlas retries a lost destination catalogue without a page reload', async () => {
      const open = page.getByRole('button', { name: 'Planetary Atlas' });
      await page.evaluate(() => localStorage.setItem('space-explorer.atlas.v1', '[0,1]'));
      const css = '**/SurfaceScene-*.css';
      const common = '**/Surface-common-*.js';
      await page.route(common, (route) => route.abort());
      await page.route(css, (route) => route.abort());
      await open.click();
      const error = page.getByRole('alert').filter({ hasText: 'Unable to open Surface' });
      await expect(error).toBeVisible();
      await page.unroute(css);
      await page.unroute(common);
      await page.route('**/SurfaceScene-*.js', (route) => route.abort());
      const stylesheet = page.waitForResponse(css);
      const shared = page.waitForResponse(common);
      const canonical = page.waitForEvent('requestfailed', (r) => /\/SurfaceScene-[^/]+\.js$/.test(r.url()));
      await open.click();
      expect((await stylesheet).ok()).toBe(true);
      expect((await shared).ok()).toBe(true);
      await canonical;
      await page.unroute('**/SurfaceScene-*.js');
      await page.route('**/destinations-*.json', (route) => route.abort());
      const retried = page.waitForRequest(/\/SurfaceScene-[^/]+\.js\?retry=\d+$/);
      await open.click();
      await retried;
      const retry = page.getByRole('button', { name: 'Try again' });
      await expect(retry).toBeFocused();
      await expect(page.getByRole('dialog')).toContainText('Map could not be loaded');
      await page.keyboard.press('s');
      await expect(page.getByRole('button', { name: 'Return', exact: true })).toBeFocused();
      await expect(error).toBeHidden();
      await page.unroute('**/destinations-*.json');
      await page.keyboard.press('ArrowUp');
      await expect(retry).toBeFocused();
      await page.keyboard.press('Enter');
      const land = page.getByRole('button', { name: 'Land on Lumen Gate' });
      await expect(land).toBeVisible();
      expect(lazy.size).toBe(0);
      await page.getByRole('button', { name: 'Mira Shoal', exact: true }).click();
      const mira = page.getByRole('button', { name: 'Land on Mira Shoal' });
      await mira.click();
      const code = '**/Surface-expedition-*.js*';
      const failures: string[] = [];
      await page.route(code, (route) => {
        interrupted.add(route.request().url());
        failures.push(new URL(route.request().url()).search);
        return route.fulfill({ status: 404, body: 'Missing after deployment' });
      });
      // The living wonder is optional. It fails quietly here and must come back with the network.
      const wonder = '**/Wonder-leviathan-*.js*';
      await page.route(wonder, (route) => {
        interrupted.add(route.request().url());
        return route.fulfill({ status: 404, body: 'Missing after deployment' });
      });
      await page.getByRole('button', { name: /Fly to / }).click();
      const retryLanding = async (competingActions = false) => {
        await expect(retry).toBeFocused({ timeout: 25000 });
        await expect(page.getByRole('dialog')).toContainText('Landing code could not be loaded');
        const previous = await retry.elementHandle();
        if (competingActions) {
          // Phaser applies restarts on the next frame. The first choice must win.
          await retry.evaluate((button: HTMLButtonElement) => {
            button.click();
            button.click();
            button.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, code: 'Escape' }));
          });
        } else await retry.click();
        await previous.waitForElementState('hidden');
      };
      await retryLanding(true);
      await retryLanding();
      const back = page.getByRole('button', { name: 'Return', exact: true });
      await expect(retry).toBeFocused();
      expect(failures).toEqual(['', '?retry=1', '?retry=1']);
      await back.click();
      await mira.click();
      await page.getByRole('button', { name: /Fly to / }).click();
      await retryLanding();
      await expect(retry).toBeFocused({ timeout: 25000 });
      expect(failures).toEqual(['', '?retry=1', '?retry=1', '?retry=1', '?retry=1']);
      await page.unroute(code);
      await page.unroute(wonder);
      const revived = page.waitForRequest(
        (r) => r.resourceType() === 'script' && /\/Wonder-leviathan-[^/]+\.js\?retry=\d+$/.test(r.url())
      );
      const recovered = page.waitForRequest(/\/Surface-expedition-[^/]+\.js\?retry=1$/);
      const clouds = page.waitForRequest('**/regions/cyclones.webp');
      await page.route('**/regions/cyclones.webp', (route) => route.abort());
      await retryLanding();
      await recovered;
      await revived;
      await clouds;
      await page.getByRole('button', { name: 'Skip landing' }).click();
      await expect(page.getByRole('button', { name: 'Fly right' })).toBeVisible();
      await page.getByRole('button', { name: 'Recall', exact: true }).click();
      await page.getByRole('button', { name: 'Skip departure' }).click();
      await page.getByRole('button', { name: 'Lumen Gate', exact: true }).click();
      await land.click();
      await page.getByRole('button', { name: /Fly to / }).click();
      await page.getByRole('button', { name: 'Skip landing' }).click();
      await expect(page.getByRole('button', { name: 'Drive right' })).toBeVisible();
      expect([...lazy]).toEqual([expect.stringContaining('Surface-expedition-')]);
      await page.keyboard.press('p');
      const photo = page.getByRole('dialog', { name: 'Photo mode' });
      await expect(photo).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(photo).toBeHidden();
      await page.getByRole('button', { name: 'Recall', exact: true }).click();
      await page.getByRole('button', { name: 'Skip departure' }).click();
      await page.getByRole('button', { name: 'Menu', exact: true }).click();
      await page.getByRole('button', { name: 'NEW RUN' }).waitFor();
    });
    await page.close();

    await test.step('Unusable scripts eventually offer only a safe return', async () => {
      const atlas = await context.newPage();
      await atlas.emulateMedia({ reducedMotion: 'reduce' });
      const scripts: string[] = [];
      await atlas.route('**/Surface-expedition-*.js*', (route) => {
        if (route.request().resourceType() === 'fetch') return route.continue();
        scripts.push(new URL(route.request().url()).search);
        return route.abort();
      });
      await atlas.goto(url);
      await atlas.getByRole('button', { name: 'Planetary Atlas' }).click();
      const land = atlas.getByRole('button', { name: 'Land on Lumen Gate' });
      await land.click();
      await atlas.getByRole('button', { name: /Fly to / }).click();
      const retry = atlas.getByRole('button', { name: 'Try again' });
      await retry.click();
      await retry.click();
      await expect(atlas.getByRole('dialog')).toContainText('Landing code unavailable in this tab.');
      await expect(retry).toHaveCount(0);
      expect(scripts).toEqual(['', '?retry=1', '?retry=2']);
      await atlas.keyboard.press('Escape');
      await land.waitFor();
      await atlas.close();
    });

    await test.step('A static child can fail even after its dependency check passed', async () => {
      const deck = await context.newPage();
      const open = deck.getByRole('button', { name: 'Planetary Atlas' });
      const alert = deck.getByRole('alert');
      const scripts: string[] = [];
      deck.on('request', (request) => {
        if (request.resourceType() === 'script' && /\/SurfaceScene-.*\.js/.test(request.url()))
          scripts.push(new URL(request.url()).search);
      });
      const common = '**/Surface-common-*.js';
      await deck.route(common, (route) =>
        route.request().resourceType() === 'fetch' ? route.continue() : route.abort()
      );
      await deck.goto(url);
      await open.click();
      await expect(alert).toContainText('Try again.');
      await deck.unroute(common);
      if (browserName === 'webkit') {
        // WebKit retains the failed child even though the next parent URL is fresh.
        const first = await alert.elementHandle();
        await open.click();
        await first.waitForElementState('hidden');
        await expect(alert).toContainText('Try again.');
        await open.click();
        await expect(alert).toContainText('Surface unavailable in this tab.');
        expect(scripts).toEqual(['', '?retry=1', '?retry=2']);
      } else {
        await open.click();
        await deck.getByRole('button', { name: 'Land on Lumen Gate' }).waitFor();
        expect(scripts).toEqual(['', '?retry=1']);
      }
      await deck.close();
    });

    await test.step('Unusable flight code returns the intro to the deck', async () => {
      const intro = await context.newPage();
      const scripts: string[] = [];
      await intro.route('**/GameScene-*.js*', (route) => {
        if (route.request().resourceType() === 'fetch') return route.continue();
        scripts.push(new URL(route.request().url()).search);
        return route.abort();
      });
      await intro.goto(url);
      const start = intro.getByRole('button', { name: 'NEW RUN' });
      await start.click();
      await intro.getByRole('button', { name: 'Skip intro' }).click();
      const retry = intro.getByRole('button', { name: 'Retry game' });
      const alert = intro.getByRole('alert');
      // The idle warm-up may already have spent the first attempt.
      for (let i = 0; i < 2; i++) {
        await retry.or(alert).waitFor();
        if (await alert.isVisible()) break;
        await retry.click();
      }
      await expect(alert).toContainText('Game unavailable in this tab.');
      await expect(start).toBeEnabled();
      await expect(retry).toHaveCount(0);
      expect(scripts).toEqual(['', '?retry=1', '?retry=2']);
      await intro.close();
    });

    // Give each launch a fresh WebGL page. SwiftShader can stall on the
    // first combat frame after the Atlas has rendered a 3D landing.
    const campaign = await context.newPage();
    // Block the idle preload too. Keep this page alive across the failed import and retry.
    await campaign.route('**/GameScene-*.js*', (route) => route.abort());
    await campaign.goto(url);
    await test.step('The opening call has a caption and a decodable voice track', async () => {
      const [voice] = await Promise.all([
        campaign.waitForResponse((response) => new URL(response.url()).pathname === '/assets/voice/launch1.mp3'),
        campaign.getByRole('button', { name: 'NEW RUN' }).click(),
      ]);
      expect(voice.ok()).toBe(true);
      await expect(campaign.locator('.radio p')).toContainText('Control, this is Kestrel');
      const seconds = await campaign.evaluate(async (url) => {
        const audio = new OfflineAudioContext(1, 1, 32000);
        const data = await (await fetch(url)).arrayBuffer();
        return (await audio.decodeAudioData(data)).duration;
      }, voice.url());
      expect(seconds).toBeGreaterThan(1);
    });
    await test.step('Retry the interrupted flight without replaying the introduction', async () => {
      await campaign.getByRole('button', { name: 'Skip intro' }).click();
      const retry = campaign.getByRole('button', { name: 'Retry game' });
      await retry.waitFor();
      for (let i = 0; i < 4; i++) {
        const failed = campaign.waitForEvent('requestfailed', (r) => /\/GameScene-.*\.js\?retry=/.test(r.url()));
        await retry.click();
        await failed;
        await expect(retry).toBeFocused();
      }
      await campaign.unroute('**/GameScene-*.js*');
      await campaign.route('**/shipyard/scout.webp', (route) => route.abort());
      await retry.press('Enter');
      const artwork = campaign.getByRole('button', { name: 'Retry artwork' });
      await artwork.waitFor();
      await campaign.unroute('**/shipyard/scout.webp');
      await artwork.click();
      await expect(campaign.locator('.signature')).toBeVisible({ timeout: 25000 });
    });
    expect(errors).toEqual([]);
    await campaign.close();

    await test.step('Cold Continue resolves flight dependencies before loading orbit', async () => {
      const orbit = await context.newPage();
      const value = {
        base: seedHash('null'),
        stage: 'orbit',
        record: {
          version: 1,
          id: 'autosave',
          savedAt: '2026-01-01T00:00:00Z',
          playerState: { level: 14, upgrades: {}, runSeed: 7 },
        },
      };
      await orbit.addInitScript(
        (data) => {
          Object.defineProperty(window, 'requestIdleCallback', { value: () => 1 });
          Object.defineProperty(window, 'cancelIdleCallback', { value: () => {} });
          localStorage.setItem('space-explorer.crossing.v1.0', data);
        },
        JSON.stringify({ ...value, check: seedHash(JSON.stringify(value)) })
      );
      await orbit.goto(url);
      const resume = orbit.getByRole('button', { name: /^Continue AUTOSAVE.*Orbit/ });
      await resume.waitFor();
      const scripts: string[] = [];
      orbit.on('request', (request) => {
        if (request.resourceType() === 'script') scripts.push(new URL(request.url()).pathname);
      });
      await resume.click();
      await orbit.getByRole('button', { name: 'Finish crossing' }).waitFor();
      expect(scripts[0]).toMatch(/\/GameScene-/);
      expect(scripts.length).toBeGreaterThan(1);
      await orbit.close();
    });

    // Only the daily route depends on the date. Let the intro use real retry timestamps.
    const noon = new Date('2026-12-13T12:00:00Z');
    await context.clock.setFixedTime(noon);
    const launches = [
      ['Daily Expedition', dailyStart(utcDay(noon))],
      ['Endless Frontier', 4],
      ['New Game+', 1],
    ] as const;
    for (const [name, level] of launches) {
      await test.step(name, async () => {
        const flight = await context.newPage();
        await flight.goto(url);
        await flight.getByRole('button', { name: 'EXPEDITIONS' }).click();
        if (name === 'Daily Expedition') {
          await expect(flight.getByRole('button', { name: 'New Game+' })).toBeDisabled();
          await flight.evaluate(() => localStorage.setItem('space-explorer.homecoming.v1', 'true'));
        }
        const [weather] = await Promise.all([
          flight.waitForResponse('**/weather-*.webp'),
          flight.getByRole('button', { name, exact: true }).click(),
        ]);
        expect(weather.ok()).toBe(true);
        expect(new URL(weather.url()).pathname).toBe(
          `/assets/planets/weather-${SECTOR_PATHS[level - 1].weather.field}.webp`
        );
        // A responding pause overlay proves the compiled game made it through scene creation.
        await expect(async () => {
          if (!(await flight.getByRole('dialog', { name: 'Paused' }).isVisible()))
            await flight.keyboard.press('Escape', { delay: 80 });
          await expect(flight.getByRole('dialog', { name: 'Paused' })).toBeVisible({ timeout: 1200 });
        }).toPass({ timeout: 30000 });
        const save = flight.getByRole('button', { name: 'Save to SLOT 1' });
        if (name === 'New Game+') await expect(save).toBeEnabled();
        else await expect(save).toBeDisabled();
        await flight.close();
        expect(errors).toEqual([]);
      });
    }
  } finally {
    await server.close();
  }
});
