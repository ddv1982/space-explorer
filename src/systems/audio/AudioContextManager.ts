import type { AudioVolumes } from '../../config/audioSettings';
import type { MusicNoiseCharacterConfig } from '../../config/LevelsConfig';
import { createNoiseBuffer } from './procedural/noiseBuffer';

type WebkitAudioWindow = Window &
  typeof globalThis & {
    webkitAudioContext?: typeof AudioContext;
  };

const MUSIC_BUS_LEVEL = 0.26;
/** The score's lowest note passes at the first, and at the second it has lost its weight. */
const FULL_SCORE_HZ = 12;
const THIN_SCORE_HZ = 180;
const SFX_BUS_LEVEL = 0.5;

export class AudioContextManager {
  private ctx: AudioContext | null = null;
  private musicBus: GainNode | null = null;
  private musicDuck: GainNode | null = null;
  private voiceBus: GainNode | null = null;
  private voiceDuck: GainNode | null = null;
  /** Takes the low end out of the score while the flight is close to the ground. */
  private body: BiquadFilterNode | null = null;
  private landscape?: { environment: GainNode; engines: GainNode; mix: GainNode };
  private sfxBus: GainNode | null = null;
  private sfxVolume = 1;
  private duckDepth = 0;
  private duckUntil = 0;
  private readonly noiseBuffers = new Map<string, AudioBuffer>();
  private desiredSuspended = false;
  private stateTransition: Promise<void> = Promise.resolve();
  private gestureResume: Promise<void> | null = null;

  getCtx(): AudioContext | null {
    return this.ctx;
  }

  /** Music input. It passes through the duck gain, then shares the limiter with effects. */
  getMusicBus(): GainNode | null {
    return this.musicBus;
  }

  getVoiceBus() {
    return this.voiceBus;
  }
  setVoiceVolume(value: number) {
    if (!this.ctx || !this.voiceBus) return;
    const gain = this.voiceBus.gain;
    gain.cancelScheduledValues(this.ctx.currentTime);
    if (this.ctx.state === 'running') gain.setTargetAtTime(value * 0.84, this.ctx.currentTime, 0.015);
    else gain.value = value * 0.84;
  }
  voiceActive(active: boolean) {
    if (!this.ctx || !this.voiceDuck) return;
    const now = this.ctx.currentTime;
    this.landscape?.mix.gain.setTargetAtTime(active ? 0.54 : 1, now, active ? 0.05 : 0.35);
    this.voiceDuck.gain.cancelScheduledValues(now);
    this.voiceDuck.gain.setTargetAtTime(active ? 0.72 : 1, now, active ? 0.035 : 0.18);
  }
  getSfxBus(): GainNode | null {
    return this.sfxBus;
  }

  getLandscape() {
    return this.landscape;
  }
  setEffectVolumes({ effects, environment, engines }: AudioVolumes) {
    this.sfxVolume = effects;
    if (!this.ctx || !this.sfxBus || !this.landscape) return;
    const ctx = this.ctx;
    function set({ gain }: GainNode, volume: number) {
      const level = SFX_BUS_LEVEL * volume;
      // A suspended context would otherwise resume at the previous level.
      gain.cancelScheduledValues(ctx.currentTime);
      if (ctx.state === 'running') gain.setTargetAtTime(level, ctx.currentTime, 0.02);
      else gain.value = level;
    }
    set(this.sfxBus, effects);
    set(this.landscape.environment, environment);
    set(this.landscape.engines, engines);
  }

  /**
   * Dips the music by `depth` (0-1) and lets it recover over `seconds`. The dip follows the effects
   * volume, so muted effects leave the music untouched.
   */
  duckMusic(depth: number, seconds: number): void {
    depth *= this.sfxVolume;
    if (!this.ctx || !this.musicDuck || depth <= 0) return;
    const now = this.ctx.currentTime;
    // A lighter dip must not cut short a deeper one that is still recovering.
    if (now < this.duckUntil && depth < this.duckDepth) return;
    this.duckDepth = depth;
    this.duckUntil = now + seconds;
    const gain = this.musicDuck.gain;
    gain.cancelScheduledValues(now);
    gain.setTargetAtTime(1 - depth, now, 0.015);
    gain.setTargetAtTime(1, now + 0.09, seconds / 3);
  }

  /** Holds the score silent for `seconds`, then lets it swell back. 0 brings it back at once. */
  hush(seconds: number): void {
    if (!this.ctx || !this.musicDuck) return;
    const awake = this.ctx.state === 'running';
    if (seconds && !awake) return;
    const now = this.ctx.currentTime;
    this.duckDepth = seconds ? 1 : 0;
    // The return counts too, or the next lighter dip would snap the score back up.
    this.duckUntil = seconds ? now + seconds + 1.5 : 0;
    const { gain } = this.musicDuck;
    gain.cancelScheduledValues(now);
    if (!awake) {
      gain.value = 1;
      return;
    }
    if (seconds) gain.setTargetAtTime(0.02, now, 0.07);
    gain.setTargetAtTime(1, now + seconds, seconds ? 0.5 : 0.1);
  }

  /** Thin the score out, or give it its weight back. */
  thinScore(thin: boolean): void {
    if (!this.ctx || !this.body) return;
    const { frequency } = this.body;
    const now = this.ctx.currentTime;
    const target = thin ? THIN_SCORE_HZ : FULL_SCORE_HZ;
    frequency.cancelScheduledValues(now);
    // Losing weight takes the length of the descent. It returns in one breath.
    if (this.ctx.state === 'running') frequency.setTargetAtTime(target, now, thin ? 0.9 : 0.16);
    else frequency.value = target;
  }

