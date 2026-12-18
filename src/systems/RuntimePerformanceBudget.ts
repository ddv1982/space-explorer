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
const DEGRADE_RATIO = 0.12;
const RECOVER_RATIO = 0.025;
const RECOVERY_WINDOWS = 4;
const DENSITY_GAP_MS = 18;

export class RuntimePerformanceBudget {
  private pressureLevel = 0;
  private densitySteps = 0;
  private capacity = 0;
  private densityLimit = 0;
  private failedSteps = 0;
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

  // The renderer supplies the available extra steps when the viewport changes.
  // Never count a promotion that cannot increase the actual drawing buffer.
  fitDensity(steps: number) {
    if (this.capacity === steps) return;
    this.capacity = this.densityLimit = steps;
    this.densitySteps = this.failedSteps = this.recoveryWindows = 0;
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
    // A stable 48–50 Hz display can sustain the base profile. Roll back
    // extra pixels at that cadence, but only shed base detail for missed frames.
    const missing = this.droppedFrameRatio >= DEGRADE_RATIO;
    if (
      ((missing && !this.pressureLevel) || (sustainedGaps && (missing || this.densitySteps > 0))) &&
      this.pressureLevel < LEVELS.length - 1
    ) {
      this.pressureLevel++;
      if (this.pressureLevel >= 2 && this.densitySteps) {
        // Track failures per step, including alternating loads.
        const bit = 1 << this.densitySteps;
        if (this.failedSteps & bit) this.densityLimit = this.densitySteps - 1;
        this.failedSteps |= bit;
        this.densitySteps = 0;
      }
      this.recoveryWindows = 0;
      this.emit();
      return;
    }

    const stable = this.intervals[SAMPLE_WINDOW - 1 - Math.floor(SAMPLE_WINDOW * RECOVER_RATIO)] <= DENSITY_GAP_MS;
    const reliable = this.droppedFrameRatio <= RECOVER_RATIO;
    // Restore base detail on a steady slower display. Extra pixels require both.
    const recovered = this.pressureLevel > 1 ? stable || reliable : reliable && (this.pressureLevel > 0 || stable);
    if (!recovered) {
      this.recoveryWindows = 0;
      return;
    }
    if (!this.pressureLevel && this.densitySteps >= this.densityLimit) return;
    if (++this.recoveryWindows < RECOVERY_WINDOWS) return;
    if (this.pressureLevel) this.pressureLevel--;
    else this.densitySteps++;
    this.recoveryWindows = 0;
    this.emit();
  }

  reset(): void {
    const changed = this.pressureLevel !== 0 || this.densitySteps !== 0;
    this.densitySteps = this.failedSteps = 0;
    this.densityLimit = this.capacity;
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
