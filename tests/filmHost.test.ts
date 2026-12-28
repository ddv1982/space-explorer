import { afterAll, beforeEach, expect, mock, spyOn, test } from 'bun:test';
import { EventEmitter } from 'node:events';

/** Just enough of the DOM for the host: a tree, properties and listeners. */
class Node extends EventTarget {
  /** Whether this machine draws WebGL on a graphics chip. */
  static chip = true;
  static renderer = 'Apple M4';
  static lost = mock();
  static gone = false;
  children: Node[] = [];
  parent?: Node;
  style: Record<string, string> = {};
  dataset: Record<string, string> = {};
  clientWidth = 640;
  clientHeight = 360;
  width = 0;
  height = 0;
  onclick?: () => void;
  fade?: { onfinish?: () => void; oncancel?: () => void };
  constructor(
    readonly tag: string,
    readonly text = ''
  ) {
    super();
  }
  append(...nodes: Node[]) {
    for (const node of nodes) {
      node.parent = this;
      this.children.push(node);
    }
  }
  replaceChildren(...nodes: Node[]) {
    this.children = [];
    this.append(...nodes);
  }
  remove() {
    if (this.parent) this.parent.children = this.parent.children.filter((child) => child !== this);
  }
  focus() {}
  getContext() {
    if (!Node.chip) return null;
    const getExtension = (name: string) =>
      name === 'WEBGL_debug_renderer_info' ? {} : { loseContext: () => Node.lost(this) };
    return { drawImage() {}, isContextLost: () => Node.gone, getExtension, getParameter: () => Node.renderer };
  }
  animate() {
    return (this.fade = {});
  }
}

mock.module('phaser', () => ({ default: { Core: { Events: { POST_RENDER: 'postrender', DESTROY: 'destroy' } } } }));
const dom = await import('../src/ui/dom');
mock.module('../src/ui/dom', () => ({
  ...dom,
  h: (tag: string, props: object, ...children: (Node | string)[]) => {
    const text = children.filter((child) => typeof child === 'string').join('');
    const node = Object.assign(new Node(tag, text), props);
    node.append(...children.filter((child) => child instanceof Node));
    return node;
  },
}));

const saved = { document: globalThis.document, window: globalThis.window, ResizeObserver: globalThis.ResizeObserver };
afterAll(() => {
  Object.assign(globalThis, saved);
  mock.restore();
});
const root = new Node('div');
Object.assign(globalThis, {
  document: { getElementById: () => root, body: root },
  window: { devicePixelRatio: 1 },
  ResizeObserver: class {
    observe() {}
    disconnect() {}
  },
});

const { audioManager } = await import('../src/systems/AudioManager');
const played = spyOn(audioManager, 'playFilmCue').mockImplementation(() => {});
const stopped = spyOn(audioManager, 'stopFilm').mockImplementation(() => {});
const { filmHost } = await import('../src/scenes/shared/filmHost');
const { exhausted } = await import('../src/scenes/shared/moduleRequest');
type Load = Parameters<typeof filmHost>[1];
const settle = () => new Promise((done) => setTimeout(done));

function reel() {
  return { frame: mock(), resize: mock(), dispose: mock() };
}
function run(load: Load, first?: string) {
  const events = new EventEmitter();
  const loop = { delta: 16, rawDelta: 16 };
  let active = true;
  const scene = {
    scene: { key: 'Prologue' },
    game: { events, loop, scene: { isActive: () => active } },
  };
  const ask = new Node('div');
  const host = filmHost(scene as never, load, '/still.webp', ask as never, first);
  return { host, ask, events, loop, leave: () => (active = false) };
}
const press = (ask: Node, label: string) => ask.children.find((child) => child.text === label)!.onclick!();

beforeEach(() => {
  Node.chip = true;
  Node.renderer = 'Apple M4';
  root.replaceChildren();
  played.mockClear();
  stopped.mockClear();
});

test.each([
  [false, ''],
  [true, 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device), SwiftShader driver)'],
])('without a graphics chip (%p %p) the voices play over the still and no film downloads', (chip, renderer) => {
  Object.assign(Node, { chip, renderer });
  const load = mock(async () => async () => reel());
  const { host, ask } = run(load as unknown as Load);
  expect(host.state).toBe('still');
  expect(load).not.toHaveBeenCalled();
  expect(ask.children).toHaveLength(0);
});

test('a film that has become a slide show gives way to the still; one long frame does not count', async () => {
  const film = reel();
  const { host, loop } = run((async () => async () => film) as unknown as Load);
  await settle();
  // Scenes pass Phaser's own delta, which never exceeds 200 ms.
  const draw = (ms: number) => {
    loop.rawDelta = ms;
    host.frame(1, 1, Math.min(ms, 100) / 1000);
  };
  for (const ms of [400, 400, 400, 400, 16, 400, 400, 400, 400]) draw(ms);
  expect(host.state).toBe('playing');
  draw(400);
  expect(host.state).toBe('still');
  expect(film.dispose).toHaveBeenCalledTimes(1);
});

