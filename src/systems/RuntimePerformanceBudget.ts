import { getVisualQualityProfile } from '@/config/visualQuality';

export interface RuntimePerformanceSnapshot {
  enabled: boolean;
  densitySteps: number;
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
const MIN_WINDOW_SAMPLES = 20;
const MAX_WINDOW_MS = 2400;
const DEGRADE_RATIO = 0.12;
const RECOVER_RATIO = 0.025;
const PROMOTE_WINDOWS = 2;
const RECOVERY_WINDOWS = 4;
const MAX_RELAPSE_BACKOFF = 3;
const SETTLE_MS = 600;
const DENSITY_GAP_MS = 18;

export class RuntimePerformanceBudget {
  private pressureLevel = 0;
  private densitySteps = 0;
  private capacity = 0;
  private densityLimit = 0;
  private densityInitialized = false;
  private failedSteps = 0;
  private readonly intervals = new Float32Array(SAMPLE_WINDOW);
  private count = 0;
  private windowElapsedMs = 0;
  private settleRemainingMs = 0;
  private frameBudgetMs = 1000 / 60;
  private recoveryWindows = 0;
  private relapseCount = 0;
  private justRecovered = false;
  private droppedFrameRatio = 0;
  private listeners = new Set<(snapshot: RuntimePerformanceSnapshot) => void>();

  constructor(
    private readonly enabledResolver: () => boolean = () => getVisualQualityProfile().tier !== 'low',
    private readonly preferMaxDensityResolver: () => boolean = () => getVisualQualityProfile().tier === 'ultra'
  ) {}

  isEnabled(): boolean {
    return this.enabledResolver();
  }

  // The renderer supplies the available extra steps when the viewport changes.
  // Never count a promotion that cannot increase the actual drawing buffer.
  fitDensity(steps: number) {
    const next = Math.max(0, Math.floor(steps));
    if (this.densityInitialized && this.capacity === next) return;
    this.densityInitialized = true;
    this.capacity = this.densityLimit = next;
    this.failedSteps = 0;
    this.recoveryWindows = 0;
    this.relapseCount = 0;
    this.justRecovered = false;
    this.count = 0;
    this.windowElapsedMs = 0;
    this.settleRemainingMs = 0;
    this.densitySteps = this.isEnabled() && this.preferMaxDensityResolver() && this.pressureLevel < 2 ? next : 0;
  }

