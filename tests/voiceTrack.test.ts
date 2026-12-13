import { expect, mock, test } from 'bun:test';
import type { AudioContextManager } from '../src/systems/audio/AudioContextManager';
import { VoiceTrack } from '../src/systems/audio/VoiceTrack';

test('late decodes cannot steal the next line, outlive shutdown or re-duck the score', async () => {
  const original = globalThis.fetch;
  const requests = new Map<string, (r: Response) => void>();
  const start = mock(() => {});
  const duck = mock((_active: boolean) => {});
  const ctx = {
    state: 'running',
    currentTime: 0,
    decodeAudioData: async () => ({ duration: 3 }),
    createBufferSource: () => ({ start, connect() {}, stop() {}, disconnect() {}, context: ctx }),
  };
  const track = new VoiceTrack({
    getCtx: () => ctx,
    getVoiceBus: () => ({}),
    voiceActive: duck,
  } as unknown as AudioContextManager);
  globalThis.fetch = ((url: string) =>
    new Promise<Response>((resolve) => requests.set(url.split('/').pop()!.split('.')[0], resolve))) as typeof fetch;
  async function resolve(id: 'sector1' | 'sector2', status = 200) {
    const loading = track.preload(id);
    requests.get(id)!(new Response('audio', { status }));
    await loading;
  }
  try {
    track.play('sector1', 400);
    ctx.currentTime = 0.5;
    await resolve('sector1');
    expect(start).not.toHaveBeenCalled();
    track.clear();
    track.play('sector1');
    track.play('sector2');
    await resolve('sector1');
    expect(start).not.toHaveBeenCalled();
    ctx.currentTime = 1.7;
    await resolve('sector2');
    expect(start).toHaveBeenCalledTimes(1);
    track.clear();
    expect(duck).toHaveBeenLastCalledWith(false);
    track.play('drive');
    const stale = track.preload('drive');
    track.clear();
    requests.get('drive')!(new Response('audio'));
    await stale;
    expect(start).toHaveBeenCalledTimes(1);
    expect(duck).toHaveBeenCalledTimes(2);
    track.play('sector1');
    await resolve('sector1', 503);
    expect(start).toHaveBeenCalledTimes(1);
    track.play('sector1');
    await resolve('sector1');
    expect(start).toHaveBeenCalledTimes(2);
  } finally {
    track.clear();
    globalThis.fetch = original;
  }
});
