import { getTrackStepsPerBar } from './procedural/musicIntent';
import { idleWarmup } from '@/utils/idleWarmup';
import { getLevelConfig, type ProceduralMusicTrackConfig } from '../../config/LevelsConfig';
import { AmbientTheme } from './ambientTheme';
import { AudioContextManager } from './AudioContextManager';
import { applyMusicSpace, createMusicBus, disconnectMusicBus, type MusicBus } from './procedural/bus';
import {
  getMusicStepSeconds,
  MAXIMUM_MUSIC_INTENSITY,
  MINIMUM_MUSIC_INTENSITY,
  scheduleTrackStep,
} from './procedural/scheduleStep';

/** Loudness barely follows intensity: layers entering and leaving carry the dynamics instead. */
const MINIMUM_OUTPUT_INTENSITY = 0.9;
const MUSIC_OUTPUT_GAIN_BOOST = 2.9;
const SCHEDULE_INTERVAL_MS = 45;
const SCHEDULE_AHEAD_SECONDS = 0.22;
/**
 * A track change fades the old track out on its own bus, tails included, while the new track comes
 * in from its first bar on a fresh one.
 */
const CROSSFADE_OUT_SECONDS = 0.45;
const CROSSFADE_IN_SECONDS = 0.35;
const CROSSFADE_OVERLAP_SECONDS = 0.25;

export type MusicTrack = ProceduralMusicTrackConfig | 'ambient';

export class MusicManager {
  private ambient = new AmbientTheme();
  private activated = false;
  private bus: MusicBus | null = null;
  private spare: MusicBus | null = null;
  private cancelWarmup?: () => void;
  private timer: number | null = null;
  private activeTrack: MusicTrack | null = null;
  private retiringBuses = new Map<MusicBus, number>();
  private stepIndex = 0;
  private nextStepTime = 0;
  private intensity = 1;
  private arrangement = 1;
  private barMix = 1;
  private volume = 1;

  constructor(private readonly contextManager: AudioContextManager) {}

  activate(): void {
    if (this.activated) return;
    this.activated = true;
    // Give launch assets the first bar of Dawn (90 BPM), even when autoplay is allowed.
    if (this.activeTrack === 'ambient' && this.volume) {
      this.timer = window.setTimeout(
        () => {
          this.timer = null;
          void this.startAmbient();
        },
        (4 * 60000) / 90
      );
    }
  }

  private cancelSchedule(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
    this.bus?.output.context.removeEventListener('statechange', this.startAmbient);
  }

  /** Fades the current bus out with everything still sounding on it, then disconnects it. */
  private retireBus(ctx: AudioContext): void {
    const bus = this.bus;
    if (!bus) return;
    this.bus = null;

    const now = ctx.currentTime;
    this.ambient.stop(CROSSFADE_OUT_SECONDS);
    bus.fade.gain.cancelScheduledValues(now);
    bus.fade.gain.setValueAtTime(bus.fade.gain.value, now);
    bus.fade.gain.linearRampToValueAtTime(0.001, now + CROSSFADE_OUT_SECONDS);
    const timer = window.setTimeout(
      () => {
        this.retiringBuses.delete(bus);
        disconnectMusicBus(bus);
      },
      (CROSSFADE_OUT_SECONDS + 0.1) * 1000
    );
    this.retiringBuses.set(bus, timer);
  }

  resetNodes(): void {
    this.stopMusic();
    this.ambient = new AmbientTheme();
  }

  playMusic(track: MusicTrack, arrangement = 1): void {
    const ctx = this.contextManager.getCtx();
    const destination = this.contextManager.getMusicBus();
    if (!ctx || !destination) return;
    if (this.bus && this.bus.output.context !== ctx) this.resetNodes();
    if (this.activeTrack === track) return;

    const crossfading = this.activeTrack !== null;
    this.cancelSchedule();
    if (crossfading) this.retireBus(ctx);
    // Assigning a fresh convolution impulse can block the boss-entry frame.
    // Keep one silent bus ready, without reusing a previous track's tails.
    this.bus = this.spare ?? createMusicBus(ctx);
    this.bus.output.connect(destination);
    this.spare = null;
    this.cancelWarmup ??= idleWarmup(() => {
      this.cancelWarmup = undefined;
      if (ctx === this.contextManager.getCtx() && ctx.state !== 'closed') this.spare = createMusicBus(ctx);
    });
    this.arrangement = arrangement;
    this.activeTrack = track;
    this.applyOutputGain(0);
    this.bus.fade.gain.value = 0;

    if (track === 'ambient') {
      void this.startAmbient();
      return;
    }

    this.stepIndex = 0;
    this.nextStepTime = ctx.currentTime + (crossfading ? CROSSFADE_OVERLAP_SECONDS : 0.02);
    applyMusicSpace(ctx, this.bus, track.space, getMusicStepSeconds(track), ctx.currentTime);
    const fade = this.bus.fade.gain;
    fade.setValueAtTime(0, this.nextStepTime);
    fade.linearRampToValueAtTime(1, this.nextStepTime + (crossfading ? CROSSFADE_IN_SECONDS : 0.08));
    this.schedule();
  }