  getState(): AudioContextState | null {
    return this.ctx?.state ?? null;
  }

  init(): void {
    try {
      if (this.ctx?.state === 'closed') {
        this.resetNodes();
      }

      if (this.ctx) {
        this.ensureGains();
        if (this.desiredSuspended) this.queueStateTransition();
        return;
      }

      const AudioContextCtor = window.AudioContext || (window as WebkitAudioWindow).webkitAudioContext;
      if (!AudioContextCtor) {
        this.resetNodes();
        return;
      }

      this.ctx = new AudioContextCtor();
      // WebKit can auto-start a newly created context after the initial
      // visibility check already saw it suspended.
      this.ctx.onstatechange = () => {
        if (this.desiredSuspended && this.ctx?.state === 'running') this.queueStateTransition();
      };
      this.ensureGains();
      if (this.desiredSuspended) this.queueStateTransition();
    } catch {
      this.resetNodes();
    }
  }

  private ensureGains(): void {
    if (!this.ctx) return;

    if (!this.musicBus) {
      // Everything meets in one limiter, so stacked explosions over full music cannot clip.
      const limiter = this.ctx.createDynamicsCompressor();
      limiter.threshold.value = -4;
      limiter.knee.value = 4;
      limiter.ratio.value = 12;
      limiter.attack.value = 0.002;
      limiter.release.value = 0.2;
      limiter.connect(this.ctx.destination);

      this.musicBus = this.ctx.createGain();
      this.musicBus.gain.value = MUSIC_BUS_LEVEL;
      this.musicDuck = this.ctx.createGain();
      this.musicBus.connect(this.musicDuck);
      this.voiceDuck = this.ctx.createGain();
      this.body = this.ctx.createBiquadFilter();
      this.body.type = 'highpass';
      this.body.frequency.value = FULL_SCORE_HZ;
      this.musicDuck.connect(this.body);
      this.body.connect(this.voiceDuck);
      this.voiceDuck.connect(limiter);
      this.voiceBus = this.ctx.createGain();
      this.voiceBus.connect(limiter);

      this.sfxBus = this.ctx.createGain();
      this.sfxBus.gain.value = SFX_BUS_LEVEL * this.sfxVolume;
      this.sfxBus.connect(limiter);
      const mix = this.ctx.createGain(),
        environment = this.ctx.createGain(),
        engines = this.ctx.createGain();
      environment.connect(mix);
      engines.connect(mix);
      mix.connect(limiter);
      this.landscape = { mix, environment, engines };
    }
  }

  getNoiseBuffer(color: MusicNoiseCharacterConfig['color'] = 'white'): AudioBuffer | null {
    if (!this.ctx) return null;

    let buffer = this.noiseBuffers.get(color);
    if (!buffer) {
      buffer = createNoiseBuffer(this.ctx, color);
      this.noiseBuffers.set(color, buffer);
    }
    return buffer;
  }

  ensureContext(): boolean {
    if (!this.ctx) return false;
    if (this.ctx.state === 'closed') {
      this.resetNodes();
      return false;
    }
    return true;
  }

  suspend(): void {
    if (this.desiredSuspended && (!this.ctx || this.ctx.state === 'suspended')) {
      return;
    }
    this.desiredSuspended = true;
    this.queueStateTransition();
  }

  resume(): void {
    if (!this.desiredSuspended && (!this.ctx || this.ctx.state === 'running')) {
      return;
    }
    this.desiredSuspended = false;
    this.queueStateTransition();
  }

  resumeFromUserGesture(): void {
    const context = this.ctx;
    // Anything but running or closed needs waking: Safari also reports 'interrupted'.
    const asleep = context && context.state !== 'running' && context.state !== 'closed';
    if (!context || !asleep || this.desiredSuspended || this.gestureResume) {
      return;
    }

    let resume: Promise<void>;
    try {
      // Invocation must remain in the trusted input stack; awaiting or queueing
      // this call can lose browser user activation.
      resume = context.resume();
    } catch {
      return;
    }

    const trackedResume = Promise.resolve(resume).then(
      () => {
        if (this.gestureResume === trackedResume) this.gestureResume = null;
        if (this.ctx === context) this.queueStateTransition();
      },
      () => {
        if (this.gestureResume === trackedResume) this.gestureResume = null;
      }
    );
    this.gestureResume = trackedResume;
  }

  private queueStateTransition(): void {
    this.stateTransition = this.stateTransition
      .catch((): void => undefined)
      .then(async () => {
        const context = this.ctx;
        if (!context || context.state === 'closed') return;

        while (context === this.ctx) {
          if (this.desiredSuspended && context.state === 'running') {
            await context.suspend();
            continue;
          }
          if (!this.desiredSuspended && context.state === 'suspended') {
            await context.resume();
            continue;
          }
          break;
        }
      })
      .catch((): void => undefined);
  }

  resetNodes(): void {
    if (this.ctx) this.ctx.onstatechange = null;
    this.ctx = null;
    this.voiceBus = this.voiceDuck = null;
    this.musicBus = null;
    this.musicDuck = this.body = null;
    this.sfxBus = null;
    this.landscape = undefined;
    this.duckDepth = 0;
    this.duckUntil = 0;
    this.noiseBuffers.clear();
    this.desiredSuspended = false;
    this.gestureResume = null;
  }

  destroy(): void {
    const context = this.ctx;
    this.resetNodes();
    if (context) {
      void context.close().catch(() => {
        // Best effort close during shutdown.
      });
    }
  }
}
