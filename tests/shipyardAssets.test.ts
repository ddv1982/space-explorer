import { sprites as SHIPYARD_SPRITES } from '../src/config/fleet/sprites';
import { describe, expect, mock, test } from 'bun:test';
import { mockPhaserModule } from './helpers/phaserMock';

mockPhaserModule();
mock.module('../src/ui/dom', () => ({
  h: () => chainable(),
  mountUiLayer: () => chainable(),
  setStatus: () => undefined,
}));

const { deckShipyard, finishShipyardLoading, queueShipyardAssets } = await import('../src/utils/shipyardAssets');
const { SPRITE_DENSITY, sheetLayout } = await import('../src/config/shipyardSprites');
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
        const atlas = { source: [{}], dataSource: [{}], add() {}, setDataSource() {} };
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
        expect(source('player-ship', layer)).toBe(source(atlas, layer));
        expect(source('scout-texture', layer)).toBe(source(atlas, layer));
        expect(source('boss-barrage', layer)).not.toBe(source(atlas, layer));
      }
      queueShipyardAssets(scene as never, deckShipyard());
      expect(finishShipyardLoading(scene as never, deckShipyard())).toBe(true);
      expect(source('scout-texture', 'source')).toBe(source(atlas, 'source'));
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