  sampleFrame(deltaMs: number): void {
    if (!this.isEnabled() || !Number.isFinite(deltaMs) || deltaMs <= 0 || deltaMs > 250) return;
    if (this.settleRemainingMs > 0) {
      this.settleRemainingMs = Math.max(0, this.settleRemainingMs - deltaMs);
      return;
    }
    this.intervals[this.count++] = deltaMs;
    this.windowElapsedMs += deltaMs;
    // At 40 fps or worse, evaluate after a second of frames. Still require
    // the usual fraction of misses, not just a long upload in the mean.
    const overloaded = this.count >= 40 && this.windowElapsedMs >= this.count * 25;
    if (
      !overloaded &&
      this.count < SAMPLE_WINDOW &&
      (this.windowElapsedMs < MAX_WINDOW_MS || this.count < MIN_WINDOW_SAMPLES)
    )
      return;
    const sampleCount = this.count;
    this.count = 0;
    this.windowElapsedMs = 0;

    // The faster quartile estimates the display cadence without trusting a
    // single early frame. Keep the last faster cadence for one window when
    // the whole display slows down, then adapt if the change persists.
    const samples = this.intervals.subarray(0, sampleCount);
    samples.sort();
    const interval = Math.max(1000 / 144, Math.min(1000 / 60, samples[Math.floor(sampleCount / 4)]!));
    // A missed high-refresh tick can trim secondary effects. Only sustained
    // gaps below 60 fps justify reducing resolution or disabling lighting.
    const threshold = Math.min(22, Math.min(interval, this.frameBudgetMs) * 1.32);
    this.frameBudgetMs = interval;
    let dropped = 0;
    for (let i = sampleCount - 1; i >= 0 && samples[i]! > threshold; i--) dropped++;
    this.droppedFrameRatio = dropped / sampleCount;

    const sustainedGaps = samples[sampleCount - Math.ceil(sampleCount * DEGRADE_RATIO)]! > DENSITY_GAP_MS;
    // A stable 48–50 Hz display can sustain the base profile. Roll back
    // extra pixels at that cadence, but only shed base detail for missed frames.
    const missing = this.droppedFrameRatio >= DEGRADE_RATIO;
    if (
      ((missing && !this.pressureLevel) || (sustainedGaps && (missing || this.densitySteps > 0))) &&
      this.pressureLevel < LEVELS.length - 1
    ) {
      const previousPressure = this.pressureLevel;
      const previousDensity = this.densitySteps;
      this.pressureLevel++;
      if (this.justRecovered) {
        this.relapseCount = Math.min(MAX_RELAPSE_BACKOFF, this.relapseCount + 1);
        this.justRecovered = false;
      }
      if (this.pressureLevel >= 2 && this.densitySteps > 0) {
        // Track failures per step, including alternating loads.
        const bit = 1 << this.densitySteps;
        if (this.failedSteps & bit) this.densityLimit = Math.min(this.densityLimit, this.densitySteps - 1);
        this.failedSteps |= bit;
        this.densitySteps = 0;
      }
      this.recoveryWindows = 0;
      if (this.resolutionChanged(previousPressure, previousDensity)) this.settleRemainingMs = SETTLE_MS;
      this.emit();
      return;
    }

    const stable = samples[sampleCount - 1 - Math.floor(sampleCount * RECOVER_RATIO)]! <= DENSITY_GAP_MS;
    const reliable = this.droppedFrameRatio <= RECOVER_RATIO;
    // Restore base detail on a steady slower display. Extra pixels require both.
    const recovered = this.pressureLevel > 1 ? stable || reliable : reliable && (this.pressureLevel > 0 || stable);
    if (!recovered) {
      this.recoveryWindows = 0;
      return;
    }
    // One light window after a resize isn't enough to rule out a relapse.
    if (!this.pressureLevel) {
      this.justRecovered = false;
      this.relapseCount = 0;
      if (this.densitySteps >= this.densityLimit) return;
    }
    const requiredWindows =
      this.pressureLevel > 0
        ? RECOVERY_WINDOWS << this.relapseCount
        : this.failedSteps === 0
          ? PROMOTE_WINDOWS
          : RECOVERY_WINDOWS;
    if (++this.recoveryWindows < requiredWindows) return;
    const previousPressure = this.pressureLevel;
    const previousDensity = this.densitySteps;
    if (this.pressureLevel) {
      this.pressureLevel--;
      this.justRecovered = true;
    } else {
      this.densitySteps++;
    }
    this.recoveryWindows = 0;
    if (this.resolutionChanged(previousPressure, previousDensity)) this.settleRemainingMs = SETTLE_MS;
    this.emit();
  }

  reset(): void {
    const targetDensity =
      this.densityInitialized && this.isEnabled() && this.preferMaxDensityResolver() ? this.capacity : 0;
    const changed = this.pressureLevel !== 0 || this.densitySteps !== targetDensity;
    this.densitySteps = targetDensity;
    this.failedSteps = 0;
    this.densityLimit = this.capacity;
    this.pressureLevel = 0;
    this.count = 0;
    this.windowElapsedMs = 0;
    this.settleRemainingMs = 0;
    this.frameBudgetMs = 1000 / 60;
    this.recoveryWindows = 0;
    this.relapseCount = 0;
    this.justRecovered = false;
    this.droppedFrameRatio = 0;
    if (changed) this.emit();
  }

  private resolutionChanged(previousPressure: number, previousDensity: number): boolean {
    return Math.max(1, previousPressure) !== Math.max(1, this.pressureLevel) || previousDensity !== this.densitySteps;
  }

  get settling() {
    return this.settleRemainingMs > 0;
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
      densitySteps: enabled ? this.densitySteps : 0,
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
