// The Far Side of Dawn. The MP3 wraps one second of the opposite end around
// each boundary so decoder padding stays outside the 128-beat loop.
const LEAD_IN = 1;
const PERIOD = (128 * 60) / 90;

async function decodeTheme(ctx: AudioContext): Promise<AudioBuffer> {
  const response = await fetch('/assets/music/far-side-of-dawn.mp3', { signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw new Error('Ambient theme unavailable');
  const buffer = await ctx.decodeAudioData(await response.arrayBuffer());
  if (buffer.duration < LEAD_IN + PERIOD) throw new Error('Incomplete ambient theme');
  return buffer;
}

/** One playhead across menu, approaches and refits. Context suspension freezes it automatically. */
export class AmbientTheme {
  private buffer?: Promise<AudioBuffer>;
  private source?: AudioBufferSourceNode;
  private offset = 0;
  private startedAt = 0;

  get playing(): boolean {
    return this.source !== undefined;
  }

  load(ctx: AudioContext): Promise<AudioBuffer> {
    return (this.buffer ??= decodeTheme(ctx).catch((error) => {
      this.buffer = undefined;
      throw error;
    }));
  }

  play(ctx: AudioContext, buffer: AudioBuffer, output: AudioNode, at: number): void {
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.loopStart = LEAD_IN;
    source.loopEnd = LEAD_IN + PERIOD;
    source.connect(output);
    source.start(at, LEAD_IN + this.offset);
    this.startedAt = at;
    this.source = source;
  }

  stop(fadeSeconds = 0): void {
    if (!this.source) return;
    const at = this.source.context.currentTime + fadeSeconds;
    this.source.stop(at);
    this.offset = (this.offset + Math.max(0, at - this.startedAt)) % PERIOD;
    this.source = undefined;
  }
}
