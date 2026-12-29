import type { AudioContextManager } from './AudioContextManager';

// Duration, attack (seconds), peak gain, low-pass sweep (Hz), resonance (dB).
const EFFECTS = {
  thunder: [2.85, 0.075, 0.61, 245, 58, 2],
  hull: [1.32, 0.21, 0.22, 380, 106, 13],
  glove: [0.43, 0.009, 0.41, 1060, 115, 0.65],
} as const;

/** One sound a film asks for, at a point in its script. */
export type FilmCue = { at: number } & (
  | { /** Seconds of silence in the score before it returns. */ hush: number }
  | { /** Weight of a deep swell under something vast, from 0 to 1. */ swell: number }
  | { effect: keyof typeof EFFECTS }
  | {
      /** Engines go past the camera, from one side to the other. -1 is far left. */
      pass: readonly [from: number, to: number];
      seconds: number;
      /** 0.3 for a pilot's ship, 1 for a carrier. */
      size: number;
    }
);

/** The sound of mass and movement. Every source is made here, so a film downloads nothing for it. */
export class FilmSound {
  private live = new Set<{ out: GainNode; end: number; sources: AudioScheduledSourceNode[] }>();
  constructor(private audio: AudioContextManager) {}

  play(cue: FilmCue) {
    if ('hush' in cue) this.audio.hush(cue.hush);
    else if ('swell' in cue) this.swell(cue.swell);
    else if ('effect' in cue) this.effect(cue.effect);
    else this.pass(cue.pass, cue.seconds, cue.size);
  }

  private effect(kind: keyof typeof EFFECTS) {
    const [duration, rise, level, start, end, q] = EFFECTS[kind];
    const voice = this.voice('environment', duration);
    if (!voice) return;
    const { ctx, now, gain, noise } = voice;
    const body = ctx.createBiquadFilter();
    body.type = 'lowpass';
    body.Q.value = q;
    body.frequency.setValueAtTime(start, now);
    body.frequency.exponentialRampToValueAtTime(end, now + duration * 0.69);
    noise.connect(body).connect(gain);
    const amp = gain.gain;
    amp.setValueAtTime(0, now);
    amp.linearRampToValueAtTime(level, now + rise);
    // A second load on the frame, or the heel of the hand settling after the pads.
    amp.exponentialRampToValueAtTime(level * 0.25, now + duration * 0.22);
    amp.linearRampToValueAtTime(level * 0.72, now + duration * 0.31);
    amp.exponentialRampToValueAtTime(0.0001, now + duration);
  }

  /** Air and exhaust rise, drop in pitch as they go by, and fall away behind. */
  private pass([from, to]: readonly [number, number], seconds: number, size: number) {
    const voice = this.voice('engines', seconds);
    if (!voice) return;
    const { ctx, now, gain, noise } = voice;
    const near = now + seconds * 0.42;
    const pan = ctx.createStereoPanner();
    pan.pan.setValueAtTime(from, now);
    pan.pan.linearRampToValueAtTime(to, now + seconds);
    pan.connect(gain);

    const air = ctx.createBiquadFilter();
    air.type = 'bandpass';
    air.Q.value = 0.7;
    air.frequency.setValueAtTime(620 - 330 * size, now);
    air.frequency.exponentialRampToValueAtTime(1500 - 900 * size, near);
    air.frequency.exponentialRampToValueAtTime(260 - 130 * size, now + seconds);
    noise.connect(air).connect(pan);

    const pitch = 108 - 62 * size;
    const engine = ctx.createOscillator(),
      body = ctx.createBiquadFilter(),
      level = ctx.createGain();
    engine.type = 'sawtooth';
    engine.frequency.setValueAtTime(pitch * 1.12, now);
    engine.frequency.setValueAtTime(pitch * 1.12, near - seconds * 0.12);
    engine.frequency.exponentialRampToValueAtTime(pitch * 0.84, near + seconds * 0.16);
    body.type = 'lowpass';
    body.frequency.value = 300 - 110 * size;
    level.gain.value = 0.34;
    engine.connect(body).connect(level).connect(pan);
    voice.start(engine);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.3 + 0.34 * size, near);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
  }

  /** Felt more than heard: a low note that sinks, with air moving over it. */
  private swell(weight: number) {
    const seconds = 2.2 + 1.6 * weight;
    const voice = this.voice('environment', seconds);
    if (!voice) return;
    const { ctx, now, gain, noise } = voice;
    const low = ctx.createOscillator(),
      air = ctx.createBiquadFilter();
    low.frequency.setValueAtTime(74, now);
    low.frequency.exponentialRampToValueAtTime(41, now + seconds);
    low.connect(gain);
    voice.start(low);
    air.type = 'lowpass';
    air.frequency.setValueAtTime(420, now);
    air.frequency.exponentialRampToValueAtTime(90, now + seconds);
    noise.connect(air).connect(gain);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.62 * weight, now + 0.14);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
  }

  private voice(channel: 'engines' | 'environment', seconds: number) {
    const ctx = this.audio.getCtx(),
      mix = this.audio.getLandscape(),
      buffer = this.audio.getNoiseBuffer('pink');
    // A context that sleeps keeps its clock still. Sounds sent now would all burst out when it wakes.
    if (!ctx || ctx.state !== 'running' || !mix || !buffer) return;
    const now = ctx.currentTime;
    const gain = ctx.createGain(),
      out = ctx.createGain(),
      noise = ctx.createBufferSource();
    const sources: AudioScheduledSourceNode[] = [];
    const entry = { out, end: now + seconds, sources };
    const start = (source: AudioScheduledSourceNode) => {
      source.start(now);
      source.stop(now + seconds);
      sources.push(source);
    };
    noise.buffer = buffer;
    noise.loop = true;
    start(noise);
    gain.connect(out).connect(mix[channel]);
    noise.onended = () => {
      out.disconnect();
      this.live.delete(entry);
    };
    this.live.add(entry);
    return { ctx, now, gain, noise, start };
  }

  /** Skipping a film takes its sounds with it and gives the score back. */
  stop() {
    this.audio.hush(0);
    for (const { out, end, sources } of this.live) {
      const now = out.context.currentTime;
      // The sound's own envelope stays as it is. Cancelling a ramp halfway would make it jump.
      out.gain.setTargetAtTime(0, now, 0.05);
      for (const source of sources) source.stop(Math.min(end, now + 0.3));
    }
    this.live.clear();
  }

  /** The audio context is gone, and every node with it. */
  clear() {
    this.live.clear();
  }
}