  private startAmbient = async (): Promise<void> => {
    if (!this.activated || !this.volume || this.timer !== null || this.ambient.playing) return;
    const ctx = this.contextManager.getCtx();
    const bus = this.bus;
    if (!ctx || !bus || this.activeTrack !== 'ambient') return;
    if (ctx.state !== 'running') {
      ctx.addEventListener('statechange', this.startAmbient, { once: true });
      return;
    }
    try {
      const buffer = await this.ambient.load(ctx);
      // A slow download must never replace a sector, boss or stopped soundtrack.
      if (bus !== this.bus || !this.volume || this.ambient.playing) return;
      const at = ctx.currentTime + 0.02;
      this.ambient.play(ctx, buffer, bus.dry, at);
      bus.fade.gain.setValueAtTime(0, at);
      bus.fade.gain.linearRampToValueAtTime(1, at + 0.65);
    } catch {
      if (bus === this.bus && this.volume) this.playMusic(getLevelConfig(1).music.stage);
    }
  };

  /** A bell in the same key as Dawn. It follows the music volume, pause and scene fade. */
  signal(note: number, strength: number, delay = 0, wave: OscillatorType = 'sine', pan = 0): void {
    const ctx = this.contextManager.getCtx();
    if (!ctx || !this.bus || !this.volume || !this.activeTrack) return;
    const voice = ctx.createOscillator(),
      envelope = ctx.createGain(),
      now = ctx.currentTime + delay;
    voice.type = wave;
    voice.frequency.value = 440 * 2 ** (note / 12);
    envelope.gain.setValueAtTime(0, now);
    envelope.gain.linearRampToValueAtTime(0.055 * strength, now + 0.085);
    envelope.gain.exponentialRampToValueAtTime(0.0001, now + 2.6);
    voice.connect(envelope);
    if (pan && ctx.createStereoPanner) {
      const stereo = ctx.createStereoPanner();
      stereo.pan.value = Math.min(1, Math.max(-1, pan));
      envelope.connect(stereo).connect(this.bus.space);
    } else envelope.connect(this.bus.space);
    voice.start(now);
    voice.stop(now + 2.65);
  }

  stopMusic(): void {
    this.cancelSchedule();
    this.ambient.stop();
    this.cancelWarmup?.();
    this.cancelWarmup = undefined;
    disconnectMusicBus(this.spare);
    this.spare = null;
    disconnectMusicBus(this.bus);
    for (const [bus, timer] of this.retiringBuses) {
      clearTimeout(timer);
      disconnectMusicBus(bus);
    }
    this.retiringBuses.clear();
    this.bus = null;
    this.activeTrack = null;
    this.intensity = 1;
  }

  setMusicIntensity(intensity: number, arrangement = 1): void {
    this.arrangement = arrangement;
    const clamped = Math.min(MAXIMUM_MUSIC_INTENSITY, Math.max(MINIMUM_MUSIC_INTENSITY, intensity));
    if (Math.abs(clamped - this.intensity) < 0.01) return;
    this.intensity = clamped;
    if (this.activeTrack !== 'ambient') this.applyOutputGain();
  }

  setMusicVolume(volume: number): void {
    const wasMuted = this.volume === 0;
    this.volume = Math.min(1, Math.max(0, volume));
    if (wasMuted && this.volume) void this.startAmbient();
    this.applyOutputGain(this.contextManager.getState() === 'running' ? 0.08 : 0);
  }

  private applyOutputGain(rampSeconds = 0.08): void {
    const ctx = this.contextManager.getCtx();
    if (!ctx || !this.bus) return;

    // The recorded master is already at listening level before the shared music bus.
    const level =
      this.activeTrack === 'ambient' ? 1 : Math.max(MINIMUM_OUTPUT_INTENSITY, this.intensity) * MUSIC_OUTPUT_GAIN_BOOST;
    const target = level * this.volume;
    const gain = this.bus.output.gain;
    gain.cancelScheduledValues(ctx.currentTime);
    gain.setValueAtTime(rampSeconds > 0 ? gain.value : target, ctx.currentTime);
    if (rampSeconds > 0) {
      gain.linearRampToValueAtTime(target, ctx.currentTime + rampSeconds);
    }
  }

  /** Beats played so far by a synthesised track, for scenery that moves with the score. */
  beat(): number | undefined {
    const ctx = this.contextManager.getCtx();
    if (!ctx || ctx.state !== 'running' || !this.timer || !this.activeTrack || this.activeTrack === 'ambient') return;
    return (
      Math.max(0, this.stepIndex - (this.nextStepTime - ctx.currentTime) / getMusicStepSeconds(this.activeTrack)) / 4
    );
  }

  private schedule(): void {
    const ctx = this.contextManager.getCtx();
    if (
      !ctx ||
      !this.contextManager.ensureContext() ||
      !this.bus ||
      !this.activeTrack ||
      this.activeTrack === 'ambient'
    ) {
      return;
    }

    const output = {
      ctx,
      dry: this.bus.dry,
      space: this.bus.space,
      getNoiseBuffer: (color?: Parameters<AudioContextManager['getNoiseBuffer']>[0]) =>
        this.contextManager.getNoiseBuffer(color),
    };
    while (this.nextStepTime < ctx.currentTime + SCHEDULE_AHEAD_SECONDS) {
      if (this.stepIndex % getTrackStepsPerBar(this.activeTrack) === 0) this.barMix = this.arrangement;
      scheduleTrackStep(output, this.activeTrack, this.stepIndex, this.nextStepTime, this.intensity, this.barMix);
      this.stepIndex += 1;
      this.nextStepTime += getMusicStepSeconds(this.activeTrack);
    }

    this.timer = window.setTimeout(() => this.schedule(), SCHEDULE_INTERVAL_MS);
  }
}
