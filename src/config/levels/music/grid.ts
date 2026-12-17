export type Bar = (number | null)[];

// Author in eighth notes. Pad each bar separately so a pickup never
// shifts the following phrase, even in a short meter.
export function grid(steps: number, bars: Bar[]) {
  return bars.flatMap((bar) => Array.from({ length: steps }, (_, i) => (i % 2 ? null : (bar[i / 2] ?? null))));
}
