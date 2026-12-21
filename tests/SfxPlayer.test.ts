import { expect, spyOn, test } from 'bun:test';
import type { AudioContextManager } from '../src/systems/audio/AudioContextManager';
import { SfxPlayer } from '../src/systems/audio/SfxPlayer';
import { SFX } from '../src/systems/audio/sfx/recipes';

test('playback during a warmup slice completes one take and reuses the same buffers in order', () => {
  const timers: (() => void)[] = [];
  let time = 0;
  const buffers: Float32Array[] = [];
  const played: Float32Array[] = [];
  const context = {
    sampleRate: 44100,
    currentTime: 0,
    createBuffer(_: number, size: number) {
      const channel = new Float32Array(size);
      buffers.push(channel);
      return { getChannelData: () => channel };
    },
    createGain: () => ({ gain: {}, connect() {}, disconnect() {} }),
    createBufferSource: () => ({
      buffer: null as AudioBuffer | null,
      onended() {},
      connect() {},
      start() {
        played.push(this.buffer!.getChannelData(0));
        this.onended();
      },
    }),
  };
  let active: typeof context | null = context;
  const player = new SfxPlayer({
    ensureContext: () => true,
    getCtx: () => active,
    getSfxBus: () => ({}),
  } as unknown as AudioContextManager);
  const clock = spyOn(performance, 'now').mockImplementation(() => (time += 5));
  const timer = spyOn(globalThis, 'setTimeout').mockImplementation(((fn: () => void) => {
    timers.push(fn);
    return timers.length;
  }) as typeof setTimeout);
  try {
    player.prewarm();
    player.prewarm();
    expect(timers).toHaveLength(1);
    timers.shift()!();
    expect(buffers).toHaveLength(0);
    player.play('playerShot');
    expect(buffers).toHaveLength(1);
    expect(played[0]).toBe(buffers[0]);
    const count = SFX.playerShot.variants;
    for (let i = 1; i <= count; i++) {
      timers.shift()!();
      context.currentTime++;
      player.play('playerShot');
      expect(played[i]).toBe(buffers[i % count]);
    }
    expect(buffers).toHaveLength(count);
    active = null;
    timers.shift()!();
    expect(timers).toHaveLength(0);
  } finally {
    timer.mockRestore();
    clock.mockRestore();
  }
});
