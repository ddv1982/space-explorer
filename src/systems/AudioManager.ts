import { FilmSound, type FilmCue } from './audio/FilmSound';
import { FlightAudio } from './audio/FlightAudio';
import { VoiceTrack } from './audio/VoiceTrack';
import { loadAudioVolumes, saveAudioVolumes, type AudioVolumes } from '../config/audioSettings';
import { AudioContextManager } from './audio/AudioContextManager';
import { MusicManager, type MusicTrack } from './audio/MusicManager';
import { SfxPlayer } from './audio/SfxPlayer';
import type { SfxId } from './audio/sfx/recipes';

export type AudioPauseReason = 'gameplay' | 'visibility';

export class AudioManager {
  private contextManager = new AudioContextManager();
  readonly flight = new FlightAudio(this.contextManager);
  private film = new FilmSound(this.contextManager);
  readonly speech = new VoiceTrack(this.contextManager);
  private sfxPlayer = new SfxPlayer(this.contextManager);
  private musicManager = new MusicManager(this.contextManager);
  private pauseReasons = new Set<AudioPauseReason>();
  private volumes: AudioVolumes | null = null;

  init(): void {
    this.contextManager.init();
    this.applyVolumes();
    this.sfxPlayer.prewarm();
  }

  private getStoredVolumes(): AudioVolumes {
    this.volumes ??= loadAudioVolumes();
    return this.volumes;
  }

  private applyVolumes(): void {
    const volumes = this.getStoredVolumes();
    this.speech.setVolume(volumes.voice);
    this.contextManager.setEffectVolumes(volumes);
    this.musicManager.setMusicVolume(volumes.music);
  }

  private ensureContext(): boolean {
    const isReady = this.contextManager.ensureContext();
    if (!isReady) {
      this.speech.clear();
      this.film.clear();
      this.musicManager.resetNodes();
      this.contextManager.resetNodes();
      return false;
    }

    if (this.pauseReasons.size > 0) {
      this.contextManager.suspend();
    } else {
      this.contextManager.resume();
    }
    return true;
  }

  /** `pan` runs from -1 (left edge) to 1 (right edge). */
  playSfx(id: SfxId, pan = 0): void {
    // Audio is suspended while paused; a sound started now would only burst out on resume.
    if (this.pauseReasons.size > 0) return;
    this.sfxPlayer.play(id, pan);
  }

  /** Menu and button feedback: the press may be the page's first gesture, so audio resumes first. */
  playUi(id: 'uiClick' | 'uiConfirm' | 'uiMove' = 'uiClick'): void {
    this.resumeFromUserGesture();
    this.playSfx(id);
  }

  resumeFromUserGesture(): void {
    if (this.pauseReasons.size > 0) return;
    this.contextManager.resumeFromUserGesture();
    this.musicManager.activate();
  }

  /** Starts a track, or crossfades to it when music is already playing. */
  startMusic(track: MusicTrack, arrangement = 1): void {
    if (!this.ensureContext()) return;
    this.musicManager.playMusic(track, arrangement);
  }

  // Lazy scenes own the sources. The mixer retains volume, ducking and pause.
  ambience() {
    const bus = this.contextManager.getSfxBus();
    const noise = this.contextManager.getNoiseBuffer('pink');
    const mix = this.contextManager.getLandscape();
    return bus && noise && mix ? { bus, noise, ...mix } : undefined;
  }

  playDiscoveryNote(note: number, strength: number, delay = 0, wave?: OscillatorType, pan = 0): void {
    if (!this.pauseReasons.size) this.musicManager.signal(note, strength, delay, wave, pan);
  }

  /** A film's own sound. It ends early with `stopFilm`, or rings out into the next scene. */
  playFilmCue(cue: FilmCue): void {
    if (!this.pauseReasons.size) this.film.play(cue);
  }

  stopFilm(): void {
    this.film.stop();
  }

  thinScore(thin: boolean): void {
    this.contextManager.thinScore(thin);
  }

  musicBeat(): number | undefined {
    return this.musicManager.beat();
  }

  stopMusic(): void {
    this.musicManager.stopMusic();
  }

  setPaused(reason: AudioPauseReason, paused: boolean): void {
    if (paused) {
      this.pauseReasons.add(reason);
    } else {
      this.pauseReasons.delete(reason);
    }

    if (this.pauseReasons.size > 0) {
      this.contextManager.suspend();
    } else {
      this.contextManager.resume();
    }
  }

  getPauseReasons(): readonly AudioPauseReason[] {
    return [...this.pauseReasons].sort();
  }

  getContextState(): AudioContextState | null {
    return this.contextManager.getState();
  }

  setMusicIntensity(intensity: number, arrangement = 1): void {
    if (!this.ensureContext()) return;
    this.musicManager.setMusicIntensity(intensity, arrangement);
  }

  getVolumes(): AudioVolumes {
    return { ...this.getStoredVolumes() };
  }

  /** Applies and remembers one volume (0-1); returns the clamped values now in effect. */
  setVolume(channel: keyof AudioVolumes, volume: number): AudioVolumes {
    const volumes = this.getStoredVolumes();
    volumes[channel] = Math.min(1, Math.max(0, volume));
    this.ensureContext();
    this.applyVolumes();
    saveAudioVolumes(volumes);
    return this.getVolumes();
  }

  destroy(): void {
    this.flight.clear();
    this.film.clear();
    this.speech.clear();
    this.pauseReasons.clear();
    this.musicManager.resetNodes();
    this.contextManager.destroy();
  }
}

export const audioManager = new AudioManager();
