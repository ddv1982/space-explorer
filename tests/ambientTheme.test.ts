import { afterEach, expect, mock, spyOn, test } from 'bun:test';
import { AudioManager } from '../src/systems/AudioManager';
import { AudioContextManager } from '../src/systems/audio/AudioContextManager';
import { getLevelConfig } from '../src/config/LevelsConfig';

const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
const originalFetch = globalThis.fetch;
afterEach(() => {
  mock.restore();
  globalThis.fetch = originalFetch;
  if (originalWindow) Object.defineProperty(globalThis, 'window', originalWindow);
  else Reflect.deleteProperty(globalThis, 'window');
});

function menu(volume = 1) {
  const timers = new Map<number, { run: () => void; at: number }>();
  let now = 0,
    id = 0;
  const host = {
    requestIdleCallback: () => 1,
    cancelIdleCallback() {},
    setTimeout(run: () => void, ms: number) {
      timers.set(++id, { run, at: now + ms });
      return id;
    },
  };
  Object.defineProperty(globalThis, 'window', { configurable: true, value: host });
  spyOn(globalThis, 'clearTimeout').mockImplementation((id) => {
    timers.delete(Number(id));
  });
  function advance(ms: number) {
    now += ms;
    for (const [key, { at, run }] of timers) {
      if (at > now) continue;
      timers.delete(key);
      run();
    }
  }
  const pending: ((response: Response) => void)[] = [];
  const request = mock(() => new Promise<Response>((resolve) => pending.push(resolve)));
  globalThis.fetch = request as unknown as typeof fetch;
  const start = mock(),
    stop = mock(),
    ramp = mock();
  const gain = { setValueAtTime() {}, linearRampToValueAtTime: ramp, setTargetAtTime() {}, cancelScheduledValues() {} };
  const context = new EventTarget();
  function node() {
    return { context, connect() {}, disconnect() {}, gain, frequency: {}, delayTime: gain };
  }
  const ctx = Object.assign(context, {
    currentTime: 0,
    state: 'running',
    sampleRate: 10,
    createBuffer: () => ({ getChannelData: () => new Float32Array(32) }),
    createGain: node,
    createDelay: node,
    createConvolver: node,
    createBiquadFilter: node,
    createBufferSource: mock(() => ({ ...node(), start, stop })),
    decodeAudioData: mock(async () => ({ duration: 88 })),
  });
  const proto = AudioContextManager.prototype;
  spyOn(proto, 'getCtx').mockReturnValue(ctx as unknown as AudioContext);
  spyOn(proto, 'getState').mockImplementation(() => ctx.state as AudioContextState);
  spyOn(proto, 'getMusicBus').mockReturnValue({} as GainNode);
  spyOn(proto, 'ensureContext').mockReturnValue(true);
  const audio = new AudioManager();
  audio.setVolume('music', volume);
  audio.startMusic('ambient');
  async function finish(status = 200) {
    pending.shift()!(new Response('audio', { status }));
    await Bun.sleep(0);
  }
  return { audio, ctx, request, start, stop, ramp, advance, finish };
}

test('even an autoplay-enabled menu waits for input and leaves an immediate launch clear', async () => {
  const { audio, ctx, request, start, ramp, advance, finish } = menu();
  advance(60000);
  expect(request).not.toHaveBeenCalled();
  audio.resumeFromUserGesture();
  audio.resumeFromUserGesture();
  audio.startMusic('ambient');
  audio.startMusic('ambient');
  advance(1500);
  expect(request).not.toHaveBeenCalled();
  advance(1500);
  expect(request).toHaveBeenCalledTimes(1);
  await finish();
  expect(start).toHaveBeenCalledWith(0.02, 1);
  expect(ctx.createBufferSource.mock.results[0].value).toMatchObject({
    loop: true,
    loopStart: 1,
    loopEnd: 1 + (128 * 60) / 90,
  });
  expect(ramp).toHaveBeenCalledWith(1, 0.67);
  audio.setVolume('music', 0);
  expect(ramp).toHaveBeenCalledWith(0, 0.08);
  audio.setVolume('music', 1);
  audio.resumeFromUserGesture();
  await Bun.sleep(0);
  expect(start).toHaveBeenCalledTimes(1);
  expect(request).toHaveBeenCalledTimes(1);
});

test('a late unlock cannot start a replaced theme or fetch through a new mute', () => {
  const { audio, ctx, request, advance } = menu();
  ctx.state = 'suspended';
  audio.resumeFromUserGesture();
  advance(3000);
  audio.setVolume('music', 0);
  ctx.state = 'running';
  ctx.dispatchEvent(new Event('statechange'));
  expect(request).not.toHaveBeenCalled();
  ctx.state = 'suspended';
  audio.setVolume('music', 1);
  audio.startMusic(getLevelConfig(1).music.stage);
  ctx.state = 'running';
  ctx.dispatchEvent(new Event('statechange'));
  expect(request).not.toHaveBeenCalled();
});

test('failed downloads fall back to the stage and allow retry on the next approach', async () => {
  const { audio, request, start, advance, finish } = menu();
  audio.resumeFromUserGesture();
  advance(3000);
  await finish(503);
  expect(start).not.toHaveBeenCalled();
  audio.startMusic('ambient');
  expect(request).toHaveBeenCalledTimes(2);
  await finish();
  expect(start).toHaveBeenCalledTimes(1);
});

test('mute or suspension defers loading until both unmuted and running', async () => {
  const { audio, ctx, request, start, advance, finish } = menu(0);
  audio.resumeFromUserGesture();
  advance(5000);
  expect(request).not.toHaveBeenCalled();
  ctx.state = 'suspended';
  audio.setVolume('music', 1);
  expect(request).not.toHaveBeenCalled();
  ctx.state = 'running';
  ctx.dispatchEvent(new Event('statechange'));
  expect(request).toHaveBeenCalledTimes(1);
  audio.setVolume('music', 0);
  await finish();
  expect(start).not.toHaveBeenCalled();
  audio.setVolume('music', 1);
  await Bun.sleep(0);
  expect(start).toHaveBeenCalledTimes(1);
  expect(request).toHaveBeenCalledTimes(1);
});

test('a stopped menu cancels launch work; a refit shares the pending decode and resumes the playhead', async () => {
  const { audio, ctx, request, start, stop, advance, finish } = menu();
  audio.resumeFromUserGesture();
  audio.stopMusic();
  advance(5000);
  expect(request).not.toHaveBeenCalled();
  audio.startMusic('ambient');
  audio.stopMusic();
  audio.startMusic('ambient');
  await finish();
  expect(start).toHaveBeenCalledTimes(1);
  ctx.currentTime = 6.02;
  audio.startMusic(getLevelConfig(1).music.stage);
  expect(stop).toHaveBeenCalledWith(6.02 + 0.45);
  audio.startMusic('ambient');
  await Bun.sleep(0);
  expect(start).toHaveBeenCalledTimes(2);
  expect(start.mock.calls[1][1]).toBeCloseTo(7.45);
  expect(request).toHaveBeenCalledTimes(1);
  expect(ctx.decodeAudioData).toHaveBeenCalledTimes(1);
});