test('the painting and a waiting signal cover the wait, and the signal leaves when the film plays', async () => {
  let deliver!: (make: unknown) => void;
  const { host, ask } = run((() => new Promise((done) => (deliver = done))) as unknown as Load);
  expect(host.state).toBe('loading');
  expect(root.children[0].style.backgroundImage).toContain('/still.webp');
  // The status line stands empty first, so a screen reader hears its text arrive.
  const [waiting] = ask.children;
  expect(waiting.children).toHaveLength(0);
  await new Promise((done) => setTimeout(done, 550));
  expect(waiting.children.map((child) => child.text)).toEqual(['Receiving transmission', '', '', '']);
  deliver(async () => reel());
  await settle();
  expect(host.state).toBe('playing');
  expect(ask.children).toHaveLength(0);
  expect(root.children[0].dataset.playing).toBe('');
});

test('a film that is ready at once never announces a wait', async () => {
  const { ask } = run((async () => async () => reel()) as unknown as Load);
  const [waiting] = ask.children;
  await new Promise((done) => setTimeout(done, 550));
  expect(waiting.children).toHaveLength(0);
});

test('the wait shows the first frame of the film, and a film that never comes leaves the painting', async () => {
  const { host } = run((() => new Promise(() => {})) as unknown as Load, '/first.webp');
  const [frame] = root.children;
  expect(frame.style.backgroundImage).toContain('/first.webp');
  host.settle();
  expect(frame.style.backgroundImage).toContain('/still.webp');
});

test('a failed download offers Retry, and the second try plays', async () => {
  const warn = console.warn;
  console.warn = () => {};
  const film = reel();
  const load = mock(async () => async () => film);
  load.mockImplementationOnce(async () => {
    throw new Error('offline');
  });
  const { host, ask } = run(load as unknown as Load);
  await settle();
  expect(host.state).toBe('failed');
  press(ask, 'Retry');
  await settle();
  console.warn = warn;
  expect(host.state).toBe('playing');
  expect(ask.children).toHaveLength(0);
  host.frame(1, 1, 0.016);
  expect(film.frame).toHaveBeenCalledWith(1, 1, 0.016);
});

test('Continue carries the script over a still, so a film never blocks the campaign', async () => {
  const warn = console.warn;
  console.warn = () => {};
  const { host, ask } = run(async () => {
    throw new Error('offline');
  });
  await settle();
  console.warn = warn;
  press(ask, 'Continue without film');
  expect(host.state).toBe('still');
  expect(root.children[0].style.backgroundImage).toContain('/still.webp');
  expect(() => host.frame(3, 3, 0.016)).not.toThrow();
});

test('a lost context falls back to the still and frees the film once', async () => {
  const film = reel();
  const { host } = run((async () => async () => film) as unknown as Load);
  await settle();
  root.children[0].children[0].dispatchEvent(new Event('webglcontextlost'));
  expect(host.state).toBe('still');
  host.destroy();
  expect(film.dispose).toHaveBeenCalledTimes(1);
});

test('a context lost while the film is being built shows the still, not a black picture', async () => {
  const film = reel();
  const { host } = run((async () => async () => {
    Node.gone = true;
    return film;
  }) as unknown as Load);
  await settle();
  Node.gone = false;
  expect(host.state).toBe('still');
  expect(film.dispose).toHaveBeenCalledTimes(1);
});

test('a download that can no longer be retried offers only Continue', async () => {
  const warn = console.warn;
  console.warn = () => {};
  const { ask } = run(async () => {
    throw exhausted;
  });
  await settle();
  console.warn = warn;
  expect(ask.children.map((child) => child.text)).toEqual(['The film could not be loaded.', 'Continue without film']);
});

test('leaving while the film is still being built frees it as soon as it arrives', async () => {
  const film = reel();
  let deliver!: (value: typeof film) => void;
  const { host } = run((async () => () => new Promise((done) => (deliver = done))) as unknown as Load);
  await settle();
  host.destroy();
  deliver(film);
  await settle();
  expect(film.dispose).toHaveBeenCalledTimes(1);
  expect(root.children).toHaveLength(0);
});

test('settling for the painting while the film is being built frees the film and keeps the script running', async () => {
  const film = reel();
  let deliver!: (value: typeof film) => void;
  const { host } = run((async () => () => new Promise((done) => (deliver = done))) as unknown as Load);
  await settle();
  host.settle();
  expect(host.state).toBe('still');
  deliver(film);
  await settle();
  expect(host.state).toBe('still');
  expect(film.dispose).toHaveBeenCalledTimes(1);
  expect(root.children[0].children).toHaveLength(0);
});

test('settling after the film was left changes nothing, even when the build then fails', async () => {
  let fail!: (error: Error) => void;
  const { host, ask } = run((async () => () => new Promise((_, reject) => (fail = reject))) as unknown as Load);
  await settle();
  host.destroy();
  host.settle();
  expect(host.state).toBe('loading');
  fail(new Error('compile'));
  await settle();
  expect(ask.children).toHaveLength(0);
  expect(root.children).toHaveLength(0);
});

