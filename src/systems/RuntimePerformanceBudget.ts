import { getVisualQualityProfile } from '@/config/visualQuality';

export interface RuntimePerformanceSnapshot {
  enabled: boolean;
  headroom: boolean;
  pressureLevel: number;
  particleScale: number;
  trailIntervalScale: number;
  sampleCount: number;
  frameBudgetMs: number;
  droppedFrameRatio: number;
}

const LEVELS = [
  { particleScale: 1, trailIntervalScale: 1 },
  { particleScale: 0.78, trailIntervalScale: 1.35 },
  { particleScale: 0.58, trailIntervalScale: 1.75 },
  { particleScale: 0.42, trailIntervalScale: 2.25 },
] as const;

const SAMPLE_WINDOW = 120;
const DEGRADE_RATIO = 0.12;
const RECOVER_RATIO = 0.025;
const RECOVERY_WINDOWS = 4;
const DENSITY_GAP_MS = 18;

export class RuntimePerformanceBudget {
  private pressureLevel = 0;
  private headroom = false;
  private readonly intervals = new Float32Array(SAMPLE_WINDOW);
  private count = 0;
  private frameBudgetMs = 1000 / 60;
  private recoveryWindows = 0;
  private droppedFrameRatio = 0;
  private listeners = new Set<(snapshot: RuntimePerformanceSnapshot) => void>();

  constructor(private readonly enabledResolver: () => boolean = () => getVisualQualityProfile().tier !== 'low') {}

  isEnabled(): boolean {
    return this.enabledResolver();
  }

  sampleFrame(deltaMs: number): void {
    if (!this.isEnabled() || !Number.isFinite(deltaMs) || deltaMs <= 0 || deltaMs > 250) return;
    this.intervals[this.count++] = deltaMs;
    if (this.count < SAMPLE_WINDOW) return;
    this.count = 0;

    // The faster quartile estimates the display cadence without trusting a
    // single early frame. Keep the last faster cadence for one window when
    // the whole display slows down, then adapt if the change persists.
    this.intervals.sort();
    const interval = Math.max(1000 / 144, Math.min(1000 / 60, this.intervals[SAMPLE_WINDOW / 4]));
    // A missed high-refresh tick can trim secondary effects. Only sustained
    // gaps below 60 fps justify reducing resolution or disabling lighting.
    const threshold = Math.min(22, Math.min(interval, this.frameBudgetMs) * 1.32);
    this.frameBudgetMs = interval;
    let dropped = 0;
    for (let i = SAMPLE_WINDOW - 1; i >= 0 && this.intervals[i] > threshold; i--) dropped++;
    this.droppedFrameRatio = dropped / SAMPLE_WINDOW;

    const sustainedGaps = this.intervals[SAMPLE_WINDOW - Math.ceil(SAMPLE_WINDOW * DEGRADE_RATIO)] > DENSITY_GAP_MS;
    if (
      this.droppedFrameRatio >= DEGRADE_RATIO &&
      (this.pressureLevel === 0 || sustainedGaps) &&
      this.pressureLevel < LEVELS.length - 1
    ) {
      this.pressureLevel += 1;
      if (this.pressureLevel >= 2) this.headroom = false;
      this.recoveryWindows = 0;
      this.emit();
      return;
    }

    const recovered =
      this.pressureLevel > 1
        ? this.intervals[SAMPLE_WINDOW - 1 - Math.floor(SAMPLE_WINDOW * RECOVER_RATIO)] <= DENSITY_GAP_MS
        : this.droppedFrameRatio <= RECOVER_RATIO;
    if (recovered && (this.pressureLevel > 0 || !this.headroom)) {
      this.recoveryWindows += 1;
      if (this.recoveryWindows >= RECOVERY_WINDOWS) {
        // Only promote beyond the initial density after sustained clean delivery at full effects.
        if (this.pressureLevel > 0) this.pressureLevel -= 1;
        else this.headroom = true;
        this.recoveryWindows = 0;
        this.emit();
      }
    } else {
      this.recoveryWindows = 0;
    }
  }

  reset(): void {
    const changed = this.pressureLevel !== 0 || this.headroom;
    this.headroom = false;
    this.pressureLevel = 0;
    this.count = 0;
    this.frameBudgetMs = 1000 / 60;
    this.recoveryWindows = 0;
    this.droppedFrameRatio = 0;
    if (changed) this.emit();
  }

  get pressure() {
    return this.isEnabled() ? this.pressureLevel : 0;
  }

  // Gameplay reads the constant profile directly. Only diagnostics and
  // subscribers need an immutable copy of the counters.
  getSnapshot(): RuntimePerformanceSnapshot {
    const enabled = this.isEnabled();
    const level = enabled ? LEVELS[this.pressureLevel] : LEVELS[0];
    return Object.freeze({
      enabled,
      headroom: enabled && this.headroom,
      pressureLevel: enabled ? this.pressureLevel : 0,
      ...level,
      sampleCount: this.count,
      frameBudgetMs: this.frameBudgetMs,
      droppedFrameRatio: this.droppedFrameRatio,
    });
  }

  subscribe(listener: (snapshot: RuntimePerformanceSnapshot) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  primeForEnvironment(options: { backingPixelCount: number; reducedMotion: boolean }): void {
    if (!this.isEnabled() || this.pressureLevel !== 0 || this.count > 0) return;
    if (options.reducedMotion || options.backingPixelCount > 2_000_000) {
      this.pressureLevel = 1;
      this.emit();
    }
  }

  private emit(): void {
    const snapshot = this.getSnapshot();
    this.listeners.forEach((listener) => listener(snapshot));
  }
}

export const runtimePerformanceBudget = new RuntimePerformanceBudget();

export function scaleRuntimeParticleQuantity(quantity: number): number {
  return Math.max(1, Math.round(quantity * LEVELS[runtimePerformanceBudget.pressure].particleScale));
}

export function getRuntimeTrailInterval(baseIntervalMs: number): number {
  return baseIntervalMs * LEVELS[runtimePerformanceBudget.pressure].trailIntervalScale;
}

export function shouldRenderRuntimeSecondaryEffects(): boolean {
  return runtimePerformanceBudget.pressure < 2;
}
