import { afterEach, expect, mock, test } from 'bun:test';
import { checkScript, exhausted, moduleRequest } from '../src/scenes/shared/moduleRequest';

const original = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = original;
});
function offline(advance = () => {}) {
  return Object.assign(new Error('offline'), { url: 'https://example.test/a.js?retry=1', advance });
}
const script = () => new Response('export {}', { headers: { 'Content-Type': 'text/javascript; charset=utf-8' } });

test('a shared script preload must have a JavaScript MIME type and a complete body', async () => {
  const url = 'https://example.test/common.js';
  const response = script();
  await response.arrayBuffer();
  const fetchScript = mock(async (_url: string, _init: RequestInit) => response);
  globalThis.fetch = fetchScript as unknown as typeof fetch;
  await expect(checkScript(url)).rejects.toThrow();
  fetchScript.mockResolvedValue(new Response('oops', { headers: { 'Content-Type': 'text/javascript-error' } }));
  await expect(checkScript(url)).rejects.toThrow(url);
  const valid = script();
  fetchScript.mockResolvedValue(valid);
  await checkScript(url);
  expect(valid.bodyUsed).toBe(true);
  expect(fetchScript.mock.calls.map(([, options]) => options.cache)).toEqual(['default', 'reload', 'reload']);
});

test('a later visit adopts the same pending module even after the first visit exits', async () => {
  let resolve!: (value: string) => void;
  const first = mock(() => new Promise<string>((done) => (resolve = done)));
  const caller = new AbortController();
  const load = moduleRequest(first);
  const request = load(caller.signal);
  caller.abort();
  expect(load()).toBe(request);
  resolve('loaded');
  expect(await load()).toBe('loaded');
  expect(first).toHaveBeenCalledTimes(1);
});

test('404s, HTML and cancelled transfers do not consume module URLs', async () => {
  const urls: string[] = [];
  const cancel = new AbortController();
  const advance = mock(() => {});
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    expect(init.cache).toBe('reload');
    urls.push(url);
    if (urls.length <= 6) return new Response(null, { status: 404 });
    if (urls.length === 7) return new Response('oops', { headers: { 'Content-Type': 'text/html' } });
    if (urls.length === 8) {
      expect(init.signal).toBe(cancel.signal);
      cancel.abort();
    }
    return script();
  }) as typeof fetch;
  const load = moduleRequest(async () => {
    if (!advance.mock.calls.length) throw offline(advance);
    return 'ready';
  }, 3);
  for (let i = 0; i < 8; i++) await expect(load()).rejects.toThrow();
  await expect(load(cancel.signal)).rejects.toThrow();
  expect(advance).not.toHaveBeenCalled();
  expect(await load()).toBe('ready');
  expect([...new Set(urls)]).toEqual([offline().url]);
  expect(advance).toHaveBeenCalledTimes(1);
});

test('after verified responses fail native import, exhausted requests stop transferring', async () => {
  const fetchScript = mock(async () => script());
  globalThis.fetch = fetchScript as unknown as typeof fetch;
  const retry = mock(() => Promise.reject(offline()));
  const load = moduleRequest(retry, 3);
  await expect(load()).rejects.toThrow('offline');
  await expect(load()).rejects.toThrow('offline');
  await expect(load()).rejects.toBe(exhausted);
  await expect(load()).rejects.toBe(exhausted);
  expect(fetchScript).toHaveBeenCalledTimes(2);
  expect(retry).toHaveBeenCalledTimes(3);
});

test('without a limit, a later visit recovers however often the import failed', async () => {
  globalThis.fetch = mock(async () => script()) as unknown as typeof fetch;
  let failures = 0;
  const load = moduleRequest(async () => {
    if (failures < 5) {
      failures++;
      throw offline();
    }
    return 'ready';
  });
  for (let i = 0; i < 5; i++) await expect(load()).rejects.toThrow('offline');
  expect(await load()).toBe('ready');
});

test('a visit can adopt the last native import until it actually fails', async () => {
  globalThis.fetch = mock(async () => script()) as unknown as typeof fetch;
  const old = new AbortController();
  let started!: () => void;
  let finish!: (value: string) => void;
  const importing = new Promise<void>((resolve) => (started = resolve));
  const last = new Promise<string>((resolve) => (finish = resolve));
  let attempts = 0;
  const load = moduleRequest(async () => {
    if (++attempts < 3) throw offline();
    started();
    return last;
  }, 3);
  await expect(load()).rejects.toThrow('offline');
  await expect(load()).rejects.toThrow('offline');
  const original = load(old.signal);
  await importing;
  old.abort();
  const adopted = load();
  expect(adopted).toBe(original);
  finish('landed');
  expect(await adopted).toBe('landed');
  expect(attempts).toBe(3);
});

test('returning during preflight starts a live request instead of inheriting cancellation', async () => {
  const old = new AbortController();
  const fetchScript = mock(async () => script());
  globalThis.fetch = fetchScript as unknown as typeof fetch;
  let ready = false;
  const load = moduleRequest(async () => {
    if (!ready) throw offline(() => (ready = true));
    return 'ready';
  });
  await expect(load()).rejects.toThrow('offline');
  const cancelled = load(old.signal);
  old.abort();
  const fresh = load(new AbortController().signal);
  await expect(cancelled).rejects.toThrow();
  expect(await fresh).toBe('ready');
  expect(fetchScript).toHaveBeenCalledTimes(2);
});

test('preload errors do not spend a native import attempt', async () => {
  let ready = false;
  const load = moduleRequest(async () => {
    if (!ready) throw new Error('stylesheet');
    return 'ready';
  }, 1);
  await expect(load()).rejects.toThrow('stylesheet');
  ready = true;
  expect(await load()).toBe('ready');
});
