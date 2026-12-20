import { expect, mock, test } from 'bun:test';
import { SECTOR_PATHS } from '../src/config/flightPaths';
import { getLevelConfig } from '../src/config/LevelsConfig';
import { shipyardFor, shipyardAssetUrl } from '../src/config/shipyardSprites';
import { flightMoon, getPlanetPortraitUrl, MENU_PLANETS } from '../src/scenes/planetIntermission/planetPortraits';

class Renderer {
  constructor(private limit: number) {}
  getMaxTextureSize() {
    return this.limit;
  }
}
mock.module('phaser', () => ({ default: { Renderer: { WebGL: { WebGLRenderer: Renderer } } } }));
const { crossingLayers, queueFlightLayers, queueOrbitLayer } = await import('../src/scenes/shared/orbitLayers');

function loader(limit = 4096) {
  const files = new Map<string, string>();
  const image = mock((key: string, url: string) => files.set(key, url));
  const scene = {
    textures: { exists: (key: string) => files.has(key) },
    game: { canvas: { width: 1280, height: 720 } },
    renderer: new Renderer(limit),
    load: { image },
  };
  return { scene: scene as never, files, image };
}

test('only ring tracks fetch ice in flight and only dusty approaches fetch a plume', () => {
  for (const [index, sector] of SECTOR_PATHS.entries()) {
    for (const path of sector.paths) {
      const { scene, files } = loader();
      queueFlightLayers(scene, path, getLevelConfig(index + 1).terrain);
      expect(files.has('ice-plane')).toBe(path.track === 'rings');
      expect(files.has('plume')).toBe(['ash', 'dust'].includes(path.landmark));
      if (!index) expect([...files.keys()]).toEqual(['aurora']);
    }
  }
});

test('crossings can require ice independently of their flight track', () => {
  const levels = SECTOR_PATHS.map((_, i) => i + 1);
  expect(levels.filter((level) => crossingLayers(level).includes('ice-plane'))).toEqual([2, 4, 7, 9, 11, 12]);
  expect(levels.filter((level) => crossingLayers(level).includes('aurora'))).toEqual([1, 7, 13]);
});

test('additional standard sector artwork fits 1.5 MiB on every approach', async () => {
  for (const [i, sector] of SECTOR_PATHS.entries()) {
    const level = i + 1;
    const config = getLevelConfig(level);
    for (const path of sector.paths) {
      const { scene, files } = loader(2048);
      queueFlightLayers(scene, path, config.terrain);
      const urls = new Set(files.values());
      // The command deck, previous planet and permanent combat atlas are already resident.
      for (const planet of [level, flightMoon(level, path)]) {
        if (planet && planet !== level - 1 && !MENU_PLANETS.some((n) => n === planet))
          urls.add(getPlanetPortraitUrl(planet));
      }
      urls.add(`/assets/planets/weather-${sector.weather.field}.webp`);
      if (level > 1) urls.add(`/assets/planets/nebula-${level}.webp`);
      if (config.terrain === 'storm') urls.add('/assets/planets/storm.webp');
      if (config.terrain === 'vent' || path.encounters.includes('eruption')) urls.add('/assets/planets/eruption.webp');
      if (path.landmark === 'lens') urls.add('/assets/planets/singularity.webp');
      for (const { key, file } of shipyardFor(config.boss)) {
        if (!key.startsWith('boss-') || key === 'boss-barrage') continue;
        urls.add('/' + shipyardAssetUrl(file));
        urls.add('/' + shipyardAssetUrl(file, true));
      }
      let total = 0;
      for (const url of urls) {
        const file = Bun.file('public' + url);
        expect(await file.exists(), url).toBe(true);
        total += file.size;
      }
      expect(total, `${level}: ${path.name}`).toBeLessThanOrEqual(1.5 * 1024 * 1024);
    }
  }
});

test('orbital layers keep the texture limit, filenames and warm cache across scene changes', async () => {
  for (const limit of [2048, 3072]) {
    const { scene, files, image } = loader(limit);
    for (const key of ['ring-arc', 'ice-plane', 'stellar-dust', 'atmosphere', 'plume', 'aurora'] as const) {
      queueOrbitLayer(scene, key);
      queueOrbitLayer(scene, key);
      expect(await Bun.file(`public${files.get(key)}`).exists()).toBe(true);
    }
    expect(image).toHaveBeenCalledTimes(6);
    expect(files.get('ice-plane')).toBe(`/assets/planets/ice-plane${limit === 3072 ? '-hd' : ''}.webp`);
    expect(files.get('ring-arc')).toBe(`/assets/planets/ring-arc${limit === 3072 ? '-hd' : ''}.webp`);
    expect(files.get('stellar-dust')).toBe('/assets/planets/dust.webp');
  }
});
