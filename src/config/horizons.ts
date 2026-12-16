import { createStoredPreference } from '@/storage/storedPreference';

// These flags extend the Atlas without changing either legacy journal.
// Campaign claims use the same discovery positions, never the landing bits.
export const wonder = 7;
export const wildlife = 8;
export const circuit = 9;
export const homecoming = 10;
const progress = createStoredPreference('space-explorer.horizons.v1', (value) =>
  Array.from({ length: 14 }, (_, i) => {
    const bits = Array.isArray(value) ? value[i] : 0;
    return Number.isInteger(bits) && bits >= 0 && bits <= 63 ? Number(bits) : 0;
  })
);
function read() {
  const local = progress.get();
  return progress.reload().map((mask, i) => mask | local[i]);
}
export function updateChart(level: number, bits: number) {
  const book = read();
  book[level - 1] |= bits;
  progress.set(book);
}
export function charted(level: number, prior: number, bits = read()[level - 1]) {
  // Honour existing visits recorded before the landing map became discoverable.
  return 1 | ((bits >> 4) << 1) | (prior & (2 | 32) ? 2 : 0) | (prior & (4 | 64) ? 4 : 0);
}
export function chartRegion(level: number, region: number) {
  if (region) updateChart(level, 1 << (region + 3));
}
export function discoveries() {
  return read().map((bits) => (bits & 15) << wonder);
}

export function chartedWorld(book: number[]) {
  const chart = read();
  return book.some((mask, i) => charted(i + 1, mask, chart[i]) === 7);
}
