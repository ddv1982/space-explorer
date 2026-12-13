/** Convert a per-frame blend at 60 Hz to the same response over the elapsed time. */
export function getFrameDampingAlpha(frameAlpha: number, delta: number): number {
  return Number.isFinite(delta) && delta > 0 ? 1 - Math.pow(1 - frameAlpha, delta / (1000 / 60)) : 0;
}
