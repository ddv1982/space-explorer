import { story } from '@/config/story/catalog';
import { radioSetting, type Line } from '@/config/story/chapters';
import type { AudioContextManager } from './AudioContextManager';

// A slow or missing file must never hold a film indefinitely.
const MAX_START_DELAY_MS = 2000;

/** One foreground voice and four cached clips. The shared context owns pause/resume. */
export class VoiceTrack {
  private cache = new Map<Line, Promise<AudioBuffer | undefined>>();
  private request = new AbortController();
  private source?: AudioBufferSourceNode;
  private generation = 0;
  private volume = 1;
  constructor(private audio: AudioContextManager) {}

  get speaking() {
    return !!this.source && this.source.context.state === 'running';
  }

  setVolume(level: number) {
    this.volume = level;
    this.audio.setVoiceVolume(level);
    if (!level) this.stop();
  }

  preload(id: Line) {
    const ctx = this.audio.getCtx();
    if (!ctx || !this.volume || radioSetting.get() !== 'full' || !story.recordings[id][0]) return;
    const hit = this.cache.get(id);
    if (hit) return hit;
    const loading = fetch('/assets/voice/' + id + '.mp3?v=' + story.recordings[id][0], { signal: this.request.signal })
      .then(async (response) => (response.ok ? ctx.decodeAudioData(await response.arrayBuffer()) : undefined))
      .catch(() => undefined);
    if (this.cache.size >= 4) this.cache.delete(this.cache.keys().next().value!);
    this.cache.set(id, loading);
    // Allow a failed lookahead to retry when its line actually comes due.
    void loading.then((buffer) => {
      if (!buffer && this.cache.get(id) === loading) this.cache.delete(id);
    });
    return loading;
  }

  play(id: Line, startWindowMs = MAX_START_DELAY_MS) {
    this.stop();
    const ctx = this.audio.getCtx();
    const bus = this.audio.getVoiceBus();
    if (!ctx || !bus) return;
    const token = this.generation;
    const deadline = ctx.currentTime + Math.min(startWindowMs, MAX_START_DELAY_MS) / 1000;
    void this.preload(id)?.then((buffer) => {
      if (
        !buffer ||
        token !== this.generation ||
        ctx.state === 'closed' ||
        ctx.currentTime > deadline ||
        radioSetting.get() !== 'full'
      )
        return;
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(bus);
      source.onended = () => {
        if (this.source !== source) return;
        this.source = undefined;
        source.disconnect();
        this.audio.voiceActive(false);
      };
      this.source = source;
      this.audio.voiceActive(true);
      source.start();
    });
  }

  // An encounter can end while the file is decoding. Leave a live source alone.
  cancelPending() {
    this.generation++;
  }

  stop() {
    this.cancelPending();
    if (!this.source) return;
    this.source.onended = null;
    this.source.stop();
    this.source.disconnect();
    this.source = undefined;
    this.audio.voiceActive(false);
  }
  clear() {
    this.stop();
    this.request.abort();
    this.request = new AbortController();
    this.cache.clear();
  }
}