test('the handoff holds the last shot until the next scene has drawn, then lets go of the GPU', async () => {
  const film = reel();
  const { host, events, leave } = run((async () => async () => film) as unknown as Load);
  await settle();
  host.frame(7, 20, 0.016);
  const upgrade = mock(() => {});
  const finished = host.handoff().then(upgrade);
  for (let i = 0; i < 5; i++) events.emit('postrender');
  expect(film.dispose).not.toHaveBeenCalled();
  leave();
  for (let i = 0; i < 6; i++) events.emit('postrender');
  expect(film.dispose).toHaveBeenCalledTimes(1);
  expect(events.listenerCount('postrender')).toBe(0);
  expect(events.listenerCount('destroy')).toBe(0);
  // The flat copy must not dissolve in a second time.
  expect((root.children[0].children.at(-1) as unknown as { className: string }).className).toBe('film__last');
  await Promise.resolve();
  expect(upgrade).not.toHaveBeenCalled();
  root.children[0].fade!.onfinish!();
  await finished;
  expect(upgrade).toHaveBeenCalledTimes(1);
  expect(root.children).toHaveLength(0);
});

test('Skip during the download cancels the film: nothing starts and nothing is asked', async () => {
  for (const arrives of [true, false]) {
    root.replaceChildren();
    const make = mock(async () => reel());
    let settleLoad!: () => void;
    const { host, ask, events, leave } = run(
      (() =>
        new Promise((done, fail) => {
          settleLoad = () => (arrives ? done(make) : fail(new Error('offline')));
        })) as unknown as Load
    );
    host.handoff();
    settleLoad();
    await settle();
    expect(make).not.toHaveBeenCalled();
    expect(ask.children).toHaveLength(0);
    leave();
    for (let i = 0; i < 6; i++) events.emit('postrender');
    expect(events.listenerCount('postrender') + events.listenerCount('destroy')).toBe(0);
  }
});

test('quitting the game during the handoff leaves no listener behind', async () => {
  const film = reel();
  const { host, events } = run((async () => async () => film) as unknown as Load);
  await settle();
  host.handoff();
  events.emit('destroy');
  expect(events.listenerCount('postrender') + events.listenerCount('destroy')).toBe(0);
  expect(film.dispose).toHaveBeenCalledTimes(1);
});

test('leaving a film that then fails to build still gives its context back', async () => {
  Node.lost.mockClear();
  let fail!: (error: Error) => void;
  const { host } = run((async () => () => new Promise((_, reject) => (fail = reject))) as unknown as Load);
  await settle();
  host.destroy();
  fail(new Error('compile'));
  await settle();
  expect(Node.lost).toHaveBeenCalledTimes(2);
});

test('a film that fails while it is being built gives its context back', async () => {
  const warn = console.warn;
  console.warn = () => {};
  Node.lost.mockClear();
  const { host } = run((async () => async () => {
    throw new Error('compile');
  }) as unknown as Load);
  await settle();
  console.warn = warn;
  expect(host.state).toBe('failed');
  // Once for the graphics-chip probe, once for the film.
  expect(Node.lost).toHaveBeenCalledTimes(2);
});

const cues = [
  { at: 0, swell: 0.5 },
  { at: 1.5, hush: 1 },
  { at: 1.6, swell: 1 },
];
async function scored() {
  const { host, ...rest } = run((async () => async () => ({ ...reel(), cues })) as unknown as Load);
  await settle();
  return { host, ...rest };
}

test('each sound plays once, in script order, when the picture reaches it', async () => {
  const { host } = await scored();
  for (let t = 0; t <= 2; t += 0.004) host.frame(t, t, 0.016);
  expect(played.mock.calls.map(([cue]) => cue)).toEqual(cues);
});

test('a skip races through the script in silence, and what follows still sounds', async () => {
  const { host } = await scored();
  host.frame(0, 0, 0.016);
  played.mockClear();
  for (let t = 0; t < 1.55; t += 0.05) host.frame(t, t, 0.016);
  expect(played).not.toHaveBeenCalled();
  for (let t = 1.55; t < 1.7; t += 0.004) host.frame(t, t, 0.016);
  expect(played.mock.calls.map(([cue]) => cue)).toEqual([cues[2]]);
});

test('a repaint while paused keeps the next sound for when the film moves on', async () => {
  const { host } = await scored();
  host.frame(0, 0, 0);
  expect(played).not.toHaveBeenCalled();
  host.frame(0, 0, 0.016);
  expect(played).toHaveBeenCalledTimes(1);
});

test('leaving or losing the picture takes its sounds away; a handoff lets them ring out', async () => {
  const left = await scored();
  left.host.destroy();
  expect(stopped).toHaveBeenCalledTimes(1);
  stopped.mockClear();
  const lost = await scored();
  Node.gone = false;
  root.children.at(-1)!.children[0].dispatchEvent(new Event('webglcontextlost'));
  expect(lost.host.state).toBe('still');
  expect(stopped).toHaveBeenCalledTimes(1);
  stopped.mockClear();
  const done = await scored();
  done.host.handoff();
  expect(stopped).not.toHaveBeenCalled();
});
