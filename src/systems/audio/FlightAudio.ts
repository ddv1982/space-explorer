import type { AudioContextManager } from './AudioContextManager';

type Cue = 'gear' | 'release' | 'dock' | 'descent' | 'touchdown' | 'launch' | 'recall';

/** One cinematic channel on the effects bus. Skipping invalidates pending
 * decodes as well as fading live audio. The shared context handles pause. */
export class FlightAudio {
  private cache = new Map<Cue, Promise<AudioBuffer | undefined>>();
  private current?: { source: AudioBufferSourceNode; gain: GainNode };
  private generation = 0;
  constructor(private audio: AudioContextManager) {}
  prepare(cue: Cue) {
    const ctx = this.audio.getCtx();
    if (!ctx) return;
    const cached = this.cache.get(cue);
    if (cached) return cached;
    const entry = fetch('/assets/flight/' + cue + '.mp3')
      .then(async (response) => {
        if (!response.ok) throw Error('Missing flight audio');
        return ctx.decodeAudioData(await response.arrayBuffer());
      })
      .catch(() => {
        this.cache.delete(cue);
        return undefined;
      });
    this.cache.set(cue, entry);
    return entry;
  }
  play(cue: Exclude<Cue, 'gear'>) {
    this.stop();
    const ctx = this.audio.getCtx(),
      bus = this.audio.getSfxBus();
    if (!ctx || !bus) return;
    const token = this.generation,
      start = ctx.currentTime;
    void this.prepare(cue)?.then((buffer) => {
      const offset = ctx.currentTime - start;
      if (!buffer || token !== this.generation || ctx.state === 'closed' || offset >= buffer.duration) return;
      const source = ctx.createBufferSource(),
        gain = ctx.createGain();
      source.buffer = buffer;
      source.connect(gain).connect(bus);
      gain.gain.value = cue === 'descent' ? 0.48 : 0.72;
      source.onended = () => {
        if (this.current?.source === source) this.current = undefined;
        source.disconnect();
        gain.disconnect();
      };
      this.current = { source, gain };
      source.start(0, offset);
    });
  }
  stop() {
    this.generation++;
    if (!this.current) return;
    const { source, gain } = this.current,
      now = source.context.currentTime;
    gain.gain.setTargetAtTime(0, now, 0.012);
    source.stop(now + 0.06);
    this.current = undefined;
  }
  clear() {
    this.stop();
    this.cache.clear();
  }
}
