import { afterEach, describe, expect, mock, spyOn, test } from 'bun:test';
import { SECTOR_PATHS } from '../src/config/flightPaths';
import { createRunVariation } from '../src/systems/runVariation';
import { projectPassage } from '../src/systems/flight/passage';
import { getPlanetPortraitKey, queueFlightPortraits } from '../src/scenes/planetIntermission/planetPortraits';
import { crossingDestination } from '../src/systems/expedition/progression';
import { getPlayerState } from '../src/systems/PlayerState';
import { mockPhaserModule } from './helpers/phaserMock';

mockPhaserModule();
const { default: Phaser } = await import('phaser');
Object.assign(Phaser.Display.Color, { GetColor: (r: number, g: number, b: number) => (r << 16) | (g << 8) | b });
const { createTransfer, transferBeat, transferSeconds } = await import('../src/scenes/transfer');
const { undock } = await import('../src/scenes/planetIntermission/undock');
const { audioManager } = await import('../src/systems/AudioManager');
const { HudAnnouncementTweens } = await import('../src/systems/hud/announcementTweens');
const { setBackgroundMotion } = await import('../src/config/motionSettings');
const view = await import('../src/scenes/passage/view');

afterEach(() => mock.restore());

class Sprite {
  x = 0;
  y = 0;
  displayWidth = 1;
  displayHeight = 1;
  visible = true;
  alpha = 1;
  width = 128;
  height = 128;
  frame = { cutWidth: 256 };
  depth = 0;
  flipX = false;
  tint = 0;
  constructor(
    readonly key = '',
    readonly part = ''
  ) {}
  setPosition(x: number, y: number) {
    this.x = x;
    this.y = y;
    return this;
  }
  setDisplaySize(w: number, h: number) {
    this.displayWidth = w;
    this.displayHeight = h;
    return this;
  }
  setSize(w: number, h: number) {
    this.width = w;
    this.height = h;
    return this;
  }
  setAlpha(alpha: number) {
    this.alpha = alpha;
    return this;
  }
  setTint(tint: number) {
    this.tint = tint;
    return this;
  }
  setDepth(d: number) {
    this.depth = d;
    return this;
  }
  setVisible(v: boolean) {
    this.visible = v;
    return this;
  }
  setFlipX(v: boolean) {
    this.flipX = v;
    return this;
  }
  setBlendMode() {
    return this;
  }
  setTilePosition() {
    return this;
  }
  setOrigin() {
    return this;
  }
  setRotation() {
    return this;
  }
  setAngle() {
    return this;
  }
  setScale() {
    return this;
  }
  setFlip() {
    return this;
  }
  clear() {}
  create() {
    return new Sprite();
  }
}

function fixture() {
  const list: Sprite[] = [];
  const missing = new Set(['atmosphere']);
  const image = (_x: number, _y: number, key: string, part?: string) => {
    const sprite = new Sprite(key, part);
    list.push(sprite);
    return sprite;
  };
  const scene = {
    scale: { width: 1280, height: 720 },
    input: { keyboard: { resetKeys: mock() } },
    children: { list },
    textures: { exists: (key: string) => !missing.has(key) },
    add: { image, tileSprite: () => new Sprite(), blitter: () => new Sprite(), rectangle: () => image(0, 0, 'fade') },
    cameras: { main: { scrollX: 0, ignore: mock() } },
  };
  return { scene, missing, list, asScene: scene as unknown as Phaser.Scene };
}

