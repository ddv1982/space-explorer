import { radioSetting, type Line } from '@/config/story/chapters';
import { recordings } from '@/config/story/recordings';
import type { AudioContextManager } from './AudioContextManager';

/** One foreground voice and a small lookahead. Scene changes invalidate late decodes. */
export class VoiceTrack {
  private cache = new Map<Line, Promise<AudioBuffer | undefined>>();
  private request = new AbortController();
  private source?: AudioBufferSourceNode;
  private cue?: Line;
  private started = 0;
  private offset = 0;
  private generation = 0;
  private volume = 1;
  constructor(private audio: AudioContextManager) {}

  setVolume(level: number) {
    this.volume = level;
    this.audio.setVoiceVolume(level);
    if (!level) this.stop();
  }

  preload(id: Line) {
    const ctx = this.audio.getCtx();
    if (!ctx || !this.volume || radioSetting.get() !== 'full') return;
    const hit = this.cache.get(id);
    if (hit) return hit;
    const loading = fetch('/assets/voice/' + id + '.mp3?v=' + recordings[id][0], { signal: this.request.signal })
      .then(async (response) => (response.ok ? ctx.decodeAudioData(await response.arrayBuffer()) : undefined))
      .catch(() => undefined);
    if (this.cache.size >= 4) this.cache.delete(this.cache.keys().next().value!);
    this.cache.set(id, loading);
    return loading;
  }

  play(id: Line, offset = 0) {
    this.stop();
    this.cue = id;
    this.offset = offset;
    this.resume();
  }

  resume() {
    const id = this.cue;
    const ctx = this.audio.getCtx();
    const bus = this.audio.getVoiceBus();
    if (!id || !ctx || !bus || this.source) return;
    const token = ++this.generation;
    const requested = ctx.currentTime;
    void this.preload(id)?.then((buffer) => {
      // A very late line would talk over the next caption. Keep the text instead.
      if (
        !buffer ||
        token !== this.generation ||
        ctx.state === 'closed' ||
        ctx.currentTime - requested > 0.8 ||
        this.offset >= buffer.duration
      )
        return;
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(bus);
      source.onended = () => {
        if (this.source !== source) return;
        this.source = undefined;
        this.cue = undefined;
        source.disconnect();
        this.audio.voiceActive(false);
      };
      this.started = ctx.currentTime;
      this.source = source;
      this.audio.voiceActive(true);
      source.start(this.started, this.offset);
    });
  }

  hold() {
    this.generation++;
    const source = this.source;
    // A caption can outlast the recording. A finished voice should stay silent.
    if (!source) return this.cue ? this.offset : null;
    this.offset += Math.max(0, source.context.currentTime - this.started);
    this.source = undefined;
    source.onended = null;
    source.stop();
    source.disconnect();
    this.audio.voiceActive(false);
    return this.offset;
  }

  stop() {
    this.hold();
    this.cue = undefined;
    this.offset = 0;
  }

  clear() {
    this.stop();
    this.request.abort();
    this.request = new AbortController();
    this.cache.clear();
  }
}
