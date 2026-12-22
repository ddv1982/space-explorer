import { sprites as SHIPYARD_SPRITES } from '../src/config/fleet/sprites';
import { LEVELS } from '../src/config/levels/registry';
import { hullScale } from '../src/utils/flightFrame';
import { SHIP_HULL_IDS } from '../src/config/shipHulls';
import { describe, expect, mock, test } from 'bun:test';
import { mockPhaserModule } from './helpers/phaserMock';

mockPhaserModule();
mock.module('../src/ui/dom', () => ({
  h: () => chainable(),
  mountUiLayer: () => chainable(),
  setStatus: () => undefined,
}));

const { deckShipyard, finishShipyardLoading, fitFleet, queueShipyardAssets } =
  await import('../src/utils/shipyardAssets');
const { SPRITE_DENSITY, sheetLayout, shipyardAssetUrl, shipyardFor } = await import('../src/config/shipyardSprites');
const { default: Phaser } = await import('phaser');
class Renderer {}
Object.assign(Phaser, { Renderer: { WebGL: { WebGLRenderer: Renderer } } });

interface FakeFrame {
  cutWidth: number;
  cutHeight: number;
  source: { resolution: number };
  trim: number[] | null;
  setTrim: (...values: number[]) => void;
  setCutPosition: () => void;
}

function frame(cutWidth: number, cutHeight: number): FakeFrame {
  const result: FakeFrame = {
    cutWidth,
    cutHeight,
    source: { resolution: 1 },
    trim: null,
    setCutPosition: () => {},
    setTrim: (...values: number[]) => {
      result.trim = values;
    },
  };
  return result;
}

function chainable(): Record<string, unknown> {
  const proxy: Record<string, unknown> = new Proxy({}, { get: () => () => proxy });
  return proxy;
}

function createScene(options: { shrinkPlayerFrames?: boolean; oversizedScoutSheet?: boolean } = {}) {
  const removed: string[] = [];
  const requests: string[] = [];
  const textures = new Map<string, Record<string, unknown>>();
  for (const ship of SHIPYARD_SPRITES) {
    const layout = sheetLayout(ship, SPRITE_DENSITY);
    const width = options.shrinkPlayerFrames && ship.file === 'player' ? layout.frameWidth / 2 : layout.frameWidth;
    const frames = Array.from({ length: ship.frames }, () => frame(width, layout.frameHeight));
    textures.set(ship.key, {
      frames,
      firstFrame: '0',
      source: [
        {
          resolution: 1,
          image: {},
          destroy() {},
          width: options.oversizedScoutSheet && ship.file === 'scout' ? layout.sheetWidth * 2 : layout.sheetWidth,
          height: layout.sheetHeight,
        },
      ],
      dataSource: [{ resolution: 1, image: {}, destroy() {} }],
      has: (name: string) => Number(name) < frames.length,
      get: (index: number) => frames[index],
    });
  }
  const scene = {
    renderer: new Renderer(),
    load: {
      spritesheet({ url, normalMap }: { url: string; normalMap: string }) {
        requests.push(url, normalMap);
      },
    },
    textures: {
      exists: (key: string) => textures.has(key),
      get: (key: string) => textures.get(key),
      remove(key: string) {
        removed.push(key);
        textures.delete(key);
      },
      create(key: string) {
        const atlas = {
          source: [{ glTexture: 'source' }],
          dataSource: [{ glTexture: 'dataSource' }],
          add() {},
          setDataSource() {},
        };
        textures.set(key, atlas);
        return atlas;
      },
    },
    scale: { width: 390, height: 844 },
    input: { keyboard: { once: () => {}, off: () => {} } },
    events: { once: () => {}, off: () => {} },
    scene: { restart: () => {} },
  };
  return { scene, textures, removed, requests };
}

test('every sector and hull downloads at most 2175 KiB of ships', () => {
  const size = (file: string) =>
    [false, true].reduce((sum, normal) => sum + Bun.file(`public/${shipyardAssetUrl(file, normal)}`).size, 0);
  for (const [i, { boss }] of LEVELS.entries())
    for (const hull of SHIP_HULL_IDS) {
      const bytes = shipyardFor(boss, hull, i + 1).reduce((sum, { file }) => sum + size(file), 0);
      expect(bytes, `sector ${i + 1}, ${hull}`).toBeLessThanOrEqual(2175 * 1024);
    }
});

test('crossing into another maker’s space reloads the hostiles and nothing twice', () => {
  const { scene, textures, requests } = createScene();
  textures.clear();
  const asked = (level: number) => {
    requests.length = 0;
    for (const { key } of queueShipyardAssets(scene as never, shipyardFor(null, 'vanguard', level)))
      textures.set(key, {});
    return requests.filter((url) => /(fighter|mine|asteroid)(-[a-z]+)?\.webp/.test(url));
  };
  expect(asked(5)).toEqual(['fighter', 'mine', 'asteroid'].map((file) => `assets/shipyard/${file}.webp`));
  textures.set('shipyard-combat-atlas', {});
  expect(asked(4)).toEqual([]);
  expect(textures.has('shipyard-combat-atlas')).toBe(true);
  expect(asked(6)).toEqual(['fighter', 'mine', 'asteroid'].map((file) => `assets/shipyard/${file}-blockade.webp`));
  expect(textures.has('shipyard-combat-atlas')).toBe(false);
  // The deck and crossings hold no hostiles, so they leave the packed fleet alone.
  queueShipyardAssets(scene as never, deckShipyard());
  expect(asked(9)).toEqual([]);
  expect(asked(10)).toEqual(['fighter', 'mine', 'asteroid'].map((file) => `assets/shipyard/${file}-veil.webp`));
});