describe('seeded approach', () => {
  test('all three paths, both sides and each destination align to the first combat frame', () => {
    for (let level = 2; level <= 14; level++) {
      const routes = new Set<string>();
      for (let seed = 1; seed <= 200 && routes.size < 6; seed++) {
        const { sky } = createRunVariation(seed, level);
        const key = `${sky.pathIndex}-${sky.mirrored}`;
        if (routes.has(key)) continue;
        routes.add(key);
        const { scene, list, asScene } = fixture();
        const draw = createTransfer(asScene, level - 1, level, seed);
        const planet = list.find((item) => item.key === getPlanetPortraitKey(level))!;
        draw(0.25, 16);
        expect(planet.visible).toBe(false);
        expect(list.some((s) => s.part === 'spark' && s.alpha > 0 && s.displayWidth > 6)).toBe(true);
        draw(0.5, 16);
        expect(planet.visible).toBe(false);
        draw(0.58, 16);
        expect(planet.visible).toBe(true);
        expect(planet.displayWidth).toBeLessThan(110);
        const path = SECTOR_PATHS[level - 1].paths[sky.pathIndex];
        for (const [width, height] of [
          [320, 568],
          [568, 320],
          [1720, 720],
        ]) {
          Object.assign(scene.scale, { width, height });
          draw(0.93, 0);
          const opening = projectPassage(path, 0, sky.mirrored, width, height);
          expect(planet.x).toBeCloseTo(opening.x);
          expect(planet.y).toBeCloseTo(opening.y);
          expect(planet.flipX).toBe(opening.side === -1);
          expect(planet.displayWidth).toBeCloseTo(opening.diameter);
          expect(list.some((s) => s.part === 'spark' && s.alpha > 0)).toBe(false);
        }
      }
      expect(routes.size).toBe(6);
    }
  });

  test('Frontier wraps to the new seed and only leaves the pilot over the transfer', () => {
    const state = getPlayerState(new Map());
    state.level = 14;
    state.runSeed = 41;
    state.voyage = { mode: 'frontier', leg: 12, seed: 41 };
    const dest = crossingDestination(state);
    if (dest.scene !== 'Game') throw Error('Expected Frontier resupply');
    const { scene, list, asScene } = fixture();
    const old = new Sprite('station').setDepth(-2);
    list.push(old, new Sprite('jet').setDepth(5), new Sprite('ship').setDepth(6));
    const draw = createTransfer(asScene, 14, dest.planet, dest.next.runSeed ?? state.runSeed);
    expect(scene.cameras.main.ignore).toHaveBeenCalledWith([old]);
    draw(0.94, 16);
    const sky = createRunVariation((Math.imul(41, 1664525) + 1013904223) >>> 0, 3).sky;
    const expected = projectPassage(SECTOR_PATHS[2].paths[sky.pathIndex], 0, sky.mirrored, 1280, 720);
    const planet = list.find((s) => s.key === 'planet-portrait-03')!;
    expect(planet.x).toBeCloseTo(expected.x);
    expect(planet.displayWidth).toBeCloseTo(expected.diameter);
  });

  test('missing destination stays on stars, even after optional assets arrive', () => {
    const { missing, list, asScene } = fixture();
    for (const key of ['planet-portrait-04', 'nebula-4', 'stellar-dust']) missing.add(key);
    const draw = createTransfer(asScene, 3, 4, 1);
    draw(0.35, 16);
    missing.clear();
    draw(0.9, 16);
    expect(list.some((s) => s.key.startsWith('planet-') || s.key.startsWith('nebula-'))).toBe(false);
    expect(list.find((s) => s.key === 'limb-scatter')?.alpha).toBe(0);
  });

  test('a wrap does not fetch or retain an invented origin', () => {
    const removed = mock();
    const scene = { textures: { exists: () => true, remove: removed } };
    queueFlightPortraits(scene as never, 3, SECTOR_PATHS[2].paths[0], true);
    expect(removed).toHaveBeenCalledWith('planet-portrait-02');
    expect(removed).toHaveBeenCalledWith('planet-portrait-14');
    expect(removed).not.toHaveBeenCalledWith('planet-portrait-03');
  });

  test('wrapped and checkpoint entries name only the destination, with a shorter card after transfer', () => {
    function entry(data: object) {
      const title = Object.assign(new Sprite(), { setText: mock(), setColor: mock(), setShadow: mock() });
      const sector = { setText: mock() };
      const add = mock();
      const hud = new HudAnnouncementTweens({
        scene: { sys: { settings: { data } }, tweens: { add } },
        announcementText: title,
        announcementRule: Object.assign(new Sprite(), { fillStyle: mock(), fillRect: mock() }),
        sectorText: sector,
        levelText: { setText: mock() },
        glowPadding: 2,
        getLayoutMetrics: () => ({
          centerX: 160,
          announcementY: 100,
          announcementExitY: 50,
          announcementMaxWidth: 280,
        }),
      } as never);
      hud.showLevelAnnouncement('The Fireline', 3);
      expect(title.setText).toHaveBeenCalledWith('CINDERREACH');
      expect(sector.setText).toHaveBeenCalledWith('SECTOR 03');
      return add.mock.calls[0][0];
    }
    const wrapped = entry({ from: 14 });
    const retry = entry({});
    expect(wrapped.duration + wrapped.delay).toBeLessThan(retry.duration + retry.delay);
    expect(wrapped.y).toBeUndefined();
  });
});

function launch(portrait = false) {
  setBackgroundMotion('glide');
  const { scene, asScene, list } = fixture();
  if (portrait) Object.assign(scene.scale, { width: 390, height: 844 });
  const image = new Sprite();
  const planet = new Sprite();
  const bay = {
    x: portrait ? 195 : 440,
    y: portrait ? 170 : 330,
    unit: 240,
    accent: 0xff7840,
    level: 3,
    seed: 1,
    hull: { name: 'KESTREL-R' },
    grid: new Sprite(),
    backdrop: new Sprite(),
    fittings: new Sprite(),
    deck: new Sprite(),
    port: new Sprite(),
    ramp: new Sprite(),
    service: [new Sprite().setPosition(400, 330)],
    planet: (x: number, y: number, d: number, _tint: number, alpha: number) =>
      planet.setPosition(x, y).setAlpha(alpha).setDisplaySize(d, d),
    pilot: { image, place: (x: number, y: number, size: number) => image.setPosition(x, y).setDisplaySize(size, size) },
  };
  const controls = { progress: mock(), say: mock(), destroy: mock() };
  const viewFactory = spyOn(view, 'crossingView').mockReturnValue(controls as never);
  const sound = spyOn(audioManager.flight, 'play').mockImplementation(() => {});
  const stop = spyOn(audioManager.flight, 'stop').mockImplementation(() => {});
  const pause = spyOn(audioManager, 'setPaused').mockImplementation(() => {});
  const done = mock();
  const film = undock(asScene, bay as never, done);
  film.update(0);
  const [title, action, skip, toggle] = viewFactory.mock.calls[0];
  expect([title, action]).toEqual(['Gearhaven', 'Skip undocking']);
  const next = list.find((s) => s.key === 'planet-portrait-04')!;
  function advance(ms: number) {
    while (ms > 0) {
      film.update(Math.min(ms, 100));
      ms -= 100;
    }
  }
  return { scene, film, advance, controls, skip, toggle, done, sound, stop, pause, planet, next, image, bay };
}