test('a wide view draws ships larger while their logical size stays put', () => {
  expect(
    [390, 844, 1280, 2560].map((width) => hullScale({ width, height: width === 390 ? 844 : (width * 9) / 16 }))
  ).toEqual([1, expect.closeTo(1.17, 2), 1.3, 1.3]);
  expect(hullScale({ width: 844, height: 390 })).toBeLessThan(1.12);
  const { scene, textures } = createScene();
  fitFleet(scene as never, 1.25);
  const sheet = (key: string) => textures.get(key) as { frames: FakeFrame[]; source: { resolution: number }[] };
  // Logical size, then the drawn rectangle around the same centre.
  expect(sheet('fighter-texture').frames[0].trim).toEqual([36, 36, -4.5, -4.5, 45, 45]);
  expect(sheet('fighter-texture').source[0].resolution).toBe(SPRITE_DENSITY / 1.25);
  expect(sheet('asteroid-texture').source[0].resolution).toBe(1);
});

describe('shipyard sheet loading', () => {
  test('the menu requests only the hero and traffic, plus the chosen alternate on a hull switch', async () => {
    const { scene, textures, requests } = createScene();
    const sheets = new Map(textures);
    textures.clear();
    const deck = queueShipyardAssets(scene as never, deckShipyard());
    expect(requests).toEqual(
      ['player', 'player_n', 'transit', 'transit_n'].map((name) => `assets/shipyard/${name}.webp`)
    );
    for (const { key } of deck) textures.set(key, sheets.get(key)!);
    expect(finishShipyardLoading(scene as never, deck)).toBe(true);
    queueShipyardAssets(scene as never, deckShipyard('falcon'));
    expect(requests.slice(4)).toEqual(['assets/shipyard/falcon.webp', 'assets/shipyard/falcon_n.webp']);
    for (const url of requests) expect(await Bun.file(`public/${url}`).exists()).toBe(true);
  });

  test('only a complete flight seals the shared atlas, which survives returning to the deck', () => {
    const { scene, textures, requests } = createScene();
    const atlas = 'shipyard-combat-atlas';
    const previous = Object.getOwnPropertyDescriptor(globalThis, 'document');
    Object.defineProperty(globalThis, 'document', {
      configurable: true,
      value: { createElement: () => ({ getContext: () => ({ drawImage() {} }) }) },
    });
    try {
      expect(finishShipyardLoading(scene as never, deckShipyard())).toBe(true);
      expect(textures.has(atlas)).toBe(false);
      const scout = textures.get('scout-texture')!;
      textures.delete('scout-texture');
      expect(finishShipyardLoading(scene as never)).toBe(false);
      expect(textures.has(atlas)).toBe(false);
      queueShipyardAssets(scene as never);
      expect(requests).toEqual(['assets/shipyard/scout.webp', 'assets/shipyard/scout_n.webp']);
      textures.set('scout-texture', scout);
      expect(finishShipyardLoading(scene as never)).toBe(true);
      const source = (key: string, layer: string) => (textures.get(key)![layer] as unknown[])[0];
      for (const layer of ['source', 'dataSource']) {
        // Scenery keeps the atlas itself. Ships share one handle on it with their own resolution.
        expect(source('orbital', layer)).toBe(source(atlas, layer));
        expect(source('asteroid-texture', layer)).toBe(source(atlas, layer));
        expect(source('scout-texture', layer)).toBe(source('player-ship', layer));
        expect(source('player-ship', layer)).toMatchObject({ glTexture: layer });
      }
      expect(textures.has('boss-barrage')).toBe(false);
      queueShipyardAssets(scene as never, deckShipyard());
      expect(finishShipyardLoading(scene as never, deckShipyard())).toBe(true);
      expect(source('scout-texture', 'source')).toBe(source('player-ship', 'source'));
      queueShipyardAssets(scene as never);
      expect(requests).toHaveLength(2);
    } finally {
      if (previous) Object.defineProperty(globalThis, 'document', previous);
      else Reflect.deleteProperty(globalThis, 'document');
    }
  });

  test('registers 9 player bank frames at logical 36x44 and defaults to the level frame', () => {
    const { scene, textures } = createScene();
    expect(finishShipyardLoading(scene as never)).toBe(true);
    const player = textures.get('player-ship') as {
      frames: FakeFrame[];
      firstFrame: string;
      source: [{ resolution: number }];
      dataSource: [{ resolution: number }];
    };
    expect(player.frames).toHaveLength(9);
    expect(
      player.frames.every((candidate) => JSON.stringify(candidate.trim) === JSON.stringify([36, 44, 0, 0, 36, 44]))
    ).toBe(true);
    expect(player.firstFrame).toBe('4');
    expect(player.source[0].resolution).toBe(SPRITE_DENSITY);
    expect(player.dataSource[0].resolution).toBe(SPRITE_DENSITY);
  });

  test('rejects a sheet with the wrong frame size and shows the retry screen', () => {
    const { scene, removed } = createScene({ shrinkPlayerFrames: true });
    expect(finishShipyardLoading(scene as never)).toBe(false);
    expect(removed).toContain('player-ship');
  });

  test('rejects a wrong, larger image even though it slices into correctly sized frames', () => {
    const { scene, removed } = createScene({ oversizedScoutSheet: true });
    expect(finishShipyardLoading(scene as never)).toBe(false);
    expect(removed).toEqual(['scout-texture']);
  });
});