describe('campaign transfer', () => {
  test('a portrait launch rotated during release keeps the arch on screen without the old backdrop', () => {
    const { scene, bay, film, toggle } = launch(true);
    toggle(true);
    Object.assign(scene.scale, { width: 844, height: 390 });
    film.update(100);
    expect(bay.port.y - bay.port.displayHeight / 2).toBeGreaterThan(0);
    expect(bay.grid.alpha).toBe(0);
    expect(bay.backdrop.alpha).toBe(0);
    film.destroy();
  });

  test('direct resupply has three seconds in space and four for the destination', () => {
    expect(transferSeconds).toBe(7);
    expect([0, 3, 5, 7].map(transferBeat)).toEqual([0, 0.5, 0.75, 1]);
  });

  test('12 seconds from the fitted hull through empty space to the next sector', () => {
    const { advance, done, bay, image, planet, next, sound, stop, controls, skip } = launch();
    expect(image.x).toBe(bay.x);
    expect(image.displayWidth).toBeCloseTo(0.68 * bay.unit);
    expect(bay.fittings.alpha).toBe(1);
    expect(sound.mock.calls).toEqual([['release']]);
    advance(2500);
    expect(sound.mock.calls).toEqual([['release'], ['launch']]);
    const size = planet.displayWidth;
    advance(1800);
    expect(planet.displayWidth).toBeLessThan(size);
    advance(700);
    expect(bay.deck.alpha).toBe(0);
    expect(bay.port.alpha).toBe(0);
    for (let i = 0; i <= 30; i++) {
      expect(planet.alpha).toBe(0);
      expect(next.visible).toBe(false);
      advance(100);
    }
    expect(next.visible).toBe(true);
    const distant = next.displayWidth;
    advance(2000);
    expect(next.displayWidth).toBeGreaterThan(distant * 8);
    advance(1899);
    expect(done).not.toHaveBeenCalled();
    advance(1);
    skip();
    expect(done).toHaveBeenCalledTimes(1);
    expect(stop).toHaveBeenCalledTimes(1);
    expect(controls.destroy).toHaveBeenCalledTimes(1);
    expect(sound).toHaveBeenCalledTimes(2);
  });

  for (const hz of [30, 60, 120])
    test(`at ${hz} Hz completion uses elapsed time`, () => {
      const { film, done } = launch();
      for (let i = 1; i < hz * 12; i++) film.update(1000 / hz);
      expect(done).not.toHaveBeenCalled();
      film.update(1000 / hz);
      expect(done).toHaveBeenCalledTimes(1);
    });

  for (const ms of [0, 1900, 3800, 6100, 9100, 11700])
    test(`pause, rotate, restore, then skip once at ${ms} ms`, () => {
      const { scene, advance, film, toggle, skip, done, pause, image, next, controls } = launch();
      advance(ms);
      const frame = [image.x, image.y, image.displayWidth, next.visible, next.displayWidth];
      toggle(true);
      Object.assign(scene.scale, { width: 390, height: 844 });
      film.update(30000);
      expect(image.x).toBeLessThan(390);
      expect(controls.progress.mock.calls.at(-1)?.[0]).toBeCloseTo(ms / 12000);
      Object.assign(scene.scale, { width: 1280, height: 720 });
      film.update(16);
      expect([image.x, image.y, image.displayWidth, next.visible, next.displayWidth]).toEqual(frame);
      skip();
      expect(done).not.toHaveBeenCalled();
      toggle(false);
      skip();
      skip();
      film.destroy();
      advance(12000);
      expect(done).toHaveBeenCalledTimes(1);
      expect(pause.mock.calls).toEqual([
        ['gameplay', true],
        ['gameplay', false],
      ]);
    });

  test('shutdown cancels pending callbacks and releases a paused mix', () => {
    const { film, toggle, skip, done, pause, controls, advance } = launch();
    toggle(true);
    film.destroy();
    film.destroy();
    toggle(true);
    skip();
    advance(12000);
    expect(done).not.toHaveBeenCalled();
    expect(controls.destroy).toHaveBeenCalledTimes(1);
    expect(pause.mock.calls).toEqual([
      ['gameplay', true],
      ['gameplay', false],
    ]);
  });
});
